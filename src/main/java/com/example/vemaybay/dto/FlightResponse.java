package com.example.vemaybay.dto;

import lombok.Builder;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@Builder
public class FlightResponse {
    private Long id;
    private String flightCode;
    private String airline;
    private String departureAirport;
    private String arrivalAirport;
    private LocalDateTime departureTime;
    private LocalDateTime arrivalTime;
    private Double priceEconomy;
    private Double priceBusiness;
    private Integer totalSeatsEconomy;
    private Integer totalSeatsBusiness;
    private Integer availableSeatsEconomy;
    private Integer availableSeatsBusiness;
    private String status;
}
