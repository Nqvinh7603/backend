package com.example.loyalty;

public class InsufficientPointsException extends RuntimeException {

    public InsufficientPointsException(long customerId, long points) {
        super("Customer " + customerId + " no longer has " + points + " points");
    }
}
