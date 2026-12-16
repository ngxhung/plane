package com.example.vemaybay.dto;

import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
public class BookingResponse {
    private Long id;
    private String bookingCode;
    private String flightCode;
    private String departureAirport;
    private String arrivalAirport;
    private LocalDateTime departureTime;
    private LocalDateTime arrivalTime;
    private Double totalPrice;
    private String status;
    private String paymentMethod;
    private LocalDateTime createdAt;
    private LocalDateTime expiresAt;
    private String userEmail;
    private String userName;
    private List<PassengerInfo> passengers;

    @Data
    @Builder
    public static class PassengerInfo {
        private String fullName;
        private String seatClass;
        private String seatNumber;
        private Boolean checkedIn;
    }
}
