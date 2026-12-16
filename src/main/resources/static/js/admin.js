/* Trang quản trị (admin.html). Cần nạp common.js trước file này. */

// Chặn người không phải admin ngay từ đầu (server vẫn kiểm tra quyền ở mọi API /api/admin/**)
if (!Auth.token || Auth.role !== 'ADMIN') {
  location.replace('index.html');
}

const TITLES = { dashboard: 'Tổng quan', bookings: 'Đơn đặt vé', flights: 'Chuyến bay', banners: 'Banner trang chủ', users: 'Tài khoản' };
let currentTab = 'dashboard';
let bookings = [], flights = [], users = [];
let bookingStatusFilter = '';
let editingFlightId = null;

function logout() {
  Auth.clear();
  location.href = 'index.html';
}

// Gọi API admin; hết phiên hoặc mất quyền thì đưa về trang khách
async function adminApi(path, opts) {
  try {
    return await api(path, opts);
  } catch (e) {
    if (e.status === 401 || e.status === 403) {
      Auth.clear();
      location.replace('index.html');
    }
    throw e;
  }
}

function fail(e) { toast(e.message, 'error'); }

// ===== Tabs =====
function showTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.tab').forEach(t => t.classList.add('hidden'));
  $('tab-' + tab).classList.remove('hidden');
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  $('pageTitle').textContent = TITLES[tab];
  $('sidebar').classList.remove('open');
  refreshCurrent();
}
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));

function refreshCurrent() {
  if (currentTab === 'dashboard') loadDashboard();
  if (currentTab === 'bookings') loadBookings();
  if (currentTab === 'flights') loadFlights();
  if (currentTab === 'banners') loadBanners();
  if (currentTab === 'users') loadUsers();
}

const includes = (hay, q) => String(hay ?? '').toLowerCase().includes(q);

// ===== Tổng quan =====
async function loadDashboard() {
  try {
    const [s, pending] = await Promise.all([
      adminApi('/admin/stats'),
      adminApi('/admin/bookings/pending')
    ]);
    renderKpis(s);
    renderRevenueChart(s.revenueByDay);
    renderTopRoutes(s.topRoutes);
    renderPendingList(pending);
    setAwaitPill(s.awaitingBookings);
  } catch (e) { fail(e); }
}

function renderKpis(s) {
  const k = (cls, label, value, sub) => `
    <div class="kpi ${cls}"><div class="k-label">${label}</div><div class="k-value">${value}</div><div class="k-sub">${sub}</div></div>`;
  $('kpis').innerHTML =
    k('gold', 'Tổng doanh thu', money(s.totalRevenue), s.confirmedBookings + ' đơn đã xác nhận') +
    k('green', 'Doanh thu tháng này', money(s.monthRevenue), 'Theo ngày đặt vé') +
    k('', 'Vé đã bán', s.ticketsSold, s.totalBookings + ' đơn tất cả') +
    k('red', 'Chờ duyệt', s.awaitingBookings, s.pendingBookings + ' đơn đang giữ chỗ · ' + s.cancelledBookings + ' đã hủy') +
    k('', 'Chuyến bay', s.totalFlights, 'Trong hệ thống') +
    k('', 'Tài khoản', s.totalUsers, 'Khách và quản trị viên');
}

function setAwaitPill(n) {
  $('awaitPill').textContent = n;
  $('awaitPill').classList.toggle('hidden', !n);
}

function renderRevenueChart(days) {
  const max = Math.max(...days.map(d => d.revenue), 0);
  if (max === 0) {
    $('revChart').innerHTML = '<div class="empty" style="width:100%;align-self:center">Chưa có doanh thu trong 14 ngày gần đây.</div>';
    return;
  }
  $('revChart').innerHTML = days.map(d => {
    const h = Math.max(3, Math.round(d.revenue / max * 170));
    const dt = new Date(d.date + 'T00:00:00');
    const label = String(dt.getDate()).padStart(2, '0') + '/' + String(dt.getMonth() + 1).padStart(2, '0');
    return `<div class="bar-col" style="--h:${h}px">
      <div class="bar-tip">${label}: ${money(d.revenue)}</div>
      <div class="bar ${d.revenue ? '' : 'zero'}" style="height:${h}px"></div>
      <div class="bar-label">${label}</div></div>`;
  }).join('');
}

function renderTopRoutes(routes) {
  $('topRoutes').innerHTML = routes.length ? routes.map(r => `
    <div class="route-row">
      <div><b>${esc(r.route)}</b><small>${r.bookings} đơn</small></div>
      <b>${money(r.revenue)}</b>
    </div>`).join('') : '<div class="empty">Chưa có dữ liệu.</div>';
}

function renderPendingList(list) {
  if (!list.length) { $('dashPending').innerHTML = '<div class="empty">Không có đơn nào chờ duyệt 🎉</div>'; return; }
  $('dashPending').innerHTML = `<div class="table-wrap"><table>
    <thead><tr><th>Mã đặt chỗ</th><th>Khách</th><th>Chuyến</th><th>Thanh toán</th><th class="num">Số tiền</th><th></th></tr></thead>
    <tbody>${list.map(b => `<tr>
      <td class="code-cell">${esc(b.bookingCode)}</td>
      <td>${esc(b.userName || '')}<span class="sub-cell">${esc(b.userEmail || '')}</span></td>
      <td>${esc(b.flightCode)}<span class="sub-cell">${esc(b.departureAirport)} → ${esc(b.arrivalAirport)}</span></td>
      <td>${esc(PAYMENT_METHOD[b.paymentMethod] || b.paymentMethod || '')}</td>
      <td class="num"><b>${money(b.totalPrice)}</b></td>
      <td><div class="row-actions">
        <button class="btn green sm" onclick="approveBooking('${esc(b.bookingCode)}')">Duyệt</button>
        <button class="btn outline red sm" onclick="rejectBooking('${esc(b.bookingCode)}')">Từ chối</button>
      </div></td></tr>`).join('')}</tbody></table></div>`;
}

// ===== Đơn đặt vé =====
async function loadBookings() {
  try {
    bookings = await adminApi('/admin/bookings' + (bookingStatusFilter ? '?status=' + bookingStatusFilter : ''));
    renderBookings();
  } catch (e) { fail(e); }
}

function renderBookings() {
  const q = $('bookingSearch').value.trim().toLowerCase();
  const list = bookings.filter(b => !q ||
    [b.bookingCode, b.userEmail, b.userName, b.flightCode, b.departureAirport, b.arrivalAirport]
      .some(v => includes(v, q)));

  if (!list.length) { $('bookingTable').innerHTML = '<div class="empty">Không có đơn nào.</div>'; return; }

  $('bookingTable').innerHTML = `<table>
    <thead><tr><th>Mã đặt chỗ</th><th>Khách hàng</th><th>Chuyến bay</th><th>Ngày đặt</th><th>Trạng thái</th><th class="num">Số tiền</th><th></th></tr></thead>
    <tbody>${list.map(b => `<tr>
      <td class="code-cell">${esc(b.bookingCode)}</td>
      <td>${esc(b.userName || '')}<span class="sub-cell">${esc(b.userEmail || '')}</span></td>
      <td>${esc(b.flightCode)}<span class="sub-cell">${esc(b.departureAirport)} → ${esc(b.arrivalAirport)} · ${b.passengers.length} khách</span></td>
      <td>${fmtDateTime(b.createdAt)}</td>
      <td>${statusBadge(b.status)}</td>
      <td class="num"><b>${money(b.totalPrice)}</b></td>
      <td><div class="row-actions">
        <button class="btn outline sm" onclick="showBooking('${esc(b.bookingCode)}')">Chi tiết</button>
        ${b.status === 'AWAITING_CONFIRMATION' ? `
          <button class="btn green sm" onclick="approveBooking('${esc(b.bookingCode)}')">Duyệt</button>
          <button class="btn outline red sm" onclick="rejectBooking('${esc(b.bookingCode)}')">Từ chối</button>` : ''}
      </div></td></tr>`).join('')}</tbody></table>`;
}

document.querySelectorAll('#bookingFilters .filter').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('#bookingFilters .filter').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  bookingStatusFilter = btn.dataset.status;
  loadBookings();
}));
$('bookingSearch').addEventListener('input', renderBookings);

function showBooking(code) {
  const b = bookings.find(x => x.bookingCode === code);
  if (!b) return;
  $('bookingDetail').innerHTML = `
    <div class="detail-head"><span class="detail-code">${esc(b.bookingCode)}</span>${statusBadge(b.status)}</div>
    <div class="detail-row"><span>Khách hàng</span><span>${esc(b.userName || '')} · ${esc(b.userEmail || '')}</span></div>
    <div class="detail-row"><span>Chuyến bay</span><span>${esc(b.flightCode)} · ${esc(b.departureAirport)} → ${esc(b.arrivalAirport)}</span></div>
    <div class="detail-row"><span>Khởi hành</span><span>${fmtDateTime(b.departureTime)}</span></div>
    <div class="detail-row"><span>Ngày đặt</span><span>${fmtDateTime(b.createdAt)}</span></div>
    <div class="detail-row"><span>Thanh toán</span><span>${esc(PAYMENT_METHOD[b.paymentMethod] || 'Chưa chọn')}</span></div>
    <div class="detail-row"><span>Tổng tiền</span><span>${money(b.totalPrice)}</span></div>
    <div class="detail-block"><h4>Hành khách</h4>
      ${b.passengers.map(p => `<div class="detail-row"><span>${esc(p.fullName)}</span><span>${p.seatClass === 'BUSINESS' ? 'Business' : 'Economy'}${p.seatNumber ? ' · ' + esc(p.seatNumber) : ''}</span></div>`).join('')}
    </div>
    ${b.status === 'AWAITING_CONFIRMATION' ? `<div class="detail-actions">
      <button class="btn green" onclick="approveBooking('${esc(b.bookingCode)}')">Duyệt đơn</button>
      <button class="btn outline red" onclick="rejectBooking('${esc(b.bookingCode)}')">Từ chối</button></div>` : ''}`;
  openModal('bookingModal');
}

async function approveBooking(code) {
  if (!confirm('Duyệt đơn ' + code + '?')) return;
  await bookingAction(code, 'approve', 'Đã duyệt đơn ' + code);
}
async function rejectBooking(code) {
  if (!confirm('Từ chối đơn ' + code + '? Ghế sẽ được trả lại.')) return;
  await bookingAction(code, 'reject', 'Đã từ chối đơn ' + code);
}
async function bookingAction(code, action, msg) {
  try {
    await adminApi(`/admin/bookings/${encodeURIComponent(code)}/${action}`, { method: 'POST' });
    toast(msg, 'success');
    closeModalById('bookingModal');
    refreshCurrent();
    if (currentTab !== 'dashboard') refreshAwaitPill();
  } catch (e) { fail(e); }
}

async function refreshAwaitPill() {
  try {
    const p = await adminApi('/admin/bookings/pending');
    setAwaitPill(p.length);
  } catch (e) { /* bỏ qua */ }
}

// ===== Chuyến bay =====
async function loadFlights() {
  try {
    flights = await adminApi('/admin/flights');
    renderFlights();
  } catch (e) { fail(e); }
}

function renderFlights() {
  const q = $('flightSearch').value.trim().toLowerCase();
  const list = flights
    .filter(f => !q || [f.flightCode, f.airline, f.departureAirport, f.arrivalAirport].some(v => includes(v, q)))
    .sort((a, b) => String(b.departureTime).localeCompare(String(a.departureTime)));

  if (!list.length) { $('flightTable').innerHTML = '<div class="empty">Chưa có chuyến bay nào.</div>'; return; }

  const seat = (avail, total) => {
    if (!total) return '<span class="muted">—</span>';
    const sold = total - avail;
    return `${sold}/${total}<div class="seat-bar"><i style="width:${Math.round(sold / total * 100)}%"></i></div>`;
  };

  $('flightTable').innerHTML = `<table>
    <thead><tr><th>Chuyến bay</th><th>Hành trình</th><th>Khởi hành</th><th class="num">Giá Economy</th><th>Economy đã bán</th><th>Business đã bán</th><th>Trạng thái</th><th></th></tr></thead>
    <tbody>${list.map(f => `<tr>
      <td class="code-cell">${esc(f.flightCode)}<span class="sub-cell">${esc(f.airline)}</span></td>
      <td><b>${esc(f.departureAirport)} → ${esc(f.arrivalAirport)}</b></td>
      <td>${fmtDateTime(f.departureTime)}<span class="sub-cell">Đến ${fmtTime(f.arrivalTime)}</span></td>
      <td class="num">${money(f.priceEconomy)}${f.priceBusiness ? `<span class="sub-cell">Business ${money(f.priceBusiness)}</span>` : ''}</td>
      <td>${seat(f.availableSeatsEconomy, f.totalSeatsEconomy)}</td>
      <td>${seat(f.availableSeatsBusiness, f.totalSeatsBusiness)}</td>
      <td>${statusBadge(f.status, FLIGHT_STATUS)}</td>
      <td><div class="row-actions">
        <button class="btn outline sm" onclick="openFlightModal(${f.id})">Sửa</button>
        <button class="btn outline red sm" onclick="deleteFlight(${f.id})">Xóa</button>
      </div></td></tr>`).join('')}</tbody></table>`;
}
$('flightSearch').addEventListener('input', renderFlights);

const toLocalInput = t => (t || '').slice(0, 16);

function openFlightModal(id) {
  editingFlightId = id || null;
  const f = id ? flights.find(x => x.id === id) : null;
  $('flightModalTitle').textContent = f ? 'Sửa chuyến bay ' + f.flightCode : 'Thêm chuyến bay';
  $('fCode').value = f ? f.flightCode : '';
  $('fAirline').value = f ? f.airline : 'Vietnam Airlines';
  $('fFrom').value = f ? f.departureAirport : '';
  $('fTo').value = f ? f.arrivalAirport : '';
  $('fDep').value = f ? toLocalInput(f.departureTime) : '';
  $('fArr').value = f ? toLocalInput(f.arrivalTime) : '';
  $('fPriceE').value = f ? f.priceEconomy : '';
  $('fPriceB').value = f ? (f.priceBusiness || 0) : '';
  $('fSeatsE').value = f ? f.totalSeatsEconomy : '';
  $('fSeatsB').value = f ? (f.totalSeatsBusiness || 0) : 0;
  $('fStatus').value = f ? f.status : 'SCHEDULED';

  if (f) {
    const bE = f.totalSeatsEconomy - f.availableSeatsEconomy;
    const bB = (f.totalSeatsBusiness || 0) - (f.availableSeatsBusiness || 0);
    $('flightHint').textContent = `Đã bán ${bE} ghế Economy và ${bB} ghế Business, tổng số ghế không được thấp hơn các số này.`;
  } else {
    $('flightHint').textContent = '';
  }
  openModal('flightModal');
}

async function saveFlight() {
  const body = {
    flightCode: $('fCode').value.trim(),
    airline: $('fAirline').value.trim(),
    departureAirport: $('fFrom').value.trim(),
    arrivalAirport: $('fTo').value.trim(),
    departureTime: $('fDep').value,
    arrivalTime: $('fArr').value,
    priceEconomy: Number($('fPriceE').value),
    priceBusiness: Number($('fPriceB').value || 0),
    totalSeatsEconomy: Number($('fSeatsE').value),
    totalSeatsBusiness: Number($('fSeatsB').value || 0),
    status: $('fStatus').value
  };
  const btn = $('flightSaveBtn');
  btn.disabled = true;
  try {
    if (editingFlightId) {
      await adminApi('/admin/flights/' + editingFlightId, { method: 'PUT', body });
      toast('Đã cập nhật chuyến bay', 'success');
    } else {
      await adminApi('/admin/flights', { method: 'POST', body });
      toast('Đã thêm chuyến bay', 'success');
    }
    closeModalById('flightModal');
    loadFlights();
  } catch (e) { fail(e); }
  finally { btn.disabled = false; }
}

async function deleteFlight(id) {
  const f = flights.find(x => x.id === id);
  if (!confirm(`Xóa chuyến bay ${f ? f.flightCode : id}? Thao tác này không thể hoàn tác.`)) return;
  try {
    await adminApi('/admin/flights/' + id, { method: 'DELETE' });
    toast('Đã xóa chuyến bay', 'success');
    loadFlights();
  } catch (e) { fail(e); }
}

// ===== Tài khoản =====
async function loadUsers() {
  try {
    users = await adminApi('/admin/users');
    renderUsers();
  } catch (e) { fail(e); }
}

function renderUsers() {
  const q = $('userSearch').value.trim().toLowerCase();
  const list = users.filter(u => !q || [u.fullName, u.email, u.phone].some(v => includes(v, q)));
  if (!list.length) { $('userTable').innerHTML = '<div class="empty">Không có tài khoản nào.</div>'; return; }

  $('userTable').innerHTML = `<table>
    <thead><tr><th>Họ tên</th><th>Email</th><th>Điện thoại</th><th>Vai trò</th><th>Ngày tạo</th><th class="num">Số đơn</th><th></th></tr></thead>
    <tbody>${list.map(u => {
      const me = u.email === Auth.email;
      return `<tr>
        <td><b>${esc(u.fullName)}</b></td>
        <td>${esc(u.email)}</td>
        <td>${esc(u.phone || '—')}</td>
        <td>${statusBadge(u.role, { ADMIN: 'Quản trị', USER: 'Khách hàng' })}</td>
        <td>${fmtDate(u.createdAt)}</td>
        <td class="num">${u.bookingCount}</td>
        <td><div class="row-actions">${me ? '<span class="muted">Bạn</span>' : `
          <button class="btn outline sm" onclick="toggleRole(${u.id})">${u.role === 'ADMIN' ? 'Hạ xuống khách' : 'Nâng lên admin'}</button>
          <button class="btn outline red sm" onclick="deleteUser(${u.id})">Xóa</button>`}
        </div></td></tr>`;
    }).join('')}</tbody></table>`;
}
$('userSearch').addEventListener('input', renderUsers);

async function toggleRole(id) {
  const u = users.find(x => x.id === id);
  if (!u) return;
  const next = u.role === 'ADMIN' ? 'USER' : 'ADMIN';
  if (!confirm(`Đổi vai trò của ${u.email} thành ${next === 'ADMIN' ? 'Quản trị viên' : 'Khách hàng'}?`)) return;
  try {
    await adminApi(`/admin/users/${id}/role`, { method: 'PUT', body: { role: next } });
    toast('Đã cập nhật vai trò', 'success');
    loadUsers();
  } catch (e) { fail(e); }
}

async function deleteUser(id) {
  const u = users.find(x => x.id === id);
  if (!confirm(`Xóa tài khoản ${u ? u.email : id}?`)) return;
  try {
    await adminApi('/admin/users/' + id, { method: 'DELETE' });
    toast('Đã xóa tài khoản', 'success');
    loadUsers();
  } catch (e) { fail(e); }
}

// ===== Khởi động =====
$('adminName').textContent = Auth.name || 'Quản trị viên';
$('adminEmail').textContent = Auth.email || '';
showTab('dashboard');


// ===== Banner trang chủ =====
let bannerData = [];
const BANNER_BLANK = { image: '', small: '', title: '', button: '', link: '' };

async function loadBanners() {
  try {
    const d = await api('/banners', { auth: false });
    bannerData = Array.isArray(d) && d.length ? d.map(b => ({ ...BANNER_BLANK, ...b })) : null;
  } catch (e) {
    bannerData = null;
    toast('Chưa lấy được banner từ máy chủ (' + e.message + '). Đang hiện banner mặc định.', 'error');
  }
  if (!bannerData) bannerData = (typeof BANNERS !== 'undefined' ? BANNERS : []).map(b => ({ ...BANNER_BLANK, ...b }));
  renderBannerEditor();
}

function renderBannerEditor() {
  const box = $('bannerList');
  if (!bannerData.length) { box.innerHTML = '<div class="panel empty">Chưa có banner nào. Bấm “+ Thêm banner”.</div>'; return; }
  box.innerHTML = bannerData.map((b, i) => `
    <div class="panel banner-card">
      <div class="banner-preview"${b.image ? ` style="background-image:url('${esc(b.image)}')"` : ''}>
        ${b.image ? '' : '<span>Chưa có ảnh</span>'}
        <div class="banner-preview-text">
          <small>${esc(b.small)}</small>
          <b>${esc(b.title).replace(/\n/g, '<br>')}</b>
        </div>
        <span class="banner-no">${String(i + 1).padStart(2, '0')}</span>
      </div>
      <div class="banner-form">
        <div class="banner-img-row">
          <label class="btn outline sm">Tải ảnh lên<input type="file" accept="image/*" hidden onchange="pickBannerImage(${i}, this)"></label>
          <button class="btn outline red sm" ${b.image ? '' : 'disabled'} onclick="clearBannerImage(${i})">Xoá ảnh</button>
          <input data-i="${i}" data-k="image" placeholder="hoặc dán link ảnh (https://...)" value="${b.image && !b.image.startsWith('data:') ? esc(b.image) : ''}" oninput="bannerField(this)" onchange="renderBannerEditor()">
        </div>
        <label>Dòng chữ nhỏ<input data-i="${i}" data-k="small" value="${esc(b.small)}" oninput="bannerField(this)" placeholder="Đại tiệc ưu đãi"></label>
        <label>Tiêu đề (Enter để xuống dòng)<textarea data-i="${i}" data-k="title" rows="2" oninput="bannerField(this)" placeholder="Bay khắp Việt Nam giá tốt mỗi ngày">${esc(b.title)}</textarea></label>
        <div class="banner-two">
          <label>Chữ trên nút<input data-i="${i}" data-k="button" value="${esc(b.button)}" oninput="bannerField(this)" placeholder="Đặt vé ngay (để trống = không hiện nút)"></label>
          <label>Link của nút<input data-i="${i}" data-k="link" value="${esc(b.link)}" oninput="bannerField(this)" placeholder="để trống = chuyển tới ô tìm chuyến"></label>
        </div>
        <div class="row-actions">
          <button class="btn outline sm" ${i === 0 ? 'disabled' : ''} onclick="moveBanner(${i}, -1)">▲</button>
          <button class="btn outline sm" ${i === bannerData.length - 1 ? 'disabled' : ''} onclick="moveBanner(${i}, 1)">▼</button>
          <button class="btn outline red sm" onclick="deleteBanner(${i})">Xoá banner</button>
        </div>
      </div>
    </div>`).join('');
}

// Gõ chữ chỉ cập nhật dữ liệu + xem trước, không vẽ lại cả danh sách (để không mất con trỏ)
function bannerField(el) {
  const i = +el.dataset.i, k = el.dataset.k;
  bannerData[i][k] = el.value;
  const card = el.closest('.banner-card');
  if (k === 'small') card.querySelector('.banner-preview-text small').textContent = el.value;
  if (k === 'title') card.querySelector('.banner-preview-text b').innerHTML = esc(el.value).replace(/\n/g, '<br>');
}

function addBanner() { bannerData.push({ ...BANNER_BLANK }); renderBannerEditor(); window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); }
function deleteBanner(i) {
  if (!confirm('Xoá banner số ' + (i + 1) + '?')) return;
  bannerData.splice(i, 1); renderBannerEditor();
}
function moveBanner(i, d) {
  const j = i + d;
  if (j < 0 || j >= bannerData.length) return;
  [bannerData[i], bannerData[j]] = [bannerData[j], bannerData[i]];
  renderBannerEditor();
}
function clearBannerImage(i) { bannerData[i].image = ''; renderBannerEditor(); }

// Chọn ảnh từ máy: thu nhỏ còn tối đa 1920px rồi nén JPEG, lưu thẳng vào banner (không cần API upload riêng)
function pickBannerImage(i, input) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  if (!file.type.startsWith('image/')) { toast('Vui lòng chọn file ảnh', 'error'); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 1920 / img.width);
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    let data = cv.toDataURL('image/jpeg', 0.82);
    if (data.length > 1_500_000) data = cv.toDataURL('image/jpeg', 0.65);
    URL.revokeObjectURL(url);
    bannerData[i].image = data;
    renderBannerEditor();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Không đọc được ảnh này', 'error'); };
  img.src = url;
}

async function saveBanners() {
  const list = bannerData.map(b => ({
    image: (b.image || '').trim(), small: (b.small || '').trim(), title: (b.title || '').trim(),
    button: (b.button || '').trim(), link: (b.link || '').trim()
  }));
  if (list.some(b => !b.image && !b.title)) { toast('Mỗi banner cần có ảnh hoặc tiêu đề', 'error'); return; }
  const btn = $('bannerSaveBtn');
  btn.disabled = true;
  try {
    const kb = Math.round(JSON.stringify(list).length / 1024);
    console.log('Gửi banner:', list.length, 'banner,', kb, 'KB');
    await adminApi('/admin/banners', { method: 'PUT', body: list });
    toast('Đã lưu banner. Tải lại trang khách để xem.', 'success');
  } catch (e) {
    // Hiện kèm mã lỗi HTTP để biết nguyên nhân (400 = dữ liệu bị từ chối, 404/405 = chưa có API, 413 = quá lớn, 500 = lỗi server)
    toast(e.message + (e.status ? ' (mã ' + e.status + ')' : ''), 'error');
    console.error('Lưu banner lỗi', e);
  }
  finally { btn.disabled = false; }
}
