/* Trang khách (index.html). Cần nạp common.js trước file này. */

let currentFlights = [];
let selectedFlight = null;
let passengerCount = 0;
let currentBookingForPayment = null;

// ===== Điều hướng giữa các trang =====
// Mỗi trang con có địa chỉ riêng để nút Back và F5 hoạt động đúng
const PAGE_HASH = { resultsPage: '#results', myBookingsPage: '#bookings', accountPage: '#account' };
const pageFromHash = () => Object.keys(PAGE_HASH).find(k => PAGE_HASH[k] === location.hash) || 'searchPage';

function showPage(pageId, addHistory = true) {
  document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
  $(pageId).classList.remove('hidden');
  document.querySelectorAll('[data-page]').forEach(b =>
    b.classList.toggle('active', b.dataset.page === pageId));
  $('sidebar').classList.remove('open');

  // Chỉ trang chủ mới có banner và thẻ tìm chuyến
  const sub = pageId !== 'searchPage';
  $('hero').classList.toggle('hidden', sub);
  document.querySelector('.search-card').classList.toggle('hidden', sub);
  document.body.classList.toggle('on-subpage', sub);
  if (sub) { releaseTabDim(); window.scrollTo(0, 0); }

  const hash = PAGE_HASH[pageId] || '';
  if (addHistory && location.hash !== hash) history.pushState(null, '', hash || location.pathname);

  if (pageId === 'accountPage') loadAccountInfo();
  if (pageId === 'myBookingsPage') loadMyBookings();
}
document.querySelectorAll('[data-page]').forEach(b =>
  b.addEventListener('click', () => showPage(b.dataset.page)));
window.addEventListener('popstate', () => showPage(pageFromHash(), false));

// Mở trang kết quả tìm chuyến
function showResults(title) {
  trip = null;
  showPage('resultsPage');
  $('resultTitle').textContent = title;
  $('flightSub').textContent = '';
}
function backToSearch() { showPage('searchPage'); }

function gateHtml(text) {
  return `<div class="gate"><p>${esc(text)}</p><button class="btn" onclick="openAuth('login')">Đăng nhập</button></div>`;
}

// ===== Đăng nhập / đăng ký =====
function openAuth(tab) {
  switchAuth(tab);
  openModal('authModal');
}

function switchAuth(tab) {
  const isLogin = tab === 'login';
  $('loginForm').classList.toggle('hidden', !isLogin);
  $('registerForm').classList.toggle('hidden', isLogin);
  $('tabLogin').classList.toggle('active', isLogin);
  $('tabRegister').classList.toggle('active', !isLogin);
}

// Lưu phiên rồi chuyển trang: admin vào thẳng trang quản trị, khách ở lại trang chủ
function onAuthSuccess(data) {
  Auth.save(data);
  if (data.role === 'ADMIN') {
    location.href = 'admin.html';
    return;
  }
  closeModalById('authModal');
  renderAuth();
  showPage(pageFromHash(), false); // đăng nhập xong thì tải lại nội dung trang đang xem
  toast('Xin chào ' + (data.fullName || data.email), 'success');
}

async function login() {
  try {
    const data = await api('/auth/login', {
      method: 'POST', auth: false,
      body: { email: $('loginEmail').value.trim(), password: $('loginPassword').value }
    });
    onAuthSuccess(data);
  } catch (e) {
    toast(e.status === 401 || e.status === 403 ? 'Sai email hoặc mật khẩu' : e.message, 'error');
  }
}

async function register() {
    const fullName = $('regFullName').value.trim();
  const email = $('regEmail').value.trim();
  const password = $('regPassword').value;
  const confirmPassword = $('regPassword2').value;
  const phone = $('regPhone').value.trim();
  if (!fullName || !email || !password || !confirmPassword || !phone) {
    toast('Vui lòng điền đầy đủ tất cả thông tin', 'error');
    return;
  }
  if (!/^(0[0-9]{9}|\+84[0-9]{9})$/.test(phone)) {
    toast('Số điện thoại phải gồm 10 số (bắt đầu bằng 0) hoặc +84 kèm 9 số', 'error');
    return;
  }
  if (password !== confirmPassword) {
    toast('Mật khẩu xác nhận không khớp', 'error');
    return;
  }
  try {
    const data = await api('/auth/register', {
      method: 'POST', auth: false,
      body: { fullName, email, password, confirmPassword, phone }
    });
    onAuthSuccess(data);
  } catch (e) {
    toast('Đăng ký thất bại: ' + e.message, 'error');
  }
}

function logout() {
  Auth.clear();
  renderAuth();
  showPage('searchPage');
}

// Khi menu thu gọn, khối đăng nhập bị ẩn nên bấm vào chip trên cùng để đăng nhập / xem tài khoản
function topChipClick() {
  if (Auth.token) showPage('accountPage'); else openAuth('login');
}

function renderAuth() {
  const logged = !!Auth.token;
  $('sideGuest').classList.toggle('hidden', logged);
  $('sideUser').classList.toggle('hidden', !logged);
  $('adminLink').classList.toggle('hidden', !(logged && Auth.role === 'ADMIN'));
  $('topChip').textContent = logged ? 'Xin chào, ' + (Auth.name || Auth.email) : 'Xin chào, khách';
  if (logged) {
    $('sideUserName').textContent = Auth.name || Auth.email;
    $('sideUserEmail').textContent = Auth.email;
  }
}

// ===== Tìm chuyến bay =====
// Bỏ dấu tiếng Việt để tìm kiếm không phân biệt có dấu (Da Nang ~ Đà Nẵng)
function removeAccents(str) {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

// Hiện tên thành phố dưới mỗi ô mã sân bay (HAN → Hà Nội, Việt Nam) + cập nhật chữ hiển thị trên ô chọn
function updateCityChips() {
  document.querySelectorAll('select.ap').forEach(inp => {
    const chip = inp.closest('.field').querySelector('.city-chip');
    const city = airportCity(inp.value);
    chip.innerHTML = city ? `<span>${esc(city)}, Việt Nam</span>` : '';
    const picker = inp.parentElement.querySelector('.ap-picker');
    if (picker && picker._refresh) picker._refresh();
  });
}

// Đổ danh sách sân bay (lấy từ AIRPORTS trong common.js) vào các ô chọn điểm đi / điểm đến
function populateAirportSelects() {
  const options = Object.entries(AIRPORTS)
    .sort((x, y) => x[1].localeCompare(y[1], 'vi'))
    .map(([code, city]) => `<option value="${esc(code)}">${esc(city)} (${esc(code)})</option>`)
    .join('');
  document.querySelectorAll('select.ap').forEach(sel => {
    sel.innerHTML = `<option value="">${esc(sel.dataset.ph || 'Chọn sân bay')}</option>` + options;
  });
}

// Dropdown chọn sân bay kiểu danh sách có icon + ô tìm kiếm (thay cho <select> mặc định của trình duyệt).
// Select gốc được giữ lại (ẩn đi) chỉ để lưu giá trị, nên các hàm khác dùng $(id).value không cần đổi gì.
function buildAirportPicker(select) {
  select.classList.add('hidden');

  const wrap = document.createElement('div');
  wrap.className = 'ap-picker';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'ap-trigger';

  const panel = document.createElement('div');
  panel.className = 'ap-panel hidden';
  panel.innerHTML = `
    <div class="ap-search">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
      <input type="text" placeholder="Tìm kiếm">
    </div>
    <div class="ap-list"></div>`;

  wrap.append(trigger, panel);
  select.after(wrap);

  const list = panel.querySelector('.ap-list');
  // Ô đối ứng: searchFrom <-> searchTo, stFrom <-> stTo, schFrom <-> schTo
  const pairId = /From$/.test(select.id) ? select.id.replace(/From$/, 'To') : select.id.replace(/To$/, 'From');
  const searchInput = panel.querySelector('input');

  function renderList(keyword) {
    const q = removeAccents((keyword || '').trim().toLowerCase());
    const rows = Object.entries(AIRPORTS)
      .sort((a, b) => a[1].localeCompare(b[1], 'vi'))
      .filter(([code, city]) => !q || removeAccents(city.toLowerCase()).includes(q) || code.toLowerCase().includes(q));
    const other = document.getElementById(pairId);
    const taken = other ? other.value : '';
    list.innerHTML = rows.length ? rows.map(([code, city]) => `
      <button type="button" class="ap-item${code === select.value ? ' active' : ''}${code === taken ? ' disabled' : ''}" data-code="${esc(code)}"${code === taken ? ' disabled' : ''}>
        <span class="ap-item-icon"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg></span>
        <span class="ap-item-main"><b>${esc(city)}</b><small>Việt Nam</small></span>
        <span class="ap-item-side"><span class="ap-item-code">${esc(code)}</span><small>${esc(AIRPORT_NAMES[code] || '')}</small></span>
      </button>`).join('') : '<div class="ap-empty">Không tìm thấy sân bay phù hợp</div>';
  }

  function openPanel() {
    document.querySelectorAll('.ap-panel').forEach(p => { if (p !== panel) p.classList.add('hidden'); });
    searchInput.value = '';
    renderList('');
    panel.classList.remove('hidden');
    setTimeout(() => searchInput.focus(), 0);
  }
  function closePanel() { panel.classList.add('hidden'); }

  trigger.addEventListener('click', e => {
    e.stopPropagation();
    panel.classList.contains('hidden') ? openPanel() : closePanel();
  });
  list.addEventListener('click', e => {
    const item = e.target.closest('.ap-item');
    if (!item || item.disabled) return;
    select.value = item.dataset.code;
    select.dispatchEvent(new Event('change'));
    closePanel();
  });
  searchInput.addEventListener('input', () => renderList(searchInput.value));
  searchInput.addEventListener('click', e => e.stopPropagation());

  // Làm mờ nền (dùng lại lớp tabDim) suốt lúc có danh sách sân bay đang mở
  new MutationObserver(syncAirportDim).observe(panel, { attributes: true, attributeFilter: ['class'] });

  wrap._refresh = () => {
    trigger.innerHTML = select.value
      ? `<span class="ap-code">${esc(select.value)}</span>`
      : `<span class="ap-code ph">${esc(select.dataset.ph || 'Chọn sân bay')}</span>`;
  };
  wrap._refresh();
}

// Lớp mờ nền: hiện khi đang chọn tab trong thẻ tìm chuyến (tabDimHold) hoặc đang mở danh sách sân bay
let tabDimHold = false;
function updateDim() {
  const open = !!document.querySelector('.ap-panel:not(.hidden)');
  $('tabDim').classList.toggle('show', tabDimHold || open);
}
function syncAirportDim() { updateDim(); }
function releaseTabDim() { if (tabDimHold) { tabDimHold = false; updateDim(); } }

// Bấm ra ngoài thẻ tìm chuyến hoặc nhấn Esc thì hết mờ
document.addEventListener('click', e => {
  if (e.target.closest('.search-card, .ap-panel, [data-page=searchPage]')) return;
  releaseTabDim();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') releaseTabDim(); });

// Đóng panel đang mở khi bấm ra ngoài hoặc nhấn Esc
document.addEventListener('click', e => {
  if (!e.target.closest('.ap-picker')) document.querySelectorAll('.ap-panel').forEach(p => p.classList.add('hidden'));
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.querySelectorAll('.ap-panel').forEach(p => p.classList.add('hidden'));
});

function swapAirports(fromId, toId) {
  const a = $(fromId), b = $(toId);
  [a.value, b.value] = [b.value, a.value];
  updateCityChips();
}

// ===== 5 tab trong thẻ tìm chuyến =====

// Mờ nền xung quanh thẻ tìm chuyến và giữ nguyên cho tới khi bấm ra ngoài / nhấn Esc
function flashTabDim() {
  tabDimHold = true;
  updateDim();
}

function showSearchTab(tab) {
  flashTabDim();
  document.querySelectorAll('.search-tab').forEach(b => b.classList.toggle('active', b.dataset.stab === tab));
  document.querySelectorAll('.spanel').forEach(p => p.classList.toggle('hidden', p.id !== 'sp-' + tab));
  showPage('searchPage');
}

let isRoundTrip = false;
let trip = null;            // đang tìm khứ hồi: { from, to, returnDate, out }
let selectedReturn = null;

function setTripType(round) {
  isRoundTrip = round;
  $('tripOne').setAttribute('aria-pressed', !round);
  $('tripRound').setAttribute('aria-pressed', round);
}

async function pickOutbound(idx) {
  const t = trip;
  t.out = currentFlights[idx];
  $('flightList').innerHTML = '<div class="empty">Đang tìm chuyến về...</div>';
  try {
    const list = await api('/flights/search', {
      method: 'POST', auth: false,
      body: { departureAirport: t.to, arrivalAirport: t.from, departureDate: t.returnDate }
    });
    if (trip !== t) return;
    currentFlights = list.filter(f => new Date(f.departureTime) > new Date(t.out.arrivalTime));
    $('flightSub').textContent = `Chiều về ${t.to} → ${t.from}, ${fmtDate(t.returnDate)} (đã chọn chiều đi ${t.out.flightCode})`;
    renderFlights(currentFlights);
  } catch (e) {
    $('flightList').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

// Bước 1: chỉ cần điểm đi + điểm đến. Bấm tìm sẽ mở trang kết quả để chọn ngày.
let searchRoute = null; // { from, to }

function searchFlights() {
  const from = $('searchFrom').value.trim().toUpperCase();
  const to = $('searchTo').value.trim().toUpperCase();

  if (!from || !to) {
    toast('Vui lòng chọn điểm đi và điểm đến', 'error');
    return;
  }
  if (from === to) {
    toast('Điểm đi và điểm đến không được trùng nhau', 'error');
    return;
  }

  searchRoute = { from, to };
  showResults('Chuyến bay');
  $('flightSub').textContent = `${from} → ${to} · Chọn ngày bay để xem vé`;

  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $('flightDate').min = $('flightReturnDate').min = today;
  $('flightDate').value = '';
  $('flightReturnDate').value = '';
  $('flightReturnField').classList.toggle('hidden', !isRoundTrip);
  currentFlights = [];
  $('flightList').innerHTML = '<div class="empty">Hãy chọn ngày bay để xem các chuyến bay.</div>';
  loadDateChips();
}

// Gợi ý nhanh: các ngày đang có chuyến trên đường bay vừa chọn
async function loadDateChips() {
  const box = $('dateChips');
  box.innerHTML = '';
  const route = searchRoute;
  try {
    const list = await api(`/flights/schedule?from=${route.from}&to=${route.to}`, { auth: false });
    if (searchRoute !== route) return;
    const days = [...new Set(list.filter(f => f.status !== 'CANCELLED').map(f => f.departureTime.slice(0, 10)))].slice(0, 10);
    if (!days.length) return;
    box.innerHTML = '<span class="muted">Ngày có chuyến:</span>' + days.map(d =>
      `<button type="button" class="date-chip" data-date="${d}" onclick="pickFlightDate('${d}')">${fmtDate(d)}</button>`).join('');
    markActiveChip();
  } catch (e) { /* gợi ý không bắt buộc, bỏ qua lỗi */ }
}

function markActiveChip() {
  document.querySelectorAll('.date-chip').forEach(c =>
    c.classList.toggle('active', c.dataset.date === $('flightDate').value));
}

function pickFlightDate(d) {
  $('flightDate').value = d;
  onFlightDateChange();
}

// Chọn xong ngày thì hiện vé luôn (khứ hồi thì cần đủ ngày đi + ngày về)
function onFlightDateChange() {
  const d = $('flightDate').value;
  markActiveChip();
  if (d) $('flightReturnDate').min = d;
  if (!d || (isRoundTrip && !$('flightReturnDate').value)) return;
  loadFlightsByDate();
}

// Bước 2: có đường bay + ngày thì mới tải danh sách vé
async function loadFlightsByDate() {
  if (!searchRoute) return;
  const { from, to } = searchRoute;
  const date = $('flightDate').value;
  if (!date) {
    toast('Vui lòng chọn ngày bay', 'error');
    return;
  }
  const returnDate = $('flightReturnDate').value;
  if (isRoundTrip && (!returnDate || returnDate < date)) {
    toast('Vui lòng chọn ngày về, không sớm hơn ngày đi', 'error');
    return;
  }

  const t = trip = isRoundTrip ? { from, to, returnDate, out: null } : null;
  const route = searchRoute;
  $('flightList').innerHTML = '<div class="empty">Đang tìm chuyến bay...</div>';
  try {
    const list = await api('/flights/search', {
      method: 'POST', auth: false,
      body: { departureAirport: from, arrivalAirport: to, departureDate: date }
    });
    if (route !== searchRoute || t !== trip) return; // người dùng đã đổi ngày / đường bay trong lúc chờ
    currentFlights = list;
    $('flightSub').textContent = `${from} → ${to} · ${fmtDate(date)} · ${currentFlights.length} chuyến`;
    renderFlights(currentFlights);
  } catch (e) {
    $('flightList').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

const canBook = f => (f.status === 'SCHEDULED' || f.status === 'DELAYED') && f.availableSeatsEconomy > 0;

function renderFlights(flights, showStatus) {
  if (flights.length === 0) {
    $('flightList').innerHTML = '<div class="empty">Không tìm thấy chuyến bay phù hợp. Hãy thử ngày hoặc tuyến khác.</div>';
    return;
  }
  $('flightList').innerHTML = flights.map((f, idx) => `
    <div class="flight-card">
      <div class="flight-main">
        <div class="flight-airline"><b>${esc(f.flightCode)}</b> · ${esc(f.airline)}</div>
        <div class="flight-route">
          <div class="flight-point"><span class="code">${esc(f.departureAirport)}</span><span class="time">${fmtTime(f.departureTime)}</span></div>
          <div class="flight-line"><span>✈</span></div>
          <div class="flight-point"><span class="code">${esc(f.arrivalAirport)}</span><span class="time">${fmtTime(f.arrivalTime)}</span></div>
        </div>
        <div class="flight-meta">${showStatus ? statusBadge(f.status, FLIGHT_STATUS) + ' · ' : ''}${fmtDate(f.departureTime)} · Còn ${f.availableSeatsEconomy} ghế Economy${f.availableSeatsBusiness > 0 ? ' · ' + f.availableSeatsBusiness + ' ghế Business' : ''}${f.status === 'DELAYED' && !showStatus ? ' · <b style="color:#b45309">Chuyến bay hoãn</b>' : ''}</div>
      </div>
      <div class="flight-side">
        <div class="flight-price"><small>Từ</small>${money(f.priceEconomy)}</div>
        ${canBook(f) ? `<button class="btn gold" onclick="${trip && !trip.out ? 'pickOutbound' : 'openBookingModal'}(${idx})">${!trip ? 'Đặt vé' : trip.out ? 'Chọn chiều về' : 'Chọn chiều đi'}</button>` : '<span class="muted" style="font-size:.85rem">Không còn bán</span>'}
      </div>
    </div>
  `).join('');
}

// ===== Đặt vé =====
function openBookingModal(idx) {
  if (!Auth.token) {
    toast('Vui lòng đăng nhập trước khi đặt vé', 'error');
    openAuth('login');
    return;
  }
  selectedReturn = trip && trip.out ? currentFlights[idx] : null;
  selectedFlight = selectedReturn ? trip.out : currentFlights[idx];
  const f = selectedFlight;
  $('bookingFlightInfo').innerHTML = `
    <b>${esc(f.flightCode)}</b> · ${esc(f.airline)}<br>
    ${esc(f.departureAirport)} → ${esc(f.arrivalAirport)} · ${fmtDateTime(f.departureTime)}<br>
    <small>Economy ${money(f.priceEconomy)}${f.priceBusiness ? ' · Business ' + money(f.priceBusiness) : ''}</small>`;

  const r = selectedReturn;
  if (r) $('bookingFlightInfo').innerHTML += `<br><b>Chiều về ${esc(r.flightCode)}</b> · ${esc(r.airline)}<br>
    ${esc(r.departureAirport)} → ${esc(r.arrivalAirport)} · ${fmtDateTime(r.departureTime)}<br>
    <small>Economy ${money(r.priceEconomy)}${r.priceBusiness ? ' · Business ' + money(r.priceBusiness) : ''}</small>`;

  passengerCount = 0;
  $('passengerForms').innerHTML = '';
  addPassengerForm();
  openModal('bookingModal');
}

function addPassengerForm() {
  const idx = ++passengerCount;
  const hasBiz = selectedFlight && selectedFlight.availableSeatsBusiness > 0 && selectedFlight.priceBusiness > 0
    && (!selectedReturn || (selectedReturn.availableSeatsBusiness > 0 && selectedReturn.priceBusiness > 0));
  const div = document.createElement('div');
  div.className = 'passenger-form';
  div.innerHTML = `
    <div class="p-title"><span>Hành khách ${idx}</span>${idx > 1 ? '<button type="button" class="p-remove">Xóa</button>' : ''}</div>
    <input type="text" placeholder="Họ tên (như trên giấy tờ)" class="p-name">
    <div class="row2">
      <input type="text" placeholder="Số CCCD (12 số)" inputmode="numeric" maxlength="12" class="p-idnumber">
      <input type="date" class="p-dob" title="Ngày sinh">
    </div>
    <select class="p-class">
      <option value="ECONOMY">Economy</option>
      ${hasBiz ? '<option value="BUSINESS">Business</option>' : ''}
    </select>`;
  div.querySelector('.p-class').addEventListener('change', updateBookingTotal);
  const rm = div.querySelector('.p-remove');
  if (rm) rm.addEventListener('click', () => { div.remove(); updateBookingTotal(); });
  $('passengerForms').appendChild(div);
  updateBookingTotal();
}

function updateBookingTotal() {
  if (!selectedFlight) return;
  let total = 0;
  document.querySelectorAll('.passenger-form .p-class').forEach(s => {
    for (const f of [selectedFlight, selectedReturn]) {
      if (f) total += s.value === 'BUSINESS' ? f.priceBusiness : f.priceEconomy;
    }
  });
  $('bookingTotal').textContent = money(total);
}

async function submitBooking() {
  const passengers = Array.from(document.querySelectorAll('.passenger-form')).map(f => ({
    fullName: f.querySelector('.p-name').value.trim(),
    idNumber: f.querySelector('.p-idnumber').value.trim(),
    dateOfBirth: f.querySelector('.p-dob').value || null,
    seatClass: f.querySelector('.p-class').value
  }));

    for (let i = 0; i < passengers.length; i++) {
    const p = passengers[i];
    const who = 'Hành khách ' + (i + 1) + ': ';
    if (!p.fullName) { toast(who + 'vui lòng nhập họ tên', 'error'); return; }
    if (!p.idNumber) { toast(who + 'vui lòng nhập số CCCD', 'error'); return; }
    if (!/^[0-9]{12}$/.test(p.idNumber)) { toast(who + 'số CCCD phải gồm đúng 12 chữ số', 'error'); return; }
    if (!p.dateOfBirth) { toast(who + 'vui lòng nhập ngày sinh', 'error'); return; }
  }

  const btn = $('submitBookingBtn');
  btn.disabled = true;
  try {
    const booking = await api('/bookings', {
      method: 'POST',
      body: { flightId: selectedFlight.id, returnFlightId: selectedReturn?.id, passengers }
    });
    closeModalById('bookingModal');
    renderTicket(booking);
    openModal('ticketModal');
    loadFlightsByDate(); // cập nhật số ghế còn lại
  } catch (e) {
    toast('Đặt vé thất bại: ' + e.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

// ===== Vé =====
function renderTicket(b, publicView = false) {
  const cls = b.status === 'CONFIRMED' || b.status === 'COMPLETED' ? 'confirmed'
            : (b.status === 'CANCELLED' ? '' : 'pending');

  const passengersHtml = (b.passengers || []).map(p => `
    <div class="passenger-row">
      <span>${esc(p.fullName)}</span>
      <span>${p.seatClass === 'BUSINESS' ? 'Business' : 'Economy'}${p.seatNumber ? ' · Ghế ' + esc(p.seatNumber) : ''}${p.checkedIn ? ' · <span class="done">✓ Đã làm thủ tục</span>' : ''}</span>
    </div>`).join('');

  let note = '';
  const tripNote = b.relatedCode
    ? `<div class="ticket-expire info">Vé khứ hồi, chiều còn lại: ${esc(b.relatedCode)}. Tổng hai chiều ${money(b.tripTotal)}. Thanh toán và hủy áp dụng cho cả hai.</div>` : '';
  if (b.status === 'PENDING' && b.expiresAt) {
    note = `<div class="ticket-expire">⏰ Giữ chỗ đến ${fmtDateTime(b.expiresAt)} — vui lòng thanh toán trước thời hạn</div>`;
  } else if (b.status === 'AWAITING_CONFIRMATION') {
    note = '<div class="ticket-expire info">⏳ Đang xử lý — chờ admin xác nhận thanh toán</div>';
  }

  // Chủ vé tự hủy được khi chưa xác nhận; vé đã xác nhận phải liên hệ admin (server cũng kiểm tra lại)
  const canCancel = !publicView && !!Auth.token && (b.status === 'PENDING' || b.status === 'AWAITING_CONFIRMATION');
  const cancelBtn = canCancel
    ? `<button class="btn outline red block" onclick="cancelMyBooking('${esc(b.bookingCode)}')">Hủy đặt chỗ</button>` : '';
  const actions = publicView ? '' : b.status === 'PENDING' && !Auth.token ?  `
    <div class="ticket-actions"><button class="btn block" onclick="closeModalById('ticketModal');openAuth('login')">Đăng nhập để thanh toán</button></div>`
    : b.status === 'PENDING' ? `
    <div class="ticket-actions">
      <button class="btn green block" onclick="openPaymentModal('${esc(b.bookingCode)}')">💳 Chọn phương thức thanh toán</button>
      ${cancelBtn}
    </div>`
    : cancelBtn ? `<div class="ticket-actions">${cancelBtn}</div>` : '';

  note += tripNote;

  $('ticketContainer').innerHTML = `
    <div class="ticket">
      <div class="ticket-header">
        <h2>✈ Vé máy bay</h2>
        <span class="ticket-status ${cls}">${esc(BOOKING_STATUS[b.status] || b.status)}</span>
      </div>
      <div class="ticket-code-box">
        <div class="label">Mã đặt chỗ</div>
        <div class="code">${esc(b.bookingCode)}</div>
      </div>
      <div class="ticket-section">
        <div class="ticket-section-title">Thông tin chuyến bay</div>
        <div class="ticket-row"><span class="label">Số hiệu</span><span class="value">${esc(b.flightCode)}</span></div>
        <div class="ticket-row"><span class="label">Hành trình</span><span class="value">${esc(b.departureAirport)} → ${esc(b.arrivalAirport)}</span></div>
        ${b.departureTime ? `<div class="ticket-row"><span class="label">Khởi hành</span><span class="value">${fmtDateTime(b.departureTime)}</span></div>` : ''}
        ${b.paymentMethod ? `<div class="ticket-row"><span class="label">Thanh toán</span><span class="value">${esc(PAYMENT_METHOD[b.paymentMethod] || b.paymentMethod)}</span></div>` : ''}
      </div>
      <div class="ticket-section">
        <div class="ticket-section-title">Hành khách</div>
        ${passengersHtml}
      </div>
      ${note}
      <div class="ticket-total"><span>Tổng tiền</span><span class="amount">${money(b.totalPrice)}</span></div>
      ${actions}
    </div>`;
}

async function loadAccountInfo() {
  if (!Auth.token) { $('accountInfo').innerHTML = gateHtml('Vui lòng đăng nhập để xem thông tin tài khoản.'); return; }
  try {
    const u = await api('/auth/me');
    $('accountInfo').innerHTML = `
      <div class="account-row"><span class="label">Họ tên</span><span class="value">${esc(u.fullName)}</span></div>
      <div class="account-row"><span class="label">Email</span><span class="value">${esc(u.email)}</span></div>
      <div class="account-row"><span class="label">Số điện thoại</span><span class="value">${esc(u.phone || 'Chưa cập nhật')}</span></div>
      <div class="account-row"><span class="label">Vai trò</span><span class="value">${u.role === 'ADMIN' ? 'Quản trị viên' : 'Khách hàng'}</span></div>`;
  } catch (e) {
    $('accountInfo').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

let myBookings = [];
async function loadMyBookings() {
  if (!Auth.token) { $('myBookingsList').innerHTML = gateHtml('Vui lòng đăng nhập để xem vé đã đặt.'); return; }
  try {
    myBookings = await api('/bookings/my');
    if (myBookings.length === 0) {
      $('myBookingsList').innerHTML = '<div class="empty">Bạn chưa đặt vé nào.</div>';
      return;
    }
    $('myBookingsList').innerHTML = myBookings.map((b, i) => `
      <div class="booking-item" onclick="viewBooking(${i})">
        <div class="booking-item-header">
          <span class="booking-code-small">${esc(b.bookingCode)}</span>
          ${statusBadge(b.status)}
        </div>
        <div>${esc(b.flightCode)}: ${esc(b.departureAirport)} → ${esc(b.arrivalAirport)}</div>
        <div style="color:var(--muted);font-size:.9rem">${b.passengers.length} hành khách · ${money(b.totalPrice)}</div>
      </div>`).join('');
  } catch (e) {
    $('myBookingsList').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

async function cancelMyBooking(code) {
  if (!confirm('Bạn chắc chắn muốn hủy đặt chỗ ' + code + '? Ghế sẽ được trả lại.')) return;
  try {
    await api('/bookings/' + encodeURIComponent(code), { method: 'DELETE' });
    toast('Đã hủy đặt chỗ ' + code, 'success');
    closeModalById('ticketModal');
    loadMyBookings();
  } catch (e) {
    toast('Không hủy được: ' + e.message, 'error');
  }
}

function viewBooking(i) {
  renderTicket(myBookings[i]);
  openModal('ticketModal');
}

// ----- Tab Quản lý đặt chỗ: mã đặt chỗ + họ, không cần đăng nhập -----
async function manageBooking() {
  const code = $('mgCode').value.trim().toUpperCase();
  const name = $('mgName').value.trim();
  if (!code || !name) { toast('Vui lòng nhập mã đặt chỗ và tên hành khách', 'error'); return; }
  try {
    const b = await api('/bookings/lookup', { method: 'POST', auth: false, body: { bookingCode: code, lastName: name } });
    renderTicket(b, true);
    openModal('ticketModal');
  } catch (e) { toast(e.message, 'error'); }
}

// ----- Tab Làm thủ tục -----
async function doCheckIn() {
  const code = $('ciCode').value.trim().toUpperCase();
  const name = $('ciName').value.trim();
  if (!code || !name) { toast('Vui lòng nhập mã đặt chỗ và tên hành khách', 'error'); return; }
  try {
    const b = await api('/bookings/checkin', { method: 'POST', auth: false, body: { bookingCode: code, lastName: name } });
    renderTicket(b, true);
    openModal('ticketModal');
    toast('Làm thủ tục thành công. Chúc quý khách có chuyến bay tốt đẹp!', 'success');
  } catch (e) { toast(e.message, 'error'); }
}

// ----- Tab Trạng thái chuyến bay -----
function setStatusMode() {
  const route = document.querySelector('input[name=stMode]:checked').value === 'route';
  $('stGridCode').classList.toggle('hidden', route);
  $('stGridRoute').classList.toggle('hidden', !route);
}

async function checkFlightStatus() {
  const route = document.querySelector('input[name=stMode]:checked').value === 'route';
  const date = route ? $('stDate2').value : $('stDate').value;
  const q = new URLSearchParams();
  if (route) {
    const from = $('stFrom').value.trim().toUpperCase(), to = $('stTo').value.trim().toUpperCase();
    if (!from || !to) { toast('Vui lòng chọn điểm đi và điểm đến', 'error'); return; }
    if (from === to) { toast('Điểm đi và điểm đến không được trùng nhau', 'error'); return; }
    q.set('from', from); q.set('to', to);
  } else {
    const code = $('stCode').value.trim().toUpperCase();
    if (!code) { toast('Vui lòng nhập số hiệu chuyến bay', 'error'); return; }
    q.set('code', code);
  }
  if (!date) { toast('Vui lòng chọn ngày bay', 'error'); return; }
  q.set('date', date);

  showResults('Trạng thái chuyến bay');
  $('flightList').innerHTML = '<div class="empty">Đang tra cứu...</div>';
  try {
    const list = await api('/flights/status?' + q.toString(), { auth: false });
    $('flightSub').textContent = `${fmtDate(date)} · ${list.length} chuyến`;
    $('flightList').innerHTML = list.length ? list.map(f => `
      <div class="fstatus-card">
        <div><div class="big-code">${esc(f.flightCode)}</div><div class="muted" style="font-size:.85rem">${esc(f.airline)}</div></div>
        <div class="row-info">
          <div><small>Hành trình</small><b>${esc(f.departureAirport)} → ${esc(f.arrivalAirport)}</b></div>
          <div><small>Khởi hành</small><b>${fmtTime(f.departureTime)}</b></div>
          <div><small>Đến nơi</small><b>${fmtTime(f.arrivalTime)}</b></div>
        </div>
        <div>${statusBadge(f.status, FLIGHT_STATUS)}</div>
      </div>`).join('')
      : '<div class="empty">Không có chuyến bay nào khớp với thông tin đã nhập.</div>';
  } catch (e) {
    $('flightList').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

// ----- Tab Tra cứu lịch bay -----
async function lookupSchedule() {
  const from = $('schFrom').value.trim().toUpperCase(), to = $('schTo').value.trim().toUpperCase();
  if (!from || !to) { toast('Vui lòng chọn điểm đi và điểm đến', 'error'); return; }
  if (from === to) { toast('Điểm đi và điểm đến không được trùng nhau', 'error'); return; }

  showResults('Lịch bay');
  $('flightList').innerHTML = '<div class="empty">Đang tra cứu...</div>';
  try {
    currentFlights = await api(`/flights/schedule?from=${from}&to=${to}`, { auth: false });
    $('flightSub').textContent = `${from} → ${to} · ${currentFlights.length} chuyến sắp khởi hành`;
    renderFlights(currentFlights, true);
  } catch (e) {
    $('flightList').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

// ===== Thanh toán =====
function openPaymentModal(bookingCode) {
  currentBookingForPayment = bookingCode;
  $('paymentMethodSelect').classList.remove('hidden');
  $('qrPaymentSection').classList.add('hidden');
  openModal('paymentModal');
}

async function selectPayment(method) {
  try {
    const data = await api(`/bookings/${currentBookingForPayment}/payment-method`, {
      method: 'POST', body: { paymentMethod: method }
    });

    if (method === 'CASH') {
      closeModalById('paymentModal');
      toast('Đã ghi nhận thanh toán tiền mặt. Vui lòng đến quầy, admin sẽ duyệt vé của bạn.', 'success');
      renderTicket(data);
    } else {
      $('paymentMethodSelect').classList.add('hidden');
      $('qrPaymentSection').classList.remove('hidden');
            const BANK = { bin: 'TCB', account: '19074749653013', name: 'NGUYEN TUAN PHONG' };
      $('qrCodeImg').src = `https://img.vietqr.io/image/${BANK.bin}-${BANK.account}-qr_only.png`
        + `?amount=${Math.round(data.tripTotal)}`
        + `&addInfo=${encodeURIComponent(data.bookingCode)}`
        + `&accountName=${encodeURIComponent(BANK.name)}`;
      $('qrAmount').textContent = 'Số tiền: ' + money(data.tripTotal);
      $('qrNote').textContent = data.bookingCode;
    }
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function confirmMarkPaid() {
  try {
    const data = await api(`/bookings/${currentBookingForPayment}/mark-paid`, { method: 'POST' });
    closeModalById('paymentModal');
    toast('Đã ghi nhận! Đơn của bạn đang chờ admin duyệt.', 'success');
    renderTicket(data);
  } catch (e) {
    toast(e.message, 'error');
  }
}

let heroTimer = null; // phải khai báo trước init()

// ===== Khởi động =====
(function init() {
  document.querySelectorAll('input[type=date]').forEach(enhanceDateInput); // hiển thị dd/mm/yyyy
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  $('stDate').value = $('stDate2').value = iso;
  populateAirportSelects();
  document.querySelectorAll('select.ap').forEach(buildAirportPicker);
  $('searchFrom').value = 'HAN'; // mặc định đi từ Hà Nội
  document.querySelectorAll('select.ap').forEach(i => i.addEventListener('change', updateCityChips));
  document.querySelectorAll('.search-tab').forEach(b => b.addEventListener('click', () => showSearchTab(b.dataset.stab)));
  // Mục "Mua vé" ở menu trái đưa về tab Mua vé
  document.querySelector('.side-item[data-page=searchPage]').addEventListener('click', () => showSearchTab('buy'));
  // Nhấn Enter trong ô nhập của tab nào thì chạy tìm kiếm của tab đó
  const enter = (ids, fn) => ids.forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') fn(); }));
  enter(['searchFrom', 'searchTo'], searchFlights);
  enter(['flightDate', 'flightReturnDate'], loadFlightsByDate);
  enter(['mgCode', 'mgName'], manageBooking);
  enter(['ciCode', 'ciName'], doCheckIn);
  enter(['stCode', 'stDate', 'stFrom', 'stTo', 'stDate2'], checkFlightStatus);
  enter(['schFrom', 'schTo'], lookupSchedule);
  updateCityChips();
  initHero();
  renderAuth();
  syncSession();
  // Tải lại trang: giữ nguyên trang đang xem; kết quả tìm chuyến không còn dữ liệu nên về trang chủ
  if (location.hash === '#results') history.replaceState(null, '', location.pathname);
  else if (location.hash) showPage(pageFromHash(), false);
})();

// Vai trò lưu ở localStorage chỉ để ẩn/hiện menu; hỏi lại server để lấy vai trò thật và phát hiện token đã hết hạn
async function syncSession() {
  if (!Auth.token) return;
  try {
    const u = await api('/auth/me');
    Auth.save({ token: Auth.token, email: u.email, role: u.role, fullName: u.fullName });
    renderAuth();
  } catch (e) {
    if (e.status === 401 || e.status === 403) { Auth.clear(); renderAuth(); }
  }
}


// ===== Banner trang chủ =====
// Hiện ngay banner mặc định trong banners.js, sau đó lấy banner admin đã lưu (GET /api/banners) và vẽ lại nếu có
async function initHero() {
  renderHero(typeof BANNERS !== 'undefined' ? BANNERS : []);
  try {
    const list = await api('/banners', { auth: false });
    if (Array.isArray(list) && list.length) renderHero(list);
  } catch (e) { /* chưa có API / lỗi mạng: giữ banner mặc định */ }
}

function renderHero(list) {
  const slidesBox = $('heroSlides'), numsBox = $('heroNums');
  clearInterval(heroTimer);
  if (!slidesBox || !list.length) return;
  const pad = n => String(n + 1).padStart(2, '0');
  const interval = typeof BANNER_INTERVAL !== 'undefined' ? BANNER_INTERVAL : 6000;

  slidesBox.innerHTML = list.map((b, i) => `
    <div class="hero-slide${i === 0 ? ' active' : ''}"${b.image ? ` style="background-image:url('${esc(b.image)}')"` : ''}>
      <div class="hero-text">
        ${b.small ? `<small>${esc(b.small)}</small>` : ''}
        <h1>${esc(b.title || '').replace(/\n/g, '<br>')}</h1>
        ${b.button ? `<button data-i="${i}">${esc(b.button)}</button>` : ''}
      </div>
    </div>`).join('');
  numsBox.innerHTML = list.map((_, i) =>
    `<button class="hero-num${i === 0 ? ' active' : ''}" data-i="${i}">${pad(i)}</button>`).join('');
  numsBox.classList.toggle('hidden', list.length < 2);

  let cur = 0;
  function go(i) {
    cur = (i + list.length) % list.length;
    slidesBox.querySelectorAll('.hero-slide').forEach((el, k) => el.classList.toggle('active', k === cur));
    numsBox.querySelectorAll('.hero-num').forEach((el, k) => el.classList.toggle('active', k === cur));
  }
  function restart() {
    clearInterval(heroTimer);
    if (interval > 0 && list.length > 1) heroTimer = setInterval(() => go(cur + 1), interval);
  }
  // onclick (gán đè) để vẽ lại nhiều lần không bị trùng sự kiện
  numsBox.onclick = e => {
    const b = e.target.closest('.hero-num');
    if (b) { go(+b.dataset.i); restart(); }
  };
  slidesBox.onclick = e => {
    const b = e.target.closest('.hero-text button');
    if (!b) return;
    const cfg = list[+b.dataset.i];
    if (cfg.link) location.href = cfg.link; else $('searchFrom').scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  restart();
}