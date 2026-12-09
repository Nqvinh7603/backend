package com.example.loyalty;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "points_grant")
public class PointsGrant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private long customerId;
    private long orderId;
    private long points;

    protected PointsGrant() {
    }

    public PointsGrant(long customerId, long orderId, long points) {
        this.customerId = customerId;
        this.orderId = orderId;
        this.points = points;
    }

    public long getCustomerId() {
        return customerId;
    }

    public long getPoints() {
        return points;
    }
}
