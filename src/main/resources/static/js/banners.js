/* ===== CẤU HÌNH BANNER TRANG CHỦ — chỉnh ở đây =====
   image : đường dẫn ảnh (vd 'img/banner1.jpg'), nên dùng ảnh ngang 1920x1080 trở lên. Bỏ trống = nền xanh mặc định
   small : dòng chữ nhỏ phía trên
   title : tiêu đề lớn (xuống dòng bằng \n)
   button: chữ trên nút. Bỏ trống = không hiện nút
   link  : (tuỳ chọn) bấm nút thì mở link này; không có link thì nút đưa tới ô "Từ" của thẻ tìm chuyến
   Thêm / bớt banner bằng cách thêm / xoá một khối { ... }. Số 01, 02, 03... tự tăng theo số banner. */
const BANNER_INTERVAL = 6000; // thời gian tự chuyển banner (ms); đặt 0 để tắt tự chuyển
const BANNERS = [
  { image: '', small: 'Đại tiệc ưu đãi', title: 'Bay khắp Việt Nam\ngiá tốt mỗi ngày', button: 'Đặt vé ngay' },
  { image: '', small: 'Khám phá', title: 'Hà Nội – Đà Nẵng – Phú Quốc\ntrong tầm tay', button: 'Khám phá ngay' },
  { image: '', small: 'Ưu đãi mùa lễ hội', title: 'Ngàn quà hấp dẫn\ndành cho bạn', button: 'Xem ngay' }
];
