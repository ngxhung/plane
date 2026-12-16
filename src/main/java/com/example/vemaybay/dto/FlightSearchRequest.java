package com.example.vemaybay.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

import java.time.LocalDate;

@Data
public class FlightSearchRequest {

    @NotBlank(message = "Vui lòng nhập điểm đi")
    @Pattern(regexp = "^[A-Za-z]{3}$", message = "Mã sân bay đi phải gồm đúng 3 chữ cái (VD: HAN)")
    private String departureAirport;

    @NotBlank(message = "Vui lòng nhập điểm đến")
    @Pattern(regexp = "^[A-Za-z]{3}$", message = "Mã sân bay đến phải gồm đúng 3 chữ cái (VD: SGN)")
    private String arrivalAirport;

    @NotNull(message = "Vui lòng chọn ngày bay")
    private LocalDate departureDate;
}
