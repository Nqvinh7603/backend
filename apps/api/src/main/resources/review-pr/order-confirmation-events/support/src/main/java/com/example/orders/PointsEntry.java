package com.example.orders;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;

/** One row per order (unique order_id); a customer's balance is the sum of their entries. */
@Entity
public class PointsEntry {

    @Id
    @GeneratedValue
    private Long id;
    private long customerId;
    private long orderId;
    private long points;

    protected PointsEntry() {
    }

    public PointsEntry(long customerId, long orderId, long points) {
        this.customerId = customerId;
        this.orderId = orderId;
        this.points = points;
    }
}
