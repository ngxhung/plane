package com.example.vemaybay.controller;

import com.example.vemaybay.dto.AdminUserResponse;
import com.example.vemaybay.dto.BookingResponse;
import com.example.vemaybay.dto.FlightRequest;
import com.example.vemaybay.dto.FlightResponse;
import com.example.vemaybay.dto.StatsResponse;
import com.example.vemaybay.entity.User;
import com.example.vemaybay.service.AdminService;
import com.example.vemaybay.service.BookingService;
import com.example.vemaybay.service.FlightService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')") // chặn toàn bộ controller này, chỉ ADMIN mới gọi được
public class AdminController {

    private final BookingService bookingService;
    private final FlightService flightService;
    private final AdminService adminService;

    // ===== Tổng quan / doanh thu =====

    @GetMapping("/stats")
    public ResponseEntity<StatsResponse> getStats() {
        return ResponseEntity.ok(adminService.getStats());
    }

    // ===== Chuyến bay =====

    @GetMapping("/flights")
    public ResponseEntity<List<FlightResponse>> getFlights() {
        return ResponseEntity.ok(flightService.getAllFlights());
    }

    @PostMapping("/flights")
    public ResponseEntity<FlightResponse> createFlight(@Valid @RequestBody FlightRequest request) {
        return ResponseEntity.ok(flightService.createFlight(request));
    }

    @PutMapping("/flights/{id}")
    public ResponseEntity<FlightResponse> updateFlight(
            @PathVariable Long id, @Valid @RequestBody FlightRequest request) {
        return ResponseEntity.ok(flightService.updateFlight(id, request));
    }

    @DeleteMapping("/flights/{id}")
    public ResponseEntity<Map<String, String>> deleteFlight(@PathVariable Long id) {
        flightService.deleteFlight(id);
        return ResponseEntity.ok(Map.of("message", "Đã xóa chuyến bay"));
    }

    // ===== Tài khoản =====

    @GetMapping("/users")
    public ResponseEntity<List<AdminUserResponse>> getUsers() {
        return ResponseEntity.ok(adminService.getUsers());
    }

    @PutMapping("/users/{id}/role")
    public ResponseEntity<Map<String, String>> changeRole(
            @PathVariable Long id,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal User currentAdmin) {
        adminService.changeRole(id, body.get("role"), currentAdmin);
        return ResponseEntity.ok(Map.of("message", "Đã cập nhật vai trò"));
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<Map<String, String>> deleteUser(
            @PathVariable Long id, @AuthenticationPrincipal User currentAdmin) {
        adminService.deleteUser(id, currentAdmin);
        return ResponseEntity.ok(Map.of("message", "Đã xóa tài khoản"));
    }

    // ===== Đơn đặt vé =====

    @GetMapping("/bookings")
    public ResponseEntity<List<BookingResponse>> getAllBookings(
            @RequestParam(required = false) String status) {
        return ResponseEntity.ok(bookingService.getAllBookings(status));
    }

    @GetMapping("/bookings/pending")
    public ResponseEntity<List<BookingResponse>> getPendingBookings() {
        return ResponseEntity.ok(bookingService.getPendingApprovalBookings());
    }

    @PostMapping("/bookings/{bookingCode}/approve")
    public ResponseEntity<BookingResponse> approveBooking(@PathVariable String bookingCode) {
        return ResponseEntity.ok(bookingService.approveBooking(bookingCode));
    }

    @PostMapping("/bookings/{bookingCode}/reject")
    public ResponseEntity<BookingResponse> rejectBooking(@PathVariable String bookingCode) {
        return ResponseEntity.ok(bookingService.rejectBooking(bookingCode));
    }
}
