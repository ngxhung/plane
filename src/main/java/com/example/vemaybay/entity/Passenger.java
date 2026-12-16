package com.example.vemaybay.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.ToString;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "passengers")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Passenger {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "booking_id", nullable = false)
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private Booking booking;

    @Column(nullable = false)
    private String fullName;

    @Column(name = "id_number")
    private String idNumber; // CMND/CCCD hoặc passport

    @Column(name = "date_of_birth")
    private String dateOfBirth;

    @Enumerated(EnumType.STRING)
    @Column(name = "seat_class", nullable = false)
    private SeatClass seatClass;

    @Column(name = "seat_number")
    private String seatNumber; // VD: 12A, gán lúc check-in hoặc chọn trước

    // Dùng Boolean (cho phép null) để các dòng cũ trong DB không có giá trị vẫn đọc được; null = chưa làm thủ tục
    @Column(name = "checked_in")
    private Boolean checkedIn;
}