package com.example.vemaybay.controller;

import com.example.vemaybay.dto.FlightRequest;
import com.example.vemaybay.dto.FlightResponse;
import com.example.vemaybay.dto.FlightSearchRequest;
import com.example.vemaybay.service.FlightService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/flights")
@RequiredArgsConstructor
public class FlightController {

    private final FlightService flightService;

    @GetMapping
    public ResponseEntity<List<FlightResponse>> getAllFlights() {
        return ResponseEntity.ok(flightService.getAllFlights());
    }

    // Tab "Trạng thái chuyến bay": ?code=VN123&date=2026-12-20  hoặc  ?from=HAN&to=SGN&date=2026-12-20
    @GetMapping("/status")
    public ResponseEntity<List<FlightResponse>> getFlightStatus(
            @RequestParam(required = false) String code,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(flightService.getFlightStatus(code, from, to, date));
    }

    // Tab "Tra cứu lịch bay": ?from=HAN&to=SGN (date không bắt buộc)
    @GetMapping("/schedule")
    public ResponseEntity<List<FlightResponse>> getSchedule(
            @RequestParam String from,
            @RequestParam String to,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(flightService.getSchedule(from, to, date));
    }

    @PostMapping("/search")
    public ResponseEntity<List<FlightResponse>> searchFlights(
            @Valid @RequestBody FlightSearchRequest request) {
        return ResponseEntity.ok(flightService.searchFlights(request));
    }

    // Giữ lại endpoint cũ cho tương thích; trang admin dùng /api/admin/flights
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<FlightResponse> createFlight(@Valid @RequestBody FlightRequest request) {
        return ResponseEntity.ok(flightService.createFlight(request));
    }
}
