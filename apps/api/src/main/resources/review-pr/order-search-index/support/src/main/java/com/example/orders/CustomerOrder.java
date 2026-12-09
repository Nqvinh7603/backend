package com.example.orders;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "orders")
public class CustomerOrder {

    @Id
    private Long id;
    @Column(name = "merchant_id")
    private long merchantId;
    private String code;
    @Column(name = "customer_email")
    private String customerEmail;
    @Enumerated(EnumType.STRING)
    private OrderStatus status;
    private BigDecimal total;
    @Column(name = "created_at")
    private Instant createdAt;

    protected CustomerOrder() {
    }

    public Long getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public BigDecimal getTotal() {
        return total;
    }
}
