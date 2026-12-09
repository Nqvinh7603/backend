package com.example.export;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import java.math.BigDecimal;
import java.util.Date;

/** Legacy mapping: issued_at is still a java.util.Date. */
@Entity
public class Invoice {

    @Id
    private Long id;
    private String number;
    private String currency;
    private BigDecimal amount;
    @Temporal(TemporalType.TIMESTAMP)
    private Date issuedAt;

    protected Invoice() {
    }

    public String getNumber() {
        return number;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public Date getIssuedAt() {
        return issuedAt;
    }
}
