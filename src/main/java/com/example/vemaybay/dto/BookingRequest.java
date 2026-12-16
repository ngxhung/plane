package com.example.vemaybay.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

@Data
public class BookingRequest {

    @NotNull(message = "Thiếu chuyến bay cần đặt")
    private Long flightId;

    private Long returnFlightId; // null = một chiều

    @NotEmpty(message = "Cần ít nhất 1 hành khách")
    @Size(max = 9, message = "Mỗi lần đặt tối đa 9 hành khách")
    @Valid
    private List<PassengerRequest> passengers;

    @Data
    public static class PassengerRequest {

        @NotBlank(message = "Vui lòng nhập họ tên hành khách")
        @Size(max = 100, message = "Họ tên hành khách tối đa 100 ký tự")
        private String fullName;

        @NotBlank(message = "Vui lòng nhập số CCCD")
        @Pattern(regexp = "^[0-9]{12}$", message = "Số CCCD phải gồm đúng 12 chữ số")
        private String idNumber;

        @NotBlank(message = "Vui lòng nhập ngày sinh")
        @Size(max = 20, message = "Ngày sinh không hợp lệ")
        private String dateOfBirth;

        @NotBlank(message = "Vui lòng chọn hạng ghế")
        @Pattern(regexp = "ECONOMY|BUSINESS", message = "Hạng ghế chỉ được là ECONOMY hoặc BUSINESS")
        private String seatClass;
    }
}
