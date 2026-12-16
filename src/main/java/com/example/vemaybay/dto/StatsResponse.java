package com.example.vemaybay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/** Số liệu cho trang tổng quan của admin. Doanh thu chỉ tính các đơn đã CONFIRMED. */
@Data
@Builder
public class StatsResponse {
    private double totalRevenue;
    private double monthRevenue;
    private long totalBookings;
    private long confirmedBookings;
    private long awaitingBookings;
    private long pendingBookings;
    private long cancelledBookings;
    private long ticketsSold;
    private long totalUsers;
    private long totalFlights;
    private List<DayRevenue> revenueByDay;
    private List<RouteRevenue> topRoutes;

    @Data
    @AllArgsConstructor
    @NoArgsConstructor
    public static class DayRevenue {
        private String date;
        private double revenue;
    }

    @Data
    @AllArgsConstructor
    @NoArgsConstructor
    public static class RouteRevenue {
        private String route;
        private double revenue;
        private long bookings;
    }
}
