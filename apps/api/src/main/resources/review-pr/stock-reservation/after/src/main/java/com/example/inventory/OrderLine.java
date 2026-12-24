package com.example.inventory;

public record OrderLine(long productId, int quantity) { //#ok-1

    public OrderLine { //#ok-2
        if (quantity <= 0) { //#ok-2
            throw new IllegalArgumentException("quantity must be positive"); //#ok-2
        } //#ok-2
    } //#ok-2
}
