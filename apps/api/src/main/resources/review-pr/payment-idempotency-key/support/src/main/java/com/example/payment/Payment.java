package com.example.payment;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "payment")
public class Payment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private long userId;
    private BigDecimal amount;
    private String currency;
    private String chargeId;

    protected Payment() {
    }

    public Payment(long userId, BigDecimal amount, String currency, String chargeId) {
        this.userId = userId;
        this.amount = amount;
        this.currency = currency;
        this.chargeId = chargeId;
    }

    public Long getId() {
        return id;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public String getCurrency() {
        return currency;
    }
}
