package com.example.vemaybay.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Mỗi phút quét các đơn PENDING đã quá 15 phút giữ chỗ mà chưa thanh toán: tự hủy và trả ghế. */
@Slf4j
@Component
@RequiredArgsConstructor
public class BookingExpiryScheduler {

    private final BookingService bookingService;

    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    public void releaseExpiredBookings() {
        try {
            int released = bookingService.expirePendingBookings();
            if (released > 0) {
                log.info("Đã tự hủy {} đơn quá hạn giữ chỗ và trả ghế", released);
            }
        } catch (Exception e) {
            // Lỗi tạm thời (vd: mất kết nối DB) không được làm dừng tác vụ định kỳ
            log.warn("Quét đơn quá hạn thất bại, sẽ thử lại ở lượt sau: {}", e.getMessage());
        }
    }
}
