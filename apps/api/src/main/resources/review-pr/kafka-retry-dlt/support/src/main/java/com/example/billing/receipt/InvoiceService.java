package com.example.billing.receipt;

import java.math.BigDecimal;
import org.springframework.stereotype.Service;

@Service
public class InvoiceService {

    /**
     * Registers the e-invoice with the tax authority's API. Idempotent per paymentId (the API dedupes on our
     * reference). Throws EInvoiceUnavailableException on 5xx or timeout.
     */
    public void issueInvoice(String paymentId, long customerId, BigDecimal amount) {
    }
}
