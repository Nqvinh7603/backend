package com.example.shop.report;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SalesRow(long id, LocalDate orderDate, String customerName, String status, BigDecimal total) {
}
