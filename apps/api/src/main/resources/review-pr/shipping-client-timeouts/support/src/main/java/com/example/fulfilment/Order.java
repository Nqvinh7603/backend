package com.example.fulfilment;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "orders")
public class Order {

    @Id
    private Long id;

    @Enumerated(EnumType.STRING)
    private OrderStatus status;

    private String recipientName;
    private String phone;
    private String address;
    private int weightGrams;
    private String trackingNumber;

    public void markPacked() {
        if (status != OrderStatus.PAID) {
            throw new IllegalStateException("Order " + id + " is " + status);
        }
        status = OrderStatus.PACKED;
    }
}
