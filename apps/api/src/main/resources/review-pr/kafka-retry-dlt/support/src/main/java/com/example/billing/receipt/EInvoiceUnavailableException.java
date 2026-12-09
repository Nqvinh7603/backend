package com.example.billing.receipt;

public class EInvoiceUnavailableException extends RuntimeException {

    public EInvoiceUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
