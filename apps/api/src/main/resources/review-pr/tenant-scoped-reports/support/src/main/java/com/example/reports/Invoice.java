package com.example.reports;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
public class Invoice {

    @Id
    private Long id;
    private long tenantId;
    private long customerId;
    private String number;
    private BigDecimal amount;
    private Instant issuedAt;

    protected Invoice() {
    }

    public Long getId() {
        return id;
    }

    public long getCustomerId() {
        return customerId;
    }

    public String getNumber() {
        return number;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public Instant getIssuedAt() {
        return issuedAt;
    }
}
