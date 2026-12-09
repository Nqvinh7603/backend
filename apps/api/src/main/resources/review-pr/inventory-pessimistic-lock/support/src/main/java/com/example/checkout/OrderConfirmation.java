package com.example.checkout;

import java.math.BigDecimal;

public record OrderConfirmation(Long orderId, BigDecimal total, String paymentAuthorizationId) {
}
