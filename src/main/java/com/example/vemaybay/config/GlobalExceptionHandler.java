package com.example.vemaybay.config;

import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.Map;

/**
 * Gom xử lý lỗi về một chỗ: trả JSON {"message": "..."} với đúng mã HTTP
 * thay vì để Spring trả 500 cho mọi lỗi nghiệp vụ.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    // Dữ liệu không hợp lệ / không tìm thấy (vd: "Không tìm thấy booking", "Email đã được đăng ký")
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleBadRequest(IllegalArgumentException e) {
        return build(HttpStatus.BAD_REQUEST, e.getMessage());
    }

    // Sai trạng thái nghiệp vụ (vd: hết ghế, booking không ở trạng thái chờ duyệt)
    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, String>> handleConflict(IllegalStateException e) {
        return build(HttpStatus.CONFLICT, e.getMessage());
    }

    // Không có quyền (vd: xem/hủy booking của người khác, user thường gọi API admin)
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> handleForbidden(AccessDeniedException e) {
        return build(HttpStatus.FORBIDDEN, e.getMessage());
    }

    // Sai email hoặc mật khẩu khi đăng nhập
    @ExceptionHandler(BadCredentialsException.class)
    public ResponseEntity<Map<String, String>> handleBadCredentials(BadCredentialsException e) {
        return build(HttpStatus.UNAUTHORIZED, "Sai email hoặc mật khẩu");
    }

    // Dữ liệu gửi lên không qua @Valid (vd: thiếu giá vé, mã chuyến bay quá dài)
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> handleValidation(MethodArgumentNotValidException e) {
        String message = e.getBindingResult().getFieldErrors().stream()
                .map(f -> f.getDefaultMessage())
                .findFirst()
                .orElse("Dữ liệu không hợp lệ");
        return build(HttpStatus.BAD_REQUEST, message);
    }

    // Body không phải JSON hợp lệ, hoặc sai kiểu dữ liệu (vd: ngày không đúng định dạng)
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> handleUnreadable(HttpMessageNotReadableException e) {
        return build(HttpStatus.BAD_REQUEST, "Dữ liệu gửi lên không đúng định dạng");
    }

    // Thiếu tham số trên URL (vd: /api/flights/status không có date)
    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<Map<String, String>> handleMissingParam(MissingServletRequestParameterException e) {
        return build(HttpStatus.BAD_REQUEST, "Thiếu tham số: " + e.getParameterName());
    }

    // Tham số trên URL sai kiểu (vd: date=abc)
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Map<String, String>> handleTypeMismatch(MethodArgumentTypeMismatchException e) {
        return build(HttpStatus.BAD_REQUEST, "Tham số không hợp lệ: " + e.getName());
    }

    // Hai người cùng sửa một chuyến bay cùng lúc (cột @Version) -> bảo thử lại thay vì lỗi 500
    @ExceptionHandler(OptimisticLockingFailureException.class)
    public ResponseEntity<Map<String, String>> handleOptimisticLock(OptimisticLockingFailureException e) {
        return build(HttpStatus.CONFLICT, "Dữ liệu vừa được người khác thay đổi, vui lòng tải lại và thử lại");
    }

    private ResponseEntity<Map<String, String>> build(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of("message", message == null ? "Lỗi không xác định" : message));
    }

    private static final org.slf4j.Logger log =
            org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler.class);

    // Lỗi không lường trước: ghi log đầy đủ ra console, trả JSON có tên lỗi thật
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, String>> handleUnexpected(Exception e) {
        if (e instanceof org.springframework.web.ErrorResponse er) { // 404, 405... giữ đúng mã
            return ResponseEntity.status(er.getStatusCode())
                    .body(Map.of("message", "Yêu cầu không hợp lệ"));
        }
        log.error("Lỗi không mong đợi", e);
        String detail = e.getClass().getSimpleName()
                + (e.getMessage() != null ? " - " + e.getMessage() : "");
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("message", "Lỗi máy chủ: " + detail));
    }
}

