package com.example.checkout;

import java.math.BigDecimal;

/** HTTP client for the payment provider. Throws PaymentDeclinedException when the card is declined. */
public interface PaymentClient {

    PaymentAuthorization authorize(long customerId, BigDecimal amount, String paymentToken);
}
