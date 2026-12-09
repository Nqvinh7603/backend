package com.example.checkout;

public class OutOfStockException extends RuntimeException {

    public OutOfStockException(String sku, int requested, int available) {
        super("SKU " + sku + ": requested " + requested + ", available " + available);
    }
}
