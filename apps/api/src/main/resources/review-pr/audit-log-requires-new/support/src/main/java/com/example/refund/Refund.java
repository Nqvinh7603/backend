package com.example.refund;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "refund")
public class Refund {

    @Id
    private Long id;
    private long customerId;
    private long orderId;
    private BigDecimal amount;
    private String status = "PENDING";
    private Long approvedBy;

    protected Refund() {
    }

    public void approve(long adminId) {
        if (!"PENDING".equals(status)) {
            throw new IllegalStateException("Refund " + id + " is " + status);
        }
        status = "APPROVED";
        approvedBy = adminId;
    }

    public long getCustomerId() {
        return customerId;
    }

    public long getOrderId() {
        return orderId;
    }

    public BigDecimal getAmount() {
        return amount;
    }
}
