-- Bước 1: tạo database + user cho ứng dụng (chạy bằng tài khoản admin của SQL Server, vd: Windows Authentication)
-- Nhớ đổi mật khẩu bên dưới rồi ghi cùng mật khẩu đó vào application.properties

CREATE DATABASE flight_booking;
GO

-- Tạo login mức server (nếu chưa có)
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = 'appuser')
    CREATE LOGIN appuser WITH PASSWORD = 'ChangeMe_123!', CHECK_POLICY = OFF;
GO

USE flight_booking;
GO

CREATE USER appuser FOR LOGIN appuser;
ALTER ROLE db_owner ADD MEMBER appuser;   -- cho phép Hibernate tự tạo bảng (ddl-auto=update)
GO

-- Các bảng (users, flights, bookings, passengers) sẽ được Hibernate tạo khi chạy ứng dụng lần đầu.
