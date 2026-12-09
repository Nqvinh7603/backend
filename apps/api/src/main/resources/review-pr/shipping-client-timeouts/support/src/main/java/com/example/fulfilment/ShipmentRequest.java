package com.example.fulfilment;

public record ShipmentRequest(String orderReference, String recipientName, String phone, String address,
                              int weightGrams) {

    public static ShipmentRequest from(ShippingView order) {
        return new ShipmentRequest("ORD-" + order.id(), order.recipientName(), order.phone(), order.address(),
                order.weightGrams());
    }
}
