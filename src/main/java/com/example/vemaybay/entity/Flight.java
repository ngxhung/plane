package com.example.vemaybay.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(name = "flights")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Flight {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "flight_code", nullable = false, unique = true, length = 10)
    private String flightCode;

    @Column(name = "airline", nullable = false)
    private String airline;

    @Column(name = "departure_airport", nullable = false)
    private String departureAirport;

    @Column(name = "arrival_airport", nullable = false)
    private String arrivalAirport;

    @Column(name = "departure_time", nullable = false)
    private LocalDateTime departureTime;

    @Column(name = "arrival_time", nullable = false)
    private LocalDateTime arrivalTime;

    @Column(name = "price_economy", nullable = false)
    private Double priceEconomy;

    @Column(name = "price_business")
    private Double priceBusiness;

    @Column(name = "total_seats_economy", nullable = false)
    private Integer totalSeatsEconomy;

    @Column(name = "total_seats_business")
    private Integer totalSeatsBusiness;

    @Column(name = "available_seats_economy", nullable = false)
    private Integer availableSeatsEconomy;

    @Column(name = "available_seats_business")
    private Integer availableSeatsBusiness;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private FlightStatus status;

    @Version
    private Long version;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
        if (this.status == null) {
            this.status = FlightStatus.SCHEDULED;
        }
    }
}