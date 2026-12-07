package com.example.inventory;

public class OutOfStockException extends Exception { //#checked-no-rollback

    private final long productId;

    public OutOfStockException(long productId, int requested, int available) {
        super("Product " + productId + ": requested " + requested + ", available " + available);
        this.productId = productId;
    }

    public long getProductId() {
        return productId;
    }
}
