package com.example.vemaybay.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Cấu hình banner trang chủ: chỉ có 1 dòng (id = 1), nội dung là mảng JSON các banner. */
@Entity
@Table(name = "banner_config")
@Getter
@Setter
@NoArgsConstructor
public class BannerConfig {

    @Id
    private Long id = 1L;

    // NVARCHAR(MAX) để lưu được tiếng Việt và ảnh dạng data URL (khá dài)
    @Column(name = "content", columnDefinition = "NVARCHAR(MAX)", nullable = false)
    private String content = "[]";
}
