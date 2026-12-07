package com.example.shop.order;

import java.math.BigDecimal;
import java.time.Instant;

public record OrderSummaryResponse(
        long id,
        String customerName,
        int itemCount,
        BigDecimal total,
        OrderStatus status,
        Instant createdAt) {
}
