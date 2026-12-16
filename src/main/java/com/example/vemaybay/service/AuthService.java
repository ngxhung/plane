package com.example.vemaybay.service;

import com.example.vemaybay.dto.AuthResponse;
import com.example.vemaybay.dto.LoginRequest;
import com.example.vemaybay.dto.RegisterRequest;
import com.example.vemaybay.entity.Role;
import com.example.vemaybay.entity.User;
import com.example.vemaybay.repository.UserRepository;
import com.example.vemaybay.security.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.Locale;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtUtil jwtUtil;

    public AuthResponse register(RegisterRequest request) {
        String email = normalizeEmail(request.getEmail());
        if (userRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("Email đã được đăng ký");
        }
        String phone = normalizePhone(request.getPhone());
        if (userRepository.existsByPhone(phone)) {
            throw new IllegalArgumentException("Số điện thoại đã được đăng ký");
        }

        User user = User.builder()
                .email(email)
                .password(passwordEncoder.encode(request.getPassword())) // hash password trước khi lưu
                .fullName(request.getFullName())
                .phone(request.getPhone())
                .role(Role.USER)
                .build();

        userRepository.save(user);

        String token = jwtUtil.generateToken(user);
        return new AuthResponse(token, user.getEmail(), user.getFullName(), user.getRole().name());
    }

    public AuthResponse login(LoginRequest request) {
        String email = normalizeEmail(request.getEmail());
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(email, request.getPassword()));
        // nếu sai password, dòng trên tự throw BadCredentialsException

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Email không tồn tại"));

        String token = jwtUtil.generateToken(user);
        return new AuthResponse(token, user.getEmail(), user.getFullName(), user.getRole().name());
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
        // +84912345678 và 0912345678 là cùng một số: lưu thống nhất dạng 10 số bắt đầu bằng 0
    private String normalizePhone(String phone) {
        String p = phone == null ? "" : phone.trim();
        return p.startsWith("+84") ? "0" + p.substring(3) : p;
    }
}
