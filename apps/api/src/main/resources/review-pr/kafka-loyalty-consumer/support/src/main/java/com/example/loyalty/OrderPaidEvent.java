package com.example.loyalty;

import java.math.BigDecimal;
import java.util.UUID;

public record OrderPaidEvent(UUID eventId, long orderId, long customerId, BigDecimal amount) {
}
