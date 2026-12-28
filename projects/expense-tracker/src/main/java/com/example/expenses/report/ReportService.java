package com.example.expenses.report;

import java.time.YearMonth;
import java.util.List;

import org.springframework.stereotype.Service;

@Service
public class ReportService {

    private final ReportRepository reports;

    public ReportService(ReportRepository reports) {
        this.reports = reports;
    }

    public MonthlyReport monthly(Long ownerId, YearMonth month) {
        List<CategoryTotal> categories =
                reports.totalPerCategory(ownerId, month.atDay(1), month.plusMonths(1).atDay(1));
        long total = categories.stream().mapToLong(CategoryTotal::total).sum();
        return new MonthlyReport(month, total, categories);
    }
}
