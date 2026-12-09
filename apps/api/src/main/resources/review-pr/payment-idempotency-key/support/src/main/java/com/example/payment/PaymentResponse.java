package com.example.payment;

import java.math.BigDecimal;

public record PaymentResponse(Long paymentId, BigDecimal amount, String currency) {

    public static PaymentResponse from(Payment payment) {
        return new PaymentResponse(payment.getId(), payment.getAmount(), payment.getCurrency());
    }
}
