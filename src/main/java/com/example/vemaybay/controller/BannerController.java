package com.example.vemaybay.controller;

import com.example.vemaybay.entity.BannerConfig;
import com.example.vemaybay.repository.BannerConfigRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Banner trang chủ.
 *  GET /api/banners        : công khai, trang khách dùng
 *  PUT /api/admin/banners  : chỉ ADMIN, lưu toàn bộ danh sách banner
 * Danh sách được giữ nguyên dạng JSON (mảng các {image, small, title, button, link}).
 */
@RestController
@RequiredArgsConstructor
public class BannerController {

    private static final long MAX_LENGTH = 20_000_000; // ~20 triệu ký tự

    private final BannerConfigRepository repo;

    @GetMapping("/api/banners")
    public ResponseEntity<String> get() {
        String json = repo.findById(1L).map(BannerConfig::getContent).orElse("[]");
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(json);
    }

    @PutMapping("/api/admin/banners")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> save(@RequestBody String body) {
        String json = body == null ? "" : body.trim();
        if (!json.startsWith("[") || !json.endsWith("]")) {
            throw new IllegalArgumentException("Dữ liệu banner không hợp lệ");
        }
        if (json.length() > MAX_LENGTH) {
            throw new IllegalArgumentException("Dữ liệu banner quá lớn, hãy dùng ảnh nhỏ hơn");
        }
        BannerConfig cfg = repo.findById(1L).orElseGet(BannerConfig::new);
        cfg.setContent(json);
        repo.save(cfg);
        return ResponseEntity.ok(Map.of("message", "Đã lưu banner"));
    }
}
