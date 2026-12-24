package com.example.wallet;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "wallet")
public class Wallet {

    @Id
    private Long id;

    @Column(name = "owner_id", nullable = false)
    private Long ownerId;

    @Column(nullable = false)
    private double balance; //#money-double

    protected Wallet() { //#ok-3
    } //#ok-3

    public void debit(double amount) { //#money-double
        if (balance < amount) {
            throw new InsufficientBalanceException(id, amount);
        }
        balance -= amount;
    }

    public void credit(double amount) { //#money-double
        balance += amount;
    }

    public Long getId() {
        return id;
    }

    public Long getOwnerId() {
        return ownerId;
    }

    public double getBalance() { //#money-double
        return balance;
    }
}
