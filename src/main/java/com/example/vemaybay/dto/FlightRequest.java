package com.example.vemaybay.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDateTime;

/** Dữ liệu admin gửi lên khi thêm / sửa chuyến bay. */
@Data
public class FlightRequest {

    @NotBlank(message = "Vui lòng nhập mã chuyến bay")
    @Size(max = 10, message = "Mã chuyến bay tối đa 10 ký tự")
    private String flightCode;

    @NotBlank(message = "Vui lòng nhập hãng bay")
    private String airline;

    @NotBlank(message = "Vui lòng nhập sân bay đi")
    private String departureAirport;

    @NotBlank(message = "Vui lòng nhập sân bay đến")
    private String arrivalAirport;

    @NotNull(message = "Vui lòng chọn giờ khởi hành")
    private LocalDateTime departureTime;

    @NotNull(message = "Vui lòng chọn giờ đến")
    private LocalDateTime arrivalTime;

    @NotNull(message = "Vui lòng nhập giá vé Economy")
    @Positive(message = "Giá vé Economy phải lớn hơn 0")
    private Double priceEconomy;

    @Min(value = 0, message = "Giá vé Business không được âm")
    private Double priceBusiness;

    @NotNull(message = "Vui lòng nhập tổng số ghế Economy")
    @Min(value = 0, message = "Số ghế Economy không được âm")
    private Integer totalSeatsEconomy;

    @Min(value = 0, message = "Số ghế Business không được âm")
    private Integer totalSeatsBusiness;

    /** SCHEDULED, DELAYED, CANCELLED, DEPARTED, ARRIVED. Bỏ trống = SCHEDULED. */
    private String status;
}
