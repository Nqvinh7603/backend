package com.example.orders;

import java.math.BigDecimal;
import java.time.Instant;

public record OrderSummary(long id, String code, String customerEmail, OrderStatus status, BigDecimal total,
                           Instant createdAt) {
}
