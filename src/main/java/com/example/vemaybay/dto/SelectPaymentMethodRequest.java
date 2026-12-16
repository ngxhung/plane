package com.example.vemaybay.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

@Data
public class SelectPaymentMethodRequest {

    @NotBlank(message = "Vui lòng chọn phương thức thanh toán")
    @Pattern(regexp = "CASH|BANK_TRANSFER", message = "Phương thức thanh toán chỉ được là CASH hoặc BANK_TRANSFER")
    private String paymentMethod;
}
