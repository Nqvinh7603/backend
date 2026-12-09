package com.example.shop.report;

import java.math.BigDecimal;
import java.time.LocalDate;

public record DailyTotal(LocalDate date, long orders, BigDecimal revenue) {
}
