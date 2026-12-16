package com.example.vemaybay.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

/** Tra cứu đặt chỗ / làm thủ tục không cần đăng nhập: mã đặt chỗ + họ của một hành khách. */
@Data
public class BookingLookupRequest {

    @NotBlank(message = "Vui lòng nhập mã đặt chỗ")
    private String bookingCode;

    @NotBlank(message = "Vui lòng nhập họ")
    private String lastName;
}
