package com.example.vemaybay.service;

import com.example.vemaybay.dto.AdminUserResponse;
import com.example.vemaybay.dto.StatsResponse;
import com.example.vemaybay.entity.Booking;
import com.example.vemaybay.entity.BookingStatus;
import com.example.vemaybay.entity.Role;
import com.example.vemaybay.entity.User;
import com.example.vemaybay.repository.BookingRepository;
import com.example.vemaybay.repository.FlightRepository;
import com.example.vemaybay.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Quản lý tài khoản và thống kê doanh thu cho trang admin. */
@Service
@RequiredArgsConstructor
public class AdminService {

    private static final int REVENUE_DAYS = 14;

    private final UserRepository userRepository;
    private final BookingRepository bookingRepository;
    private final FlightRepository flightRepository;

    // ===== Tài khoản =====

    @Transactional(readOnly = true)
    public List<AdminUserResponse> getUsers() {
        Map<Long, Long> bookingCounts = bookingRepository.findAll().stream()
                .collect(Collectors.groupingBy(b -> b.getUser().getId(), Collectors.counting()));

        return userRepository.findAll().stream()
                .sorted(Comparator.comparing(User::getId))
                .map(u -> AdminUserResponse.builder()
                        .id(u.getId())
                        .email(u.getEmail())
                        .fullName(u.getFullName())
                        .phone(u.getPhone())
                        .role(u.getRole().name())
                        .createdAt(u.getCreatedAt())
                        .bookingCount(bookingCounts.getOrDefault(u.getId(), 0L))
                        .build())
                .collect(Collectors.toList());
    }

    @Transactional
    public void changeRole(Long userId, String roleStr, User currentAdmin) {
        if (userId.equals(currentAdmin.getId())) {
            throw new IllegalStateException("Không thể tự đổi quyền của chính mình");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản"));

        Role role;
        try {
            role = Role.valueOf(roleStr == null ? "" : roleStr.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Vai trò không hợp lệ: " + roleStr);
        }
        user.setRole(role);
        userRepository.save(user);
    }

    @Transactional
    public void deleteUser(Long userId, User currentAdmin) {
        if (userId.equals(currentAdmin.getId())) {
            throw new IllegalStateException("Không thể xóa chính tài khoản đang đăng nhập");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản"));

        if (bookingRepository.countByUserId(userId) > 0) {
            throw new IllegalStateException("Tài khoản này đã có đơn đặt vé nên không thể xóa");
        }
        userRepository.delete(user);
    }

    // ===== Thống kê =====

    @Transactional(readOnly = true)
    public StatsResponse getStats() {
        List<Booking> all = bookingRepository.findAll();
        List<Booking> confirmed = all.stream()
                .filter(b -> b.getStatus() == BookingStatus.CONFIRMED)
                .collect(Collectors.toList());

        double totalRevenue = confirmed.stream().mapToDouble(Booking::getTotalPrice).sum();

        LocalDate today = LocalDate.now();
        double monthRevenue = confirmed.stream()
                .filter(b -> b.getCreatedAt() != null
                        && b.getCreatedAt().getYear() == today.getYear()
                        && b.getCreatedAt().getMonth() == today.getMonth())
                .mapToDouble(Booking::getTotalPrice)
                .sum();

        long ticketsSold = confirmed.stream().mapToLong(b -> b.getPassengers().size()).sum();

        // Doanh thu theo ngày đặt, REVENUE_DAYS ngày gần nhất (ngày không có đơn = 0)
        Map<LocalDate, Double> byDay = new LinkedHashMap<>();
        for (int i = REVENUE_DAYS - 1; i >= 0; i--) {
            byDay.put(today.minusDays(i), 0.0);
        }
        for (Booking b : confirmed) {
            if (b.getCreatedAt() == null) continue;
            LocalDate d = b.getCreatedAt().toLocalDate();
            if (byDay.containsKey(d)) {
                byDay.merge(d, b.getTotalPrice(), Double::sum);
            }
        }
        List<StatsResponse.DayRevenue> revenueByDay = new ArrayList<>();
        byDay.forEach((d, v) -> revenueByDay.add(new StatsResponse.DayRevenue(d.toString(), v)));

        // Doanh thu theo tuyến, lấy 5 tuyến cao nhất
        Map<String, List<Booking>> byRoute = confirmed.stream()
                .collect(Collectors.groupingBy(b ->
                        b.getFlight().getDepartureAirport() + " → " + b.getFlight().getArrivalAirport()));
        List<StatsResponse.RouteRevenue> topRoutes = byRoute.entrySet().stream()
                .map(e -> new StatsResponse.RouteRevenue(
                        e.getKey(),
                        e.getValue().stream().mapToDouble(Booking::getTotalPrice).sum(),
                        e.getValue().size()))
                .sorted(Comparator.comparingDouble(StatsResponse.RouteRevenue::getRevenue).reversed())
                .limit(5)
                .collect(Collectors.toList());

        return StatsResponse.builder()
                .totalRevenue(totalRevenue)
                .monthRevenue(monthRevenue)
                .totalBookings(all.size())
                .confirmedBookings(confirmed.size())
                .awaitingBookings(countStatus(all, BookingStatus.AWAITING_CONFIRMATION))
                .pendingBookings(countStatus(all, BookingStatus.PENDING))
                .cancelledBookings(countStatus(all, BookingStatus.CANCELLED))
                .ticketsSold(ticketsSold)
                .totalUsers(userRepository.count())
                .totalFlights(flightRepository.count())
                .revenueByDay(revenueByDay)
                .topRoutes(topRoutes)
                .build();
    }

    private long countStatus(List<Booking> bookings, BookingStatus status) {
        return bookings.stream().filter(b -> b.getStatus() == status).count();
    }
}
