package com.example.checkout;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.math.BigDecimal;

@Entity
public class Stock {

    @Id
    private Long id;
    private String sku;
    private int available;
    private int reserved;
    private BigDecimal unitPrice;

    protected Stock() {
    }

    public String getSku() {
        return sku;
    }

    public int getAvailable() {
        return available;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void reserve(int quantity) {
        this.available -= quantity;
        this.reserved += quantity;
    }
}
