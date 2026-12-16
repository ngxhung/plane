package com.example.vemaybay.service;

import com.example.vemaybay.dto.FlightRequest;
import com.example.vemaybay.dto.FlightResponse;
import com.example.vemaybay.dto.FlightSearchRequest;
import com.example.vemaybay.entity.Flight;
import com.example.vemaybay.entity.FlightStatus;
import com.example.vemaybay.repository.BookingRepository;
import com.example.vemaybay.repository.FlightRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FlightService {

    private final FlightRepository flightRepository;
    private final BookingRepository bookingRepository;

    public List<FlightResponse> searchFlights(FlightSearchRequest request) {
        List<Flight> flights = flightRepository.searchFlights(
                request.getDepartureAirport().trim().toUpperCase(),
                request.getArrivalAirport().trim().toUpperCase(),
                request.getDepartureDate(),
                java.time.LocalDateTime.now());

        return flights.stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    /** Trạng thái chuyến bay: theo số hiệu (code) hoặc theo đường bay (from + to), kèm ngày bay. */
    public List<FlightResponse> getFlightStatus(String code, String from, String to, java.time.LocalDate date) {
        List<Flight> flights;
        if (code != null && !code.isBlank()) {
            flights = flightRepository.findByCodeAndDate(code.trim().toUpperCase(), date);
        } else if (from != null && !from.isBlank() && to != null && !to.isBlank()) {
            flights = flightRepository.findByRouteAndDate(
                    from.trim().toUpperCase(), to.trim().toUpperCase(), date);
        } else {
            throw new IllegalArgumentException("Vui lòng nhập số hiệu chuyến bay hoặc chọn điểm đi và điểm đến");
        }
        return flights.stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    /** Lịch bay: các chuyến sắp khởi hành trên một đường bay (nếu có ngày thì chỉ lấy ngày đó). */
    public List<FlightResponse> getSchedule(String from, String to, java.time.LocalDate date) {
        if (from == null || from.isBlank() || to == null || to.isBlank()) {
            throw new IllegalArgumentException("Vui lòng chọn điểm đi và điểm đến");
        }
        String f = from.trim().toUpperCase(), t = to.trim().toUpperCase();
        List<Flight> flights = date != null
                ? flightRepository.findByRouteAndDate(f, t, date)
                : flightRepository.findUpcomingByRoute(f, t, java.time.LocalDateTime.now());
        return flights.stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    public List<FlightResponse> getAllFlights() {
        return flightRepository.findAll().stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    // ===== Admin: thêm / sửa / xóa chuyến bay =====

    @Transactional
    public FlightResponse createFlight(FlightRequest r) {
        String code = r.getFlightCode().trim().toUpperCase();
        if (!flightRepository.findByFlightCode(code).isEmpty()) {
            throw new IllegalArgumentException("Mã chuyến bay " + code + " đã tồn tại");
        }
        validateRoute(r);

        int economy = r.getTotalSeatsEconomy();
        int business = nz(r.getTotalSeatsBusiness());

        Flight flight = Flight.builder()
                .flightCode(code)
                .airline(r.getAirline().trim())
                .departureAirport(r.getDepartureAirport().trim().toUpperCase())
                .arrivalAirport(r.getArrivalAirport().trim().toUpperCase())
                .departureTime(r.getDepartureTime())
                .arrivalTime(r.getArrivalTime())
                .priceEconomy(r.getPriceEconomy())
                .priceBusiness(r.getPriceBusiness() != null ? r.getPriceBusiness() : 0.0)
                .totalSeatsEconomy(economy)
                .totalSeatsBusiness(business)
                .availableSeatsEconomy(economy)
                .availableSeatsBusiness(business)
                .status(parseStatus(r.getStatus()))
                .build();

        return mapToResponse(flightRepository.save(flight));
    }

    @Transactional
    public FlightResponse updateFlight(Long id, FlightRequest r) {
        Flight flight = flightRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy chuyến bay"));

        String code = r.getFlightCode().trim().toUpperCase();
        if (!code.equals(flight.getFlightCode()) && !flightRepository.findByFlightCode(code).isEmpty()) {
            throw new IllegalArgumentException("Mã chuyến bay " + code + " đã tồn tại");
        }
        validateRoute(r);

        // Số ghế đã bán = tổng cũ - còn lại cũ. Tổng mới không được thấp hơn số đã bán.
        int bookedEconomy = flight.getTotalSeatsEconomy() - flight.getAvailableSeatsEconomy();
        int bookedBusiness = nz(flight.getTotalSeatsBusiness()) - nz(flight.getAvailableSeatsBusiness());
        int newEconomy = r.getTotalSeatsEconomy();
        int newBusiness = nz(r.getTotalSeatsBusiness());

        if (newEconomy < bookedEconomy) {
            throw new IllegalStateException("Đã có " + bookedEconomy
                    + " ghế Economy được đặt, không thể giảm tổng ghế xuống " + newEconomy);
        }
        if (newBusiness < bookedBusiness) {
            throw new IllegalStateException("Đã có " + bookedBusiness
                    + " ghế Business được đặt, không thể giảm tổng ghế xuống " + newBusiness);
        }

        flight.setFlightCode(code);
        flight.setAirline(r.getAirline().trim());
        flight.setDepartureAirport(r.getDepartureAirport().trim().toUpperCase());
        flight.setArrivalAirport(r.getArrivalAirport().trim().toUpperCase());
        flight.setDepartureTime(r.getDepartureTime());
        flight.setArrivalTime(r.getArrivalTime());
        flight.setPriceEconomy(r.getPriceEconomy());
        flight.setPriceBusiness(r.getPriceBusiness() != null ? r.getPriceBusiness() : 0.0);
        flight.setTotalSeatsEconomy(newEconomy);
        flight.setTotalSeatsBusiness(newBusiness);
        flight.setAvailableSeatsEconomy(newEconomy - bookedEconomy);
        flight.setAvailableSeatsBusiness(newBusiness - bookedBusiness);
        flight.setStatus(parseStatus(r.getStatus()));

        return mapToResponse(flightRepository.save(flight));
    }

    @Transactional
    public void deleteFlight(Long id) {
        Flight flight = flightRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy chuyến bay"));

        if (bookingRepository.existsByFlightId(id)) {
            throw new IllegalStateException("Chuyến bay đã có đơn đặt vé nên không thể xóa. "
                    + "Hãy chuyển trạng thái sang CANCELLED để ngừng bán.");
        }
        flightRepository.delete(flight);
    }

    // ===== helper =====

    private void validateRoute(FlightRequest r) {
        String from = r.getDepartureAirport().trim();
        String to = r.getArrivalAirport().trim();
        if (!from.matches("[A-Za-z]{3}") || !to.matches("[A-Za-z]{3}")) {
            throw new IllegalArgumentException("Mã sân bay phải gồm đúng 3 chữ cái (VD: HAN, SGN)");
        }
        if (from.equalsIgnoreCase(to)) {
            throw new IllegalArgumentException("Sân bay đi và đến không được trùng nhau");
        }
        if (!r.getArrivalTime().isAfter(r.getDepartureTime())) {
            throw new IllegalArgumentException("Giờ đến phải sau giờ khởi hành");
        }
        // Có bán ghế Business thì phải có giá, nếu không khách đặt được vé 0đ
        if (nz(r.getTotalSeatsBusiness()) > 0
                && (r.getPriceBusiness() == null || r.getPriceBusiness() <= 0)) {
            throw new IllegalArgumentException("Chuyến có ghế Business thì giá vé Business phải lớn hơn 0");
        }
    }

    private FlightStatus parseStatus(String status) {
        if (status == null || status.isBlank()) return FlightStatus.SCHEDULED;
        try {
            return FlightStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Trạng thái chuyến bay không hợp lệ: " + status);
        }
    }

    private int nz(Integer v) {
        return v == null ? 0 : v;
    }

    private FlightResponse mapToResponse(Flight f) {
        return FlightResponse.builder()
                .id(f.getId())
                .flightCode(f.getFlightCode())
                .airline(f.getAirline())
                .departureAirport(f.getDepartureAirport())
                .arrivalAirport(f.getArrivalAirport())
                .departureTime(f.getDepartureTime())
                .arrivalTime(f.getArrivalTime())
                .priceEconomy(f.getPriceEconomy())
                .priceBusiness(f.getPriceBusiness())
                .totalSeatsEconomy(f.getTotalSeatsEconomy())
                .totalSeatsBusiness(f.getTotalSeatsBusiness())
                .availableSeatsEconomy(f.getAvailableSeatsEconomy())
                .availableSeatsBusiness(f.getAvailableSeatsBusiness())
                .status(f.getStatus().name())
                .build();
    }
}
