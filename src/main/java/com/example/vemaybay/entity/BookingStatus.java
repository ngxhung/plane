package com.example.vemaybay.entity;

public enum BookingStatus {
    PENDING,              // vừa tạo, đang chọn phương thức thanh toán
    AWAITING_CONFIRMATION, // đã chọn/đã chuyển khoản, chờ admin duyệt
    CONFIRMED,
    CANCELLED,
    COMPLETED
}