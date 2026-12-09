package com.example.wallet;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "wallet")
public class Wallet {

    @Id
    private Long id;
    private long customerId;
    private BigDecimal balance = BigDecimal.ZERO;
    private boolean frozen;

    protected Wallet() {
    }

    public boolean isFrozen() {
        return frozen;
    }

    public void add(BigDecimal amount) {
        balance = balance.add(amount);
    }
}
