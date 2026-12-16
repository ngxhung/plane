package com.example.vemaybay.repository;

import com.example.vemaybay.entity.Flight;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface FlightRepository extends JpaRepository<Flight, Long> {

    List<Flight> findByDepartureAirportAndArrivalAirport(
            String departureAirport, String arrivalAirport);

    // Khách chỉ thấy chuyến còn ghế Economy và chưa bị admin hủy
    @Query("SELECT f FROM Flight f WHERE f.departureAirport = :from " +
           "AND f.arrivalAirport = :to " +
           "AND CAST(f.departureTime AS date) = :date " +
           "AND f.availableSeatsEconomy > 0 " +
           "AND f.departureTime > :now " +
           "AND f.status <> com.example.vemaybay.entity.FlightStatus.CANCELLED " +
           "ORDER BY f.departureTime")
    List<Flight> searchFlights(
            @Param("from") String from,
            @Param("to") String to,
            @Param("date") LocalDate date,
            @Param("now") LocalDateTime now);

    /**
     * Trừ ghế bằng MỘT câu UPDATE có điều kiện: chỉ thành công khi còn đủ ghế (trả về 1),
     * ngược lại không đổi gì (trả về 0). Hai người đặt cùng lúc không thể bán lố ghế,
     * và không cần bắt lỗi optimistic lock. COALESCE để chuyến cũ có số ghế Business = NULL vẫn chạy được.
     */
    @Modifying(flushAutomatically = true)
    @Query("UPDATE Flight f SET f.availableSeatsEconomy = f.availableSeatsEconomy - :eco, " +
           "f.availableSeatsBusiness = COALESCE(f.availableSeatsBusiness, 0) - :biz, " +
           "f.version = COALESCE(f.version, 0) + 1 " +
           "WHERE f.id = :id AND f.availableSeatsEconomy >= :eco " +
           "AND COALESCE(f.availableSeatsBusiness, 0) >= :biz")
    int reserveSeats(@Param("id") Long id, @Param("eco") int eco, @Param("biz") int biz);

    /** Trả ghế (hủy / từ chối / hết hạn giữ chỗ), cũng là UPDATE nguyên tử nên không bị lỗi tranh chấp. */
    @Modifying(flushAutomatically = true)
    @Query("UPDATE Flight f SET f.availableSeatsEconomy = f.availableSeatsEconomy + :eco, " +
           "f.availableSeatsBusiness = COALESCE(f.availableSeatsBusiness, 0) + :biz, " +
           "f.version = COALESCE(f.version, 0) + 1 " +
           "WHERE f.id = :id")
    int releaseSeats(@Param("id") Long id, @Param("eco") int eco, @Param("biz") int biz);

    /** Khóa dòng chuyến bay (dùng khi làm thủ tục để hai khách không được cấp trùng số ghế). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT f FROM Flight f WHERE f.id = :id")
    Optional<Flight> lockById(@Param("id") Long id);

    List<Flight> findByFlightCode(String flightCode);

    // Tra cứu trạng thái: theo số hiệu + ngày bay (hiện cả chuyến đã hủy / hoãn)
    @Query("SELECT f FROM Flight f WHERE f.flightCode = :code " +
           "AND CAST(f.departureTime AS date) = :date ORDER BY f.departureTime")
    List<Flight> findByCodeAndDate(@Param("code") String code, @Param("date") LocalDate date);

    // Tra cứu trạng thái: theo đường bay + ngày bay
    @Query("SELECT f FROM Flight f WHERE f.departureAirport = :from AND f.arrivalAirport = :to " +
           "AND CAST(f.departureTime AS date) = :date ORDER BY f.departureTime")
    List<Flight> findByRouteAndDate(
            @Param("from") String from, @Param("to") String to, @Param("date") LocalDate date);

    // Lịch bay: các chuyến sắp khởi hành trên một đường bay
    @Query("SELECT f FROM Flight f WHERE f.departureAirport = :from AND f.arrivalAirport = :to " +
           "AND f.departureTime >= :since ORDER BY f.departureTime")
    List<Flight> findUpcomingByRoute(
            @Param("from") String from, @Param("to") String to,
            @Param("since") java.time.LocalDateTime since);
}
