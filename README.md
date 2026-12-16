# Vemaybay — Hệ thống đặt vé máy bay

Bài tập lớn: website đặt vé máy bay gồm tìm chuyến bay, đặt vé nhiều hành khách, thanh toán (tiền mặt / chuyển khoản QR) và trang admin duyệt đơn.

## Công nghệ

| Phần | Công nghệ |
|------|-----------|
| Backend | Java 17, Spring Boot 4.2, Spring Web MVC, Spring Data JPA (Hibernate) |
| Bảo mật | Spring Security, JWT (jjwt 0.11.5), BCrypt, phân quyền `USER` / `ADMIN` |
| Cơ sở dữ liệu | Microsoft SQL Server (Express) |
| Frontend | HTML + CSS + JavaScript thuần (nằm trong `src/main/resources/static`) |

## Chức năng

- Đăng ký / đăng nhập, mật khẩu băm BCrypt, xác thực bằng JWT.
- Tìm chuyến bay theo điểm đi, điểm đến, ngày bay.
- Đặt vé cho nhiều hành khách (Economy / Business), tự trừ ghế bằng một câu `UPDATE` có điều kiện (`reserveSeats`), nên 2 người đặt cùng lúc không thể bán lố ghế cuối.
- Giữ chỗ 15 phút; quá hạn mà chưa thanh toán thì **tự hủy và trả ghế** (tác vụ chạy mỗi phút). Chọn phương thức thanh toán: **tiền mặt** hoặc **chuyển khoản** (hiện mã QR).
- Xem danh sách vé của tôi.
- Admin: xem các đơn chờ duyệt, **duyệt** hoặc **từ chối** (từ chối sẽ trả lại ghế).
- Chủ booking hoặc admin mới được xem / hủy booking; user khác nhận lỗi 403.
- Chủ vé chỉ tự hủy được khi đơn ở `PENDING` / `AWAITING_CONFIRMATION`; đơn `CONFIRMED` chỉ admin hủy được, đơn `COMPLETED` không hủy được.
- Mọi thao tác đổi trạng thái đơn (hủy, duyệt, từ chối, thanh toán) khóa dòng booking nên không bao giờ trả ghế hai lần.

### Luồng trạng thái booking

```
PENDING ──(chọn tiền mặt / báo đã chuyển khoản)──> AWAITING_CONFIRMATION
   AWAITING_CONFIRMATION ──admin duyệt──> CONFIRMED
   AWAITING_CONFIRMATION ──admin từ chối──> CANCELLED (trả ghế)
   PENDING / AWAITING_CONFIRMATION ──chủ vé hủy──> CANCELLED (trả ghế)
   PENDING ──quá 15 phút chưa thanh toán──> CANCELLED (tự động, trả ghế)
   CONFIRMED ──admin hủy──> CANCELLED (trả ghế)
```

## Yêu cầu cài đặt

- JDK 17 trở lên
- SQL Server (bản Express là đủ) + SSMS hoặc Azure Data Studio
- Không cần cài Maven, đã có sẵn Maven Wrapper (`mvnw`)

## Cách chạy

### 1. Tạo database

Mở SSMS, chạy file [`database/01_create_database.sql`](database/01_create_database.sql). File này tạo database `flight_booking` và user `appuser`. Nhớ đổi mật khẩu trong file.

> Nếu dùng SQL Server Express: bật **TCP/IP** trong *SQL Server Configuration Manager* → *SQL Server Network Configuration*, và bật chế độ đăng nhập *SQL Server and Windows Authentication mode*, rồi restart service.

### 2. Cấu hình kết nối

Sửa `src/main/resources/application.properties` cho khớp máy của bạn:

```properties
spring.datasource.url=jdbc:sqlserver://TEN_MAY\\SQLEXPRESS;databaseName=flight_booking;encrypt=true;trustServerCertificate=true
spring.datasource.username=appuser
spring.datasource.password=<mật khẩu đã đặt ở bước 1>

jwt.secret=<chuỗi ngẫu nhiên dài ít nhất 32 ký tự>
jwt.expiration=86400000
```

### 3. Chạy ứng dụng

```bash
# Windows
mvnw.cmd spring-boot:run

# Linux / macOS
./mvnw spring-boot:run
```

Lần chạy đầu, Hibernate tự tạo các bảng `users`, `flights`, `bookings`, `passengers`. Mở trình duyệt vào <http://localhost:8080>.

### 4. Nạp dữ liệu mẫu

Sau khi ứng dụng đã chạy ít nhất một lần, mở và chạy [`database/02_seed_data.sql`](database/02_seed_data.sql) để có chuyến bay mẫu (HAN ↔ SGN, HAN → DAD, DAD → SGN, SGN → PQC; ngày bay là 1–3 ngày tới).

Khi tìm chuyến, nhập mã sân bay 3 chữ in hoa (vd `HAN` → `SGN`) và đúng ngày bay.

### 5. Tạo tài khoản admin

Ứng dụng không có màn hình tạo admin. Cách làm:

1. Đăng ký một tài khoản trên web, ví dụ `admin@example.com`.
2. Chạy lệnh nâng quyền (có sẵn cuối file `02_seed_data.sql`):
   ```sql
   UPDATE dbo.users SET role = 'ADMIN' WHERE email = 'admin@example.com';
   ```
3. Đăng xuất rồi đăng nhập lại. Tab **Admin** sẽ hiện ra.

## Xử lý lỗi thường gặp

**`The UPDATE statement conflicted with the CHECK constraint "CK__bookings__status__..."`**
Database cũ được tạo khi enum `BookingStatus` chưa có `AWAITING_CONFIRMATION`. `ddl-auto=update` không sửa constraint cũ. Chạy [`database/fix_booking_status_constraint.sql`](database/fix_booking_status_constraint.sql), không cần restart ứng dụng.

**Không kết nối được SQL Server** — kiểm tra TCP/IP đã bật, tên instance trong URL đúng (`TEN_MAY\\SQLEXPRESS`), và service *SQL Server Browser* đang chạy.

## API

Các API trả lỗi dạng `{"message": "..."}` với mã HTTP tương ứng: 400 (dữ liệu không hợp lệ), 401 (chưa đăng nhập / token hết hạn), 403 (không đủ quyền), 409 (sai trạng thái nghiệp vụ, hết ghế...). Dữ liệu gửi lên được kiểm tra bằng `@Valid`.

| Method | Đường dẫn | Quyền | Mô tả |
|--------|-----------|-------|-------|
| POST | `/api/auth/register` | công khai | Đăng ký, trả JWT |
| POST | `/api/auth/login` | công khai | Đăng nhập, trả JWT |
| GET | `/api/auth/me` | đăng nhập | Thông tin tài khoản |
| GET | `/api/flights` | công khai | Danh sách chuyến bay |
| POST | `/api/flights/search` | công khai | Tìm chuyến (`departureAirport`, `arrivalAirport`, `departureDate`) |
| POST | `/api/flights` | ADMIN | Tạo chuyến bay |
| POST | `/api/bookings` | đăng nhập | Đặt vé |
| GET | `/api/bookings/my` | đăng nhập | Vé của tôi |
| GET | `/api/bookings/{code}` | chủ vé / ADMIN | Chi tiết booking |
| POST | `/api/bookings/{code}/payment-method` | chủ vé | Chọn `CASH` hoặc `BANK_TRANSFER` |
| POST | `/api/bookings/{code}/mark-paid` | chủ vé | Báo đã chuyển khoản |
| DELETE | `/api/bookings/{code}` | chủ vé / ADMIN | Hủy booking, trả ghế (chủ vé chỉ hủy được đơn chưa xác nhận) |
| GET | `/api/admin/bookings/pending` | ADMIN | Đơn chờ duyệt |
| POST | `/api/admin/bookings/{code}/approve` | ADMIN | Duyệt đơn |
| POST | `/api/admin/bookings/{code}/reject` | ADMIN | Từ chối đơn, trả ghế |

Gửi kèm header `Authorization: Bearer <token>` cho các API cần đăng nhập.

## Cấu trúc thư mục

```
src/main/java/com/example/vemaybay
├── config        SecurityConfig, GlobalExceptionHandler
├── controller    Auth, Flight, Booking, Admin
├── service       AuthService, FlightService, BookingService (logic nghiệp vụ)
├── repository    Spring Data JPA
├── entity        User, Flight, Booking, Passenger + enum
├── dto           Request / Response
└── security      JwtUtil, JwtAuthFilter, UserDetailsServiceImpl
src/main/resources/static     Giao diện web (index.html, css, js)
database                      Script SQL (tạo DB, dữ liệu mẫu, sửa constraint)
```

## Hạn chế đã biết

- Chưa có test tự động (chỉ có `contextLoads`, cần SQL Server đang chạy).
- Token JWT lưu ở `localStorage`; muốn an toàn hơn nữa nên chuyển sang cookie `HttpOnly`.
- `/api/bookings/lookup` và `/checkin` không cần đăng nhập, chưa giới hạn số lần thử (mã đặt chỗ đủ dài nên khó đoán, nhưng nên thêm rate limit nếu đưa lên Internet).
- Tác vụ nhả ghế quá hạn chạy trong từng tiến trình; nếu chạy nhiều instance cùng lúc thì vẫn an toàn (có khóa dòng) nhưng sẽ quét trùng.
- Thanh toán chuyển khoản chỉ hiện mã QR và do admin duyệt thủ công, chưa tích hợp cổng thanh toán.

## Trang quản trị (admin.html)

Đăng nhập bằng tài khoản có role `ADMIN` thì tự chuyển sang `/admin.html`. Khách thường vào trang này sẽ bị đưa về `/index.html`, và mọi API `/api/admin/**` đều chỉ cho ADMIN.

| Chức năng | API |
|---|---|
| Doanh thu, thống kê | `GET /api/admin/stats` |
| Xem / thêm chuyến bay | `GET`, `POST /api/admin/flights` |
| Sửa / xóa chuyến bay | `PUT`, `DELETE /api/admin/flights/{id}` |
| Danh sách tài khoản | `GET /api/admin/users` |
| Đổi vai trò / xóa tài khoản | `PUT /api/admin/users/{id}/role`, `DELETE /api/admin/users/{id}` |
| Tất cả đơn (lọc `?status=`) | `GET /api/admin/bookings` |
| Duyệt / từ chối đơn | `POST /api/admin/bookings/{code}/approve`, `.../reject` |

Quy tắc: không xóa chuyến bay đã có đơn (hãy đặt trạng thái CANCELLED để ngừng bán), không giảm tổng ghế thấp hơn số ghế đã bán, không tự đổi quyền hoặc tự xóa tài khoản của chính mình. Doanh thu chỉ tính các đơn đã `CONFIRMED`.

## Các tab tra cứu ở trang chủ

| Tab | API (không cần đăng nhập) |
|---|---|
| Quản lý đặt chỗ | `POST /api/bookings/lookup` với `{bookingCode, lastName}` |
| Làm thủ tục | `POST /api/bookings/checkin` với `{bookingCode, lastName}` |
| Trạng thái chuyến bay | `GET /api/flights/status?code=VN123&date=2026-12-20` hoặc `?from=HAN&to=SGN&date=...` |
| Tra cứu lịch bay | `GET /api/flights/schedule?from=HAN&to=SGN` (có thể thêm `&date=`) |

Họ phải khớp với từ đầu hoặc từ cuối trong tên của một hành khách (không phân biệt dấu và hoa thường). Làm thủ tục chỉ mở với đơn `CONFIRMED`, từ 24 giờ đến 1 giờ trước giờ bay, và tự gán số ghế. Cột `checked_in` mới của bảng `passengers` do Hibernate tự thêm (`ddl-auto=update`).
