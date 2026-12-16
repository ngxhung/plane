package com.example.vemaybay.repository;

import com.example.vemaybay.entity.Booking;
import com.example.vemaybay.entity.BookingStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface BookingRepository extends JpaRepository<Booking, Long> {
    Optional<Booking> findByBookingCode(String bookingCode);
    List<Booking> findByTripCode(String tripCode);

    /** Mã đơn này và đơn cùng chuyến khứ hồi, theo thứ tự id để khóa không bị deadlock. */
    @Query("SELECT b.bookingCode FROM Booking b WHERE b.bookingCode = :code OR b.tripCode = "
            + "(SELECT x.tripCode FROM Booking x WHERE x.bookingCode = :code) ORDER BY b.id")
    List<String> findTripCodes(@Param("code") String code);

    List<Booking> findByUserId(Long userId);
    List<Booking> findByStatus(BookingStatus status);
    List<Booking> findByStatusAndExpiresAtBefore(BookingStatus status, LocalDateTime time);

    /** Đọc booking và khóa dòng đến hết transaction: hai thao tác cùng lúc (hủy + duyệt...) sẽ chạy lần lượt. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM Booking b WHERE b.bookingCode = :code")
    Optional<Booking> lockByBookingCode(@Param("code") String code);

    /** Mã các booking đang giữ chỗ nhưng đã quá hạn (chỉ lấy mã, chưa nạp entity để khỏi đọc dữ liệu cũ). */
    @Query("SELECT b.bookingCode FROM Booking b WHERE b.status = :status AND b.expiresAt < :time")
    List<String> findCodesByStatusAndExpiresAtBefore(
            @Param("status") BookingStatus status, @Param("time") LocalDateTime time);

    List<Booking> findAllByOrderByCreatedAtDesc();
    List<Booking> findByStatusOrderByCreatedAtDesc(BookingStatus status);
    boolean existsByFlightId(Long flightId);
    List<Booking> findByFlightId(Long flightId);
    long countByUserId(Long userId);
}
