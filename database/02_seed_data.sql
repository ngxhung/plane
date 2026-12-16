-- Bước 3: dữ liệu mẫu. CHẠY SAU KHI đã khởi động ứng dụng ít nhất 1 lần (để bảng được tạo).

USE flight_booking;
GO

-- ===== Chuyến bay mẫu (ngày bay tính từ hôm nay, nên chạy lại script để có chuyến mới) =====
INSERT INTO dbo.flights
    (flight_code, airline, departure_airport, arrival_airport, departure_time, arrival_time,
     price_economy, price_business, total_seats_economy, total_seats_business,
     available_seats_economy, available_seats_business, status, version, created_at)
SELECT
    v.code, v.airline, v.dep, v.arr,
    DATEADD(MINUTE, v.dep_min,               DATEADD(DAY, v.day_offset, CAST(CAST(GETDATE() AS date) AS datetime2))),
    DATEADD(MINUTE, v.dep_min + v.duration,  DATEADD(DAY, v.day_offset, CAST(CAST(GETDATE() AS date) AS datetime2))),
    v.price_eco, v.price_biz, 150, 20, 150, 20, 'SCHEDULED', 0, SYSDATETIME()
FROM (VALUES
    --  mã      hãng                  đi     đến    +ngày  giờ đi(phút) bay(phút) giá eco   giá biz
    ('VN201', 'Vietnam Airlines',    'HAN', 'SGN', 1,     420,         125,       1800000,  3200000),
    ('VJ301', 'VietJet Air',         'HAN', 'SGN', 1,     600,         125,       1200000,  2500000),
    ('QH101', 'Bamboo Airways',      'HAN', 'SGN', 2,     540,         125,       1500000,  2800000),
    ('VN202', 'Vietnam Airlines',    'SGN', 'HAN', 1,     480,         125,       1850000,  3300000),
    ('VJ302', 'VietJet Air',         'SGN', 'HAN', 2,     720,         125,       1250000,  2600000),
    ('VN121', 'Vietnam Airlines',    'HAN', 'DAD', 1,     450,         80,        1100000,  2200000),
    ('VJ121', 'VietJet Air',         'DAD', 'SGN', 2,     660,         90,        900000,   1900000),
    ('VN701', 'Vietnam Airlines',    'SGN', 'PQC', 3,     500,         60,        1000000,  2000000)
) AS v(code, airline, dep, arr, day_offset, dep_min, duration, price_eco, price_biz)
WHERE NOT EXISTS (SELECT 1 FROM dbo.flights f WHERE f.flight_code = v.code);
GO

-- ===== Tạo tài khoản ADMIN =====
-- Ứng dụng không có chức năng tạo admin: hãy đăng ký 1 tài khoản bình thường trên giao diện web
-- (vd: admin@example.com), rồi chạy lệnh dưới để nâng quyền. Sau đó đăng xuất / đăng nhập lại.
UPDATE dbo.users SET role = 'ADMIN' WHERE email = 'admin@example.com';
GO
