/* Dùng chung cho trang khách (index.html) và trang admin (admin.html) */

const API_BASE = '/api';

const Auth = {
  get token() { return localStorage.getItem('token'); },
  get email() { return localStorage.getItem('userEmail'); },
  get role() { return localStorage.getItem('userRole'); },
  get name() { return localStorage.getItem('userName'); },
  save(d) {
    localStorage.setItem('token', d.token);
    localStorage.setItem('userEmail', d.email);
    localStorage.setItem('userRole', d.role);
    localStorage.setItem('userName', d.fullName || '');
  },
  clear() {
    ['token', 'userEmail', 'userRole', 'userName'].forEach(k => localStorage.removeItem(k));
  }
};

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// Gọi API: tự gắn JWT, tự đọc {"message": "..."} khi lỗi, ném ApiError
async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && Auth.token) headers['Authorization'] = 'Bearer ' + Auth.token;

  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw new ApiError('Không kết nối được máy chủ', 0);
  }

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { /* không phải JSON */ }

  if (!res.ok) {
    // Token hết hạn / không còn hợp lệ: xóa phiên cũ và cập nhật giao diện (trang khách có renderAuth)
    if (res.status === 401 && auth && Auth.token) {
      Auth.clear();
      if (typeof renderAuth === 'function') renderAuth();
    }
    let msg = data && data.message;
    if (!msg) {
      msg = (res.status === 401 || res.status === 403)
        ? 'Phiên đăng nhập đã hết hạn hoặc bạn không đủ quyền'
        : 'Lỗi ' + res.status;
    }
    throw new ApiError(msg, res.status);
  }
  return data;
}

// Chống chèn HTML khi đưa dữ liệu người dùng nhập vào innerHTML
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

const $ = id => document.getElementById(id);
const money = n => Number(n || 0).toLocaleString('vi-VN') + 'đ';
const fmtTime = t => t ? new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
const fmtDate = t => t ? new Date(t).toLocaleDateString('vi-VN') : '';
const fmtDateTime = t => t ? new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';

const BOOKING_STATUS = {
  PENDING: 'Đang giữ chỗ',
  AWAITING_CONFIRMATION: 'Chờ duyệt',
  CONFIRMED: 'Đã xác nhận',
  CANCELLED: 'Đã hủy',
  COMPLETED: 'Hoàn tất'
};

const FLIGHT_STATUS = {
  SCHEDULED: 'Đúng lịch',
  DELAYED: 'Hoãn',
  CANCELLED: 'Đã hủy',
  DEPARTED: 'Đã cất cánh',
  ARRIVED: 'Đã hạ cánh'
};

const PAYMENT_METHOD = { CASH: 'Tiền mặt', BANK_TRANSFER: 'Chuyển khoản' };

const AIRPORTS = {
  HAN: 'Hà Nội', SGN: 'TP. Hồ Chí Minh', DAD: 'Đà Nẵng', PQC: 'Phú Quốc',
  CXR: 'Nha Trang', HPH: 'Hải Phòng', VII: 'Vinh', HUI: 'Huế', UIH: 'Quy Nhơn',
  VCA: 'Cần Thơ', DLI: 'Đà Lạt', VDO: 'Vân Đồn', BMV: 'Buôn Ma Thuột', THD: 'Thanh Hóa'
};
const airportCity = code => AIRPORTS[String(code || '').toUpperCase()] || '';

// Tên đầy đủ sân bay, hiện ở danh sách chọn điểm đi / điểm đến
const AIRPORT_NAMES = {
  HAN: 'Sân bay quốc tế Nội Bài', SGN: 'Sân bay quốc tế Tân Sơn Nhất', DAD: 'Sân bay quốc tế Đà Nẵng',
  PQC: 'Sân bay quốc tế Phú Quốc', CXR: 'Sân bay quốc tế Cam Ranh', HPH: 'Sân bay quốc tế Cát Bi',
  VII: 'Sân bay Vinh', HUI: 'Sân bay quốc tế Phú Bài', UIH: 'Sân bay Phù Cát', VCA: 'Sân bay quốc tế Cần Thơ',
  DLI: 'Sân bay Liên Khương', VDO: 'Sân bay quốc tế Vân Đồn', BMV: 'Sân bay Buôn Ma Thuột', THD: 'Sân bay Thọ Xuân'
};

function statusBadge(status, labels = BOOKING_STATUS) {
  return `<span class="status-badge ${esc(status)}">${esc(labels[status] || status)}</span>`;
}

// Thông báo nhỏ góc phải màn hình
function toast(message, type = 'info') {
  let box = $('toastBox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toastBox';
    document.body.appendChild(box);
  }
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  }, type === 'error' ? 5000 : 3000);
}

function openModal(id) { $(id).classList.remove('hidden'); }
function closeModalById(id) { $(id).classList.add('hidden'); }

// Bấm Esc hoặc bấm nền tối để đóng modal
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal:not(.hidden)').forEach(m => m.classList.add('hidden'));
  }
});
document.addEventListener('mousedown', e => {
  if (e.target.classList && e.target.classList.contains('modal')) e.target.classList.add('hidden');
});

// ===== Thu gọn / mở rộng thanh menu bên trái (nhớ lựa chọn trong trình duyệt) =====
function toggleSidebar() {
  const collapsed = document.body.classList.toggle('side-collapsed');
  try { localStorage.setItem('sideCollapsed', collapsed ? '1' : '0'); } catch (e) { /* bỏ qua */ }
}
try {
  if (localStorage.getItem('sideCollapsed') === '1') document.body.classList.add('side-collapsed');
} catch (e) { /* bỏ qua */ }

// ===== Ô chọn ngày hiển thị dd/mm/yyyy =====
// <input type="date"> của trình duyệt hiện ngày theo ngôn ngữ của máy (có thể là mm/dd/yyyy).
// Ô date gốc vẫn giữ giá trị ISO yyyy-mm-dd (ẩn đi, code cũ đọc/ghi .value như bình thường);
// phía trước thêm ô chữ dd/mm/yyyy tự chèn dấu "/" và một nút mở lịch.
function enhanceDateInput(native) {
  const wrap = native.parentElement;
  wrap.classList.add('date-wrap');
  native.classList.add('date-native');
  native.tabIndex = -1;

  const text = document.createElement('input');
  text.type = 'text';
  text.className = 'date-text';
  text.inputMode = 'numeric';
  text.placeholder = 'dd/mm/yyyy';
  text.maxLength = 10;
  text.autocomplete = 'off';
  if (native.id) {
    text.id = native.id + 'Text';
    const label = document.querySelector('label[for="' + native.id + '"]');
    if (label) label.htmlFor = text.id;
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'date-btn';
  btn.title = 'Chọn ngày';
  btn.setAttribute('aria-label', 'Chọn ngày');
  btn.innerHTML = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  btn.addEventListener('click', () => {
    try { native.showPicker(); } catch (e) { native.focus(); native.click(); }
  });

  wrap.insertBefore(text, native);
  wrap.appendChild(btn);

  const valueProp = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const toText = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : '';

  // Code khác gán native.value = 'yyyy-mm-dd' thì ô chữ tự cập nhật theo
  Object.defineProperty(native, 'value', {
    configurable: true,
    get() { return valueProp.get.call(this); },
    set(v) {
      valueProp.set.call(this, v);
      text.value = toText(this.value);
      text.classList.remove('invalid');
    }
  });
  // Chọn từ lịch thì ô chữ hiện lại theo dd/mm/yyyy
  native.addEventListener('change', () => {
    text.value = toText(valueProp.get.call(native));
    text.classList.remove('invalid');
  });

  text.addEventListener('input', () => {
    const d = text.value.replace(/\D/g, '').slice(0, 8);
    text.value = d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4)
               : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;

    let iso = '';
    if (d.length === 8) {
      const dd = +d.slice(0, 2), mm = +d.slice(2, 4), yy = +d.slice(4);
      const dt = new Date(yy, mm - 1, dd);
      if (yy >= 1900 && dt.getFullYear() === yy && dt.getMonth() === mm - 1 && dt.getDate() === dd) {
        iso = d.slice(4) + '-' + d.slice(2, 4) + '-' + d.slice(0, 2);
        if (native.min && iso < native.min) iso = ''; // sớm hơn ngày tối thiểu (hôm nay)
      }
    }
    text.classList.toggle('invalid', d.length === 8 && !iso);
    if (iso !== valueProp.get.call(native)) {
      valueProp.set.call(native, iso);
      native.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });

  // Enter trong ô chữ chạy cùng xử lý như Enter ở ô date gốc
  text.addEventListener('keydown', e => {
    if (e.key === 'Enter') native.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
}
