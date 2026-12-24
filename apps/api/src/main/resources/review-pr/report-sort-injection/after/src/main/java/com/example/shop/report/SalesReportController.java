package com.example.shop.report;

import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reports")
public class SalesReportController {

    private final SalesReportRepository reportRepository;

    public SalesReportController(SalesReportRepository reportRepository) {
        this.reportRepository = reportRepository;
    }

    @GetMapping("/daily")
    public List<DailyTotal> daily(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                  @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return reportRepository.findDailyTotals(from, to); //#ok-2
    }

    @GetMapping("/sales")
    public List<SalesRow> sales(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from, //#no-row-limit
                                @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                @RequestParam(required = false) String status, //#+status-injection
                                @RequestParam(defaultValue = "o.order_date") String sort, //#+sort-injection
                                @RequestParam(defaultValue = "desc") String direction) { //#+sort-injection
        return reportRepository.findSales(from, to, status, sort, direction); //#+sort-injection,+status-injection
    }
}
