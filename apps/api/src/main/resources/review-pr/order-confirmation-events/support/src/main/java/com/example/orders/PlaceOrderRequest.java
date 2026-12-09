package com.example.orders;

import java.math.BigDecimal;
import java.util.List;

public record PlaceOrderRequest(long customerId, String customerEmail, List<Line> lines) {

    public record Line(String sku, int quantity, BigDecimal unitPrice) {
    }
}
