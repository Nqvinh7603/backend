package com.example.fulfilment;

public record ShippingView(long id, OrderStatus status, String recipientName, String phone, String address,
                           int weightGrams) {
}
