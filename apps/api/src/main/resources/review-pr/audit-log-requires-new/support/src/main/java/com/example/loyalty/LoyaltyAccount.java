package com.example.loyalty;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "loyalty_account")
public class LoyaltyAccount {

    @Id
    private Long id;
    private long customerId;
    private long points;

    protected LoyaltyAccount() {
    }

    public long getPoints() {
        return points;
    }

    public void addPoints(long amount) {
        points += amount;
    }

    public void removePoints(long amount) {
        points -= amount;
    }
}
