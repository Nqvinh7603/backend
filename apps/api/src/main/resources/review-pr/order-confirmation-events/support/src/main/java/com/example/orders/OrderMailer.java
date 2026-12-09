package com.example.orders;

import java.math.BigDecimal;

/** Sends mail through the SMTP relay; throws when the relay rejects or times out. */
public interface OrderMailer {

    void sendOrderConfirmation(String email, long orderId, BigDecimal total);
}
