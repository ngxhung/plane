-- Dữ liệu mẫu LỚN: ~2000 chuyến bay cho 14 ngày tới (hôm nay + 13 ngày).
-- CHẠY SAU KHI đã khởi động ứng dụng ít nhất 1 lần (để bảng flights được tạo).
-- Chạy lại nhiều lần được: chuyến nào đã có (trùng mã) sẽ bị bỏ qua, chạy lại sau vài ngày sẽ có thêm chuyến cho ngày mới.
--
-- Nội dung: 24 tuyến, bay cả hai chiều, mỗi chiều 3 chuyến/ngày (sáng - trưa - chiều) của 3 hãng.
-- Mã chuyến gồm 7 ký tự: HÃNG(2) + SỐ TUYẾN(2) + CHIỀU/KHUNG GIỜ(1) + NGÀY(2), ví dụ VN010500.
-- Một số chuyến được đặt DELAYED / CANCELLED để thử tab "Trạng thái chuyến bay" và trang admin.
--
-- Muốn xóa lại các chuyến sinh bởi script này (chỉ xóa chuyến CHƯA có ai đặt):
--   DELETE FROM dbo.flights
--   WHERE flight_code LIKE '[A-Z][A-Z][0-9][0-9][0-9][0-9][0-9]'
--     AND id NOT IN (SELECT flight_id FROM dbo.bookings);

USE flight_booking;
GO

SET NOCOUNT ON;

WITH days AS (
    SELECT TOP (14) CAST(ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) - 1 AS int) AS d
    FROM sys.all_objects
),
routes AS (
    SELECT route_no, a, b, duration, base
    FROM (VALUES
        --  số  đầu    cuối   bay(phút)  giá Economy gốc
        ( 1, 'HAN', 'SGN', 125, 1800000),
        ( 2, 'HAN', 'DAD',  80, 1100000),
        ( 3, 'HAN', 'PQC', 125, 1900000),
        ( 4, 'HAN', 'CXR', 115, 1600000),
        ( 5, 'HAN', 'DLI', 110, 1500000),
        ( 6, 'HAN', 'HUI',  75, 1000000),
        ( 7, 'HAN', 'UIH', 105, 1400000),
        ( 8, 'HAN', 'BMV', 100, 1500000),
        ( 9, 'HAN', 'VCA', 120, 1800000),
        (10, 'HPH', 'SGN', 125, 1800000),
        (11, 'HPH', 'DAD',  80, 1000000),
        (12, 'VDO', 'SGN', 125, 1700000),
        (13, 'VII', 'SGN', 110, 1500000),
        (14, 'THD', 'SGN', 115, 1600000),
        (15, 'SGN', 'DAD',  85, 1200000),
        (16, 'SGN', 'PQC',  60, 1000000),
        (17, 'SGN', 'CXR',  60,  900000),
        (18, 'SGN', 'DLI',  50,  800000),
        (19, 'SGN', 'HUI',  80, 1200000),
        (20, 'SGN', 'UIH',  65,  900000),
        (21, 'SGN', 'BMV',  55,  800000),
        (22, 'DAD', 'CXR',  70, 1000000),
        (23, 'DAD', 'PQC', 105, 1300000),
        (24, 'DAD', 'DLI',  80, 1000000)
    ) AS r(route_no, a, b, duration, base)
),
legs AS (   -- mỗi tuyến bay cả hai chiều: dir = 0 là đi, dir = 1 là về
    SELECT route_no, a AS dep, b AS arr, duration, base, 0 AS dir FROM routes
    UNION ALL
    SELECT route_no, b AS dep, a AS arr, duration, base, 1 AS dir FROM routes
),
slots AS (
    SELECT slot, airline, prefix, dep_min, factor, seats_eco, seats_biz
    FROM (VALUES
        --  khung  hãng                 mã   giờ đi(phút)  hệ số giá  ghế eco  ghế biz
        (1, 'Vietnam Airlines', 'VN',  390, 1.00, 180, 24),   -- ~06:30
        (2, 'VietJet Air',      'VJ',  600, 0.70, 180, 12),   -- ~10:00
        (3, 'Bamboo Airways',   'QH', 1050, 0.85, 150, 16)    -- ~17:30
    ) AS s(slot, airline, prefix, dep_min, factor, seats_eco, seats_biz)
),
gen AS (
    SELECT
        CONCAT(s.prefix, RIGHT(CONCAT('0', l.route_no), 2), s.slot + l.dir * 3, RIGHT(CONCAT('0', dd.d), 2)) AS code,
        s.airline,
        l.dep,
        l.arr,
        -- lệch theo tuyến (0/15/30/45 phút) để các tuyến không cất cánh cùng một giờ
        DATEADD(MINUTE, s.dep_min + (l.route_no % 4) * 15,
                DATEADD(DAY, dd.d, CAST(CAST(GETDATE() AS date) AS datetime2))) AS dep_time,
        l.duration,
        -- ngày càng gần giá càng cao: <=2 ngày +25%, <=6 ngày +10%; làm tròn đến nghìn đồng
        CAST(ROUND(l.base * s.factor
                   * (CASE WHEN dd.d <= 2 THEN 1.25 WHEN dd.d <= 6 THEN 1.10 ELSE 1.00 END)
                   / 1000.0, 0) * 1000 AS float) AS price_eco,
        s.seats_eco,
        s.seats_biz,
        CASE
            WHEN (l.route_no * 7 + s.slot * 3 + dd.d * 5 + l.dir) % 53 = 0 THEN 'CANCELLED'
            WHEN (l.route_no * 7 + s.slot * 3 + dd.d * 5 + l.dir) % 29 = 1 THEN 'DELAYED'
            ELSE 'SCHEDULED'
        END AS status
    FROM legs l
    CROSS JOIN slots s
    CROSS JOIN days dd
)
INSERT INTO dbo.flights
    (flight_code, airline, departure_airport, arrival_airport, departure_time, arrival_time,
     price_economy, price_business, total_seats_economy, total_seats_business,
     available_seats_economy, available_seats_business, status, version, created_at)
SELECT
    g.code, g.airline, g.dep, g.arr, g.dep_time, DATEADD(MINUTE, g.duration, g.dep_time),
    g.price_eco,
    CAST(ROUND(g.price_eco * 1.9 / 1000.0, 0) * 1000 AS float),   -- Business ~1,9 lần Economy
    g.seats_eco, g.seats_biz, g.seats_eco, g.seats_biz,
    g.status, 0, SYSDATETIME()
FROM gen g
WHERE NOT EXISTS (SELECT 1 FROM dbo.flights f WHERE f.flight_code = g.code);

PRINT CONCAT('Đã thêm ', @@ROWCOUNT, ' chuyến bay mới.');
GO

SELECT COUNT(*) AS tong_so_chuyen_bay FROM dbo.flights;
GO
