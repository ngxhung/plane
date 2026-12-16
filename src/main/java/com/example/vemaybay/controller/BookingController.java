package com.example.vemaybay.controller;

import com.example.vemaybay.dto.BookingLookupRequest;
import com.example.vemaybay.dto.BookingRequest;
import com.example.vemaybay.dto.BookingResponse;
import com.example.vemaybay.dto.SelectPaymentMethodRequest;
import com.example.vemaybay.entity.User;
import com.example.vemaybay.service.BookingService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/bookings")
@RequiredArgsConstructor
public class BookingController {

    private final BookingService bookingService;

    @PostMapping
    public ResponseEntity<BookingResponse> createBooking(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody BookingRequest request) {
        return ResponseEntity.ok(bookingService.createBooking(user.getId(), request));
    }

    // Hai API dưới đây không cần đăng nhập (đã mở trong SecurityConfig), xác thực bằng mã đặt chỗ + họ
    @PostMapping("/lookup")
    public ResponseEntity<BookingResponse> lookup(@Valid @RequestBody BookingLookupRequest request) {
        return ResponseEntity.ok(bookingService.lookupBooking(request.getBookingCode(), request.getLastName()));
    }

    @PostMapping("/checkin")
    public ResponseEntity<BookingResponse> checkIn(@Valid @RequestBody BookingLookupRequest request) {
        return ResponseEntity.ok(bookingService.checkIn(request.getBookingCode(), request.getLastName()));
    }

    @GetMapping("/my")
    public ResponseEntity<List<BookingResponse>> getMyBookings(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(bookingService.getMyBookings(user.getId()));
    }

    @GetMapping("/{bookingCode}")
    public ResponseEntity<BookingResponse> getBooking(
            @AuthenticationPrincipal User user,
            @PathVariable String bookingCode) {
        return ResponseEntity.ok(bookingService.getBookingByCode(bookingCode, user));
    }

    @PostMapping("/{bookingCode}/payment-method")
    public ResponseEntity<BookingResponse> selectPaymentMethod(
            @AuthenticationPrincipal User user,
            @PathVariable String bookingCode,
            @Valid @RequestBody SelectPaymentMethodRequest request) {
        return ResponseEntity.ok(bookingService.selectPaymentMethod(
                bookingCode, user.getId(), request.getPaymentMethod()));
    }

    @PostMapping("/{bookingCode}/mark-paid")
    public ResponseEntity<BookingResponse> markAsPaid(
            @AuthenticationPrincipal User user,
            @PathVariable String bookingCode) {
        return ResponseEntity.ok(bookingService.markAsPaid(bookingCode, user.getId()));
    }

    @DeleteMapping("/{bookingCode}")
    public ResponseEntity<Void> cancelBooking(
            @AuthenticationPrincipal User user,
            @PathVariable String bookingCode) {
        bookingService.cancelBooking(bookingCode, user);
        return ResponseEntity.noContent().build();
    }
}