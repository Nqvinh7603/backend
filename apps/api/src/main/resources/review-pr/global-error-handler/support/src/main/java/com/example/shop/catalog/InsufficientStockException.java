package com.example.shop.catalog;

public class InsufficientStockException extends RuntimeException {

    public InsufficientStockException(long productId, int requested, int available) {
        super("Product " + productId + ": requested " + requested + ", only " + available + " left");
    }
}
