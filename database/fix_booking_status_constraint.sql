-- Sửa lỗi: "The UPDATE statement conflicted with the CHECK constraint CK__bookings__status__..."
-- Nguyên nhân: constraint cũ do Hibernate tạo chưa có giá trị AWAITING_CONFIRMATION,
-- mà spring.jpa.hibernate.ddl-auto=update không tự sửa constraint.
-- Chạy trong SSMS / Azure Data Studio, an toàn khi chạy lại nhiều lần.

USE flight_booking;
GO

-- Tìm và xóa CHECK constraint hiện có trên cột bookings.status (tên constraint khác nhau ở mỗi máy)
DECLARE @name sysname;
SELECT @name = cc.name
FROM sys.check_constraints cc
JOIN sys.columns c
  ON c.object_id = cc.parent_object_id AND c.column_id = cc.parent_column_id
WHERE cc.parent_object_id = OBJECT_ID('dbo.bookings') AND c.name = 'status';

IF @name IS NOT NULL
    EXEC('ALTER TABLE dbo.bookings DROP CONSTRAINT [' + @name + ']');
GO

-- Tạo lại với đầy đủ giá trị của enum BookingStatus
ALTER TABLE dbo.bookings
ADD CONSTRAINT CK_bookings_status
CHECK (status IN ('PENDING', 'AWAITING_CONFIRMATION', 'CONFIRMED', 'CANCELLED', 'COMPLETED'));
GO
