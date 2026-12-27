package com.example.expenses.report;

import java.time.YearMonth;
import java.util.List;

public record MonthlyReport(YearMonth month, long total, List<CategoryTotal> categories) {
}
