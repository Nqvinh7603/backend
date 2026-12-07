package com.example.loyalty;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

@Entity
public class LoyaltyAccount {

    @Id
    private Long id;

    private long customerId;

    private long points;

    public long getPoints() { return points; }

    public void addPoints(long delta) {
        this.points += delta;
    }
}
