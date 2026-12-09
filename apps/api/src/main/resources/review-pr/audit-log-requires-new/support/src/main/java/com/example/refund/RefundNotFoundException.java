package com.example.refund;

public class RefundNotFoundException extends RuntimeException {

    public RefundNotFoundException(long id) {
        super("Refund " + id + " not found");
    }
}
