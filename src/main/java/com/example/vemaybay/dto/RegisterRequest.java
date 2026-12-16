package com.example.vemaybay.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class RegisterRequest {

    @NotBlank(message = "Vui lòng nhập email")
    @Email(message = "Email không hợp lệ")
    @Size(max = 100, message = "Email tối đa 100 ký tự")
    private String email;

    // BCrypt chỉ dùng tối đa 72 byte đầu của mật khẩu
    @NotBlank(message = "Vui lòng nhập mật khẩu")
    @Size(min = 6, max = 72, message = "Mật khẩu phải từ 6 đến 72 ký tự")
    private String password;

    @NotBlank(message = "Vui lòng nhập họ tên")
    @Size(max = 100, message = "Họ tên tối đa 100 ký tự")
    private String fullName;

    // Không bắt buộc; nếu nhập thì phải là số điện thoại hợp lệ
    @NotBlank(message = "Vui lòng nhập số điện thoại")
    @Pattern(regexp = "^(0[0-9]{9}|\\+84[0-9]{9})$",
            message = "Số điện thoại phải gồm 10 số (bắt đầu bằng 0) hoặc +84 kèm 9 số")
    private String phone;

    
}
