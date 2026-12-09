package com.example.billing.receipt;

import java.math.BigDecimal;

public record PaymentSucceeded(String paymentId, long customerId, String customerEmail, BigDecimal amount) {
}
