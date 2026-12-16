package com.example.vemaybay.service;

import com.example.vemaybay.dto.BookingRequest;
import com.example.vemaybay.dto.BookingResponse;
import com.example.vemaybay.entity.*;
import com.example.vemaybay.repository.BookingRepository;
import com.example.vemaybay.repository.FlightRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class BookingService {

    private final BookingRepository bookingRepository;
    private final FlightRepository flightRepository;

    @Transactional
    public BookingResponse createBooking(Long userId, BookingRequest request) {
        Flight flight = flightRepository.findById(request.getFlightId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy chuyến bay"));

        if (flight.getStatus() != FlightStatus.SCHEDULED && flight.getStatus() != FlightStatus.DELAYED) {
            throw new IllegalStateException("Chuyến bay này hiện không còn mở bán vé");
        }
        if (!flight.getDepartureTime().isAfter(LocalDateTime.now())) {
            throw new IllegalStateException("Chuyến bay đã khởi hành, không thể đặt vé");
        }

        int economyCount = 0;
        int businessCount = 0;

        List<Passenger> passengers = new ArrayList<>();
        for (BookingRequest.PassengerRequest p : request.getPassengers()) {
            SeatClass seatClass = SeatClass.valueOf(p.getSeatClass().trim().toUpperCase());
            if (seatClass == SeatClass.ECONOMY) economyCount++;
            else businessCount++;

            passengers.add(Passenger.builder()
                    .fullName(p.getFullName().trim())
                    .idNumber(p.getIdNumber())
                    .dateOfBirth(p.getDateOfBirth())
                    .seatClass(seatClass)
                    .build());
        }

        if (businessCount > 0 && (flight.getPriceBusiness() == null || flight.getPriceBusiness() <= 0)) {
            throw new IllegalStateException("Chuyến bay này không bán vé hạng Business");
        }

        // Trừ ghế bằng một câu UPDATE có điều kiện (xem FlightRepository.reserveSeats):
        // 0 dòng được cập nhật nghĩa là không đủ ghế hoặc vừa có người khác lấy mất.
        int updated = flightRepository.reserveSeats(flight.getId(), economyCount, businessCount);
        if (updated == 0) {
            throw new IllegalStateException(
                    "Không đủ ghế trống cho yêu cầu này (có thể vừa có người khác đặt). Vui lòng tìm lại chuyến bay.");
        }

        double totalPrice = economyCount * flight.getPriceEconomy()
                + businessCount * (flight.getPriceBusiness() != null ? flight.getPriceBusiness() : 0);

        Booking booking = Booking.builder()
                .bookingCode(generateBookingCode())
                .user(User.builder().id(userId).build())
                .flight(flight)
                .totalPrice(totalPrice)
                .status(BookingStatus.PENDING)
                .build();

        passengers.forEach(p -> p.setBooking(booking));
        booking.setPassengers(passengers);

        Booking saved = bookingRepository.save(booking);
        return mapToResponse(saved);
    }

    @Transactional(readOnly = true)
    public BookingResponse getBookingByCode(String bookingCode, User currentUser) {
        Booking booking = bookingRepository.findByBookingCode(bookingCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy booking"));
        checkOwnerOrAdmin(booking, currentUser);
        return mapToResponse(booking);
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getMyBookings(Long userId) {
        return bookingRepository.findByUserId(userId).stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    /**
     * Hủy đặt chỗ. Chủ vé chỉ hủy được khi chưa được xác nhận (PENDING / AWAITING_CONFIRMATION);
     * vé đã xác nhận phải liên hệ admin. Vé đã hoàn tất thì không hủy được.
     */
    @Transactional
    public void cancelBooking(String bookingCode, User currentUser) {
        Booking booking = lockBooking(bookingCode);
        checkOwnerOrAdmin(booking, currentUser);

        if (booking.getStatus() == BookingStatus.CANCELLED) {
            return; // hủy lại lần nữa thì bỏ qua, không trả ghế hai lần
        }
        if (booking.getStatus() == BookingStatus.COMPLETED) {
            throw new IllegalStateException("Vé đã hoàn tất nên không thể hủy");
        }
        if (booking.getStatus() == BookingStatus.CONFIRMED && currentUser.getRole() != Role.ADMIN) {
            throw new IllegalStateException("Vé đã được xác nhận, vui lòng liên hệ quản trị viên để hủy");
        }

        releaseSeats(booking);
        booking.setStatus(BookingStatus.CANCELLED);
        bookingRepository.save(booking);
    }

    @Transactional
    public BookingResponse selectPaymentMethod(String bookingCode, Long userId, String paymentMethodStr) {
        Booking booking = lockBooking(bookingCode);
        checkOwner(booking, userId);
        requireActivePending(booking);

        PaymentMethod method;
        try {
            method = PaymentMethod.valueOf(paymentMethodStr);
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new IllegalArgumentException("Phương thức thanh toán không hợp lệ");
        }
        booking.setPaymentMethod(method);

        if (method == PaymentMethod.CASH) {
            booking.setStatus(BookingStatus.AWAITING_CONFIRMATION);
        }

        Booking saved = bookingRepository.save(booking);
        return mapToResponse(saved);
    }

    @Transactional
    public BookingResponse markAsPaid(String bookingCode, Long userId) {
        Booking booking = lockBooking(bookingCode);
        checkOwner(booking, userId);

        if (booking.getPaymentMethod() != PaymentMethod.BANK_TRANSFER) {
            throw new IllegalStateException("Chỉ áp dụng cho thanh toán chuyển khoản");
        }
        requireActivePending(booking);

        booking.setStatus(BookingStatus.AWAITING_CONFIRMATION);
        Booking saved = bookingRepository.save(booking);
        return mapToResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getPendingApprovalBookings() {
        return bookingRepository.findByStatus(BookingStatus.AWAITING_CONFIRMATION).stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    // Admin: toàn bộ đơn, có thể lọc theo trạng thái (null / rỗng = tất cả)
    @Transactional(readOnly = true)
    public List<BookingResponse> getAllBookings(String status) {
        List<Booking> bookings = (status == null || status.isBlank())
                ? bookingRepository.findAllByOrderByCreatedAtDesc()
                : bookingRepository.findByStatusOrderByCreatedAtDesc(
                        BookingStatus.valueOf(status.trim().toUpperCase()));
        return bookings.stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    @Transactional
    public BookingResponse approveBooking(String bookingCode) {
        Booking booking = lockBooking(bookingCode);

        if (booking.getStatus() != BookingStatus.AWAITING_CONFIRMATION) {
            throw new IllegalStateException("Booking không ở trạng thái chờ duyệt");
        }

        booking.setStatus(BookingStatus.CONFIRMED);
        Booking saved = bookingRepository.save(booking);
        return mapToResponse(saved);
    }

    @Transactional
    public BookingResponse rejectBooking(String bookingCode) {
        Booking booking = lockBooking(bookingCode);

        if (booking.getStatus() != BookingStatus.AWAITING_CONFIRMATION) {
            throw new IllegalStateException("Booking không ở trạng thái chờ duyệt");
        }

        releaseSeats(booking);
        booking.setStatus(BookingStatus.CANCELLED);
        Booking saved = bookingRepository.save(booking);
        return mapToResponse(saved);
    }

    /**
     * Tự hủy các đơn PENDING quá hạn giữ chỗ và trả ghế. Được gọi định kỳ bởi BookingExpiryScheduler.
     * Mỗi đơn được khóa và kiểm tra lại trạng thái, nên nếu khách vừa thanh toán xong thì đơn đó được bỏ qua.
     */
    @Transactional
    public int expirePendingBookings() {
        LocalDateTime now = LocalDateTime.now();
        int released = 0;
        for (String code : bookingRepository.findCodesByStatusAndExpiresAtBefore(BookingStatus.PENDING, now)) {
            Booking booking = bookingRepository.lockByBookingCode(code).orElse(null);
            if (booking == null || booking.getStatus() != BookingStatus.PENDING
                    || booking.getExpiresAt() == null || !booking.getExpiresAt().isBefore(now)) {
                continue;
            }
            releaseSeats(booking);
            booking.setStatus(BookingStatus.CANCELLED);
            bookingRepository.save(booking);
            released++;
        }
        return released;
    }

    // Chỉ chủ booking hoặc ADMIN mới được xem / hủy booking
    // ===== Tra cứu / làm thủ tục không cần đăng nhập (mã đặt chỗ + họ hành khách) =====

    @Transactional(readOnly = true)
    public BookingResponse lookupBooking(String bookingCode, String lastName) {
        return toPublicResponse(findByCodeAndLastName(bookingCode, lastName, false));
    }

    /** Làm thủ tục trực tuyến: từ 24 giờ đến 1 giờ trước giờ khởi hành, chỉ với đơn đã xác nhận. */
    @Transactional
    public BookingResponse checkIn(String bookingCode, String lastName) {
        Booking booking = findByCodeAndLastName(bookingCode, lastName, true);
        Flight flight = booking.getFlight();

        if (booking.getStatus() != BookingStatus.CONFIRMED) {
            throw new IllegalStateException(booking.getStatus() == BookingStatus.CANCELLED
                    ? "Đặt chỗ này đã bị hủy nên không thể làm thủ tục"
                    : "Đặt chỗ chưa được xác nhận thanh toán nên chưa thể làm thủ tục");
        }
        if (flight.getStatus() != FlightStatus.SCHEDULED && flight.getStatus() != FlightStatus.DELAYED) {
            throw new IllegalStateException("Chuyến bay hiện không mở làm thủ tục");
        }

        boolean allDone = booking.getPassengers().stream().allMatch(p -> Boolean.TRUE.equals(p.getCheckedIn()));
        if (allDone) {
            return toPublicResponse(booking);
        }

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime opens = flight.getDepartureTime().minusHours(24);
        LocalDateTime closes = flight.getDepartureTime().minusHours(1);
        if (now.isBefore(opens)) {
            throw new IllegalStateException("Chưa đến giờ làm thủ tục. Quý khách có thể làm thủ tục từ "
                    + opens.format(java.time.format.DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy")));
        }
        if (now.isAfter(closes)) {
            throw new IllegalStateException("Đã quá thời gian làm thủ tục trực tuyến (đóng trước giờ bay 1 tiếng). "
                    + "Vui lòng làm thủ tục tại quầy sân bay");
        }

        // Khóa dòng chuyến bay để hai khách làm thủ tục cùng lúc không bị cấp trùng số ghế
        flightRepository.lockById(flight.getId());

        // Ghế đã có người ngồi trên chuyến này (không tính đơn đã hủy)
        java.util.Set<String> taken = bookingRepository.findByFlightId(flight.getId()).stream()
                .filter(b -> b.getStatus() != BookingStatus.CANCELLED)
                .flatMap(b -> b.getPassengers().stream())
                .map(Passenger::getSeatNumber)
                .filter(s -> s != null && !s.isBlank())
                .collect(Collectors.toSet());

        for (Passenger p : booking.getPassengers()) {
            if (p.getSeatNumber() == null || p.getSeatNumber().isBlank()) {
                String seat = nextFreeSeat(p.getSeatClass(), taken);
                p.setSeatNumber(seat);
                taken.add(seat);
            }
            p.setCheckedIn(true);
        }
        return toPublicResponse(bookingRepository.save(booking));
    }

    // Business: hàng 1, 2, 3... ghế A-D. Economy: từ hàng 10, ghế A-F.
    private String nextFreeSeat(SeatClass seatClass, java.util.Set<String> taken) {
        String letters = seatClass == SeatClass.BUSINESS ? "ABCD" : "ABCDEF";
        int row = seatClass == SeatClass.BUSINESS ? 1 : 10;
        while (true) {
            for (char c : letters.toCharArray()) {
                String seat = row + String.valueOf(c);
                if (!taken.contains(seat)) return seat;
            }
            row++;
        }
    }

    private Booking findByCodeAndLastName(String bookingCode, String lastName, boolean forUpdate) {
        String notFound = "Không tìm thấy đặt chỗ phù hợp với mã đặt chỗ và họ đã nhập";
        String code = bookingCode == null ? "" : bookingCode.trim().toUpperCase();
        Booking booking = (forUpdate ? bookingRepository.lockByBookingCode(code) : bookingRepository.findByBookingCode(code))
                .orElseThrow(() -> new IllegalArgumentException(notFound));
        String wanted = normalizeName(lastName);
        boolean match = !wanted.isEmpty() && booking.getPassengers().stream().anyMatch(p -> {
            String[] parts = normalizeName(p.getFullName()).split(" ");
            return parts.length > 0 && (parts[0].equals(wanted) || parts[parts.length - 1].equals(wanted));
        });
        if (!match) throw new IllegalArgumentException(notFound); // cùng thông báo để không lộ mã nào tồn tại
        return booking;
    }

    // Bỏ dấu, hạ chữ thường: "Nguyễn" và "nguyen" coi như nhau
    private String normalizeName(String s) {
        if (s == null) return "";
        String n = java.text.Normalizer.normalize(s.trim().toLowerCase(), java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "").replace('đ', 'd');
        return n.replaceAll("\\s+", " ");
    }

    // Tra cứu công khai không trả email / tên tài khoản của người đặt
    private BookingResponse toPublicResponse(Booking b) {
        BookingResponse r = mapToResponse(b);
        r.setUserEmail(null);
        r.setUserName(null);
        return r;
    }

    private Booking lockBooking(String bookingCode) {
        return bookingRepository.lockByBookingCode(bookingCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy booking"));
    }

    private void checkOwner(Booking booking, Long userId) {
        if (!booking.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("Booking này không thuộc về bạn");
        }
    }

    /** Booking phải đang PENDING và còn trong thời gian giữ chỗ. */
    private void requireActivePending(Booking booking) {
        if (booking.getStatus() != BookingStatus.PENDING) {
            throw new IllegalStateException("Booking không ở trạng thái chờ thanh toán");
        }
        if (booking.getExpiresAt() != null && booking.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new IllegalStateException("Booking đã hết thời gian giữ chỗ, vui lòng đặt lại");
        }
    }

    /** Trả ghế của booking về chuyến bay (UPDATE nguyên tử, không bị tranh chấp với người đang đặt). */
    private void releaseSeats(Booking booking) {
        int economy = (int) booking.getPassengers().stream()
                .filter(p -> p.getSeatClass() == SeatClass.ECONOMY).count();
        int business = (int) booking.getPassengers().stream()
                .filter(p -> p.getSeatClass() == SeatClass.BUSINESS).count();
        flightRepository.releaseSeats(booking.getFlight().getId(), economy, business);
    }

    private void checkOwnerOrAdmin(Booking booking, User currentUser) {
        boolean isOwner = booking.getUser().getId().equals(currentUser.getId());
        boolean isAdmin = currentUser.getRole() == Role.ADMIN;
        if (!isOwner && !isAdmin) {
            throw new AccessDeniedException("Booking này không thuộc về bạn");
        }
    }

    private String generateBookingCode() {
        return "BK" + UUID.randomUUID().toString().substring(0, 10).toUpperCase().replace("-", "");
    }

    private BookingResponse mapToResponse(Booking b) {
        return BookingResponse.builder()
                .id(b.getId())
                .bookingCode(b.getBookingCode())
                .flightCode(b.getFlight().getFlightCode())
                .departureAirport(b.getFlight().getDepartureAirport())
                .arrivalAirport(b.getFlight().getArrivalAirport())
                .departureTime(b.getFlight().getDepartureTime())
                .arrivalTime(b.getFlight().getArrivalTime())
                .totalPrice(b.getTotalPrice())
                .status(b.getStatus().name())
                .paymentMethod(b.getPaymentMethod() != null ? b.getPaymentMethod().name() : null)
                .createdAt(b.getCreatedAt())
                .expiresAt(b.getExpiresAt())
                .userEmail(b.getUser().getEmail())
                .userName(b.getUser().getFullName())
                .passengers(b.getPassengers().stream()
                        .map(p -> BookingResponse.PassengerInfo.builder()
                                .fullName(p.getFullName())
                                .seatClass(p.getSeatClass().name())
                                .seatNumber(p.getSeatNumber())
                                .checkedIn(Boolean.TRUE.equals(p.getCheckedIn()))
                                .build())
                        .collect(Collectors.toList()))
                .build();
    }
}