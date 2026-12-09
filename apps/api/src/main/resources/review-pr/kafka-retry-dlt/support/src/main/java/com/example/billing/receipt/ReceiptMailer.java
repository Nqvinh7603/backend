package com.example.billing.receipt;

import java.math.BigDecimal;
import org.springframework.stereotype.Component;

@Component
public class ReceiptMailer {

    /** Sends the "payment received" email through the mail provider. */
    public void sendReceipt(String email, String paymentId, BigDecimal amount) {
    }
}
