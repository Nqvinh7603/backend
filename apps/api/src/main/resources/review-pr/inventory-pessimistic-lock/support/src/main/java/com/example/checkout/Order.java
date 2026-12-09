package com.example.checkout;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;

@Entity
@Table(name = "orders")
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private long customerId;
    private BigDecimal total = BigDecimal.ZERO;
    private String status;
    private String paymentAuthorizationId;

    protected Order() {
    }

    public static Order pending(long customerId) {
        Order order = new Order();
        order.customerId = customerId;
        order.status = "PENDING";
        return order;
    }

    public void addLine(String sku, int quantity, BigDecimal unitPrice) {
        total = total.add(unitPrice.multiply(BigDecimal.valueOf(quantity)));
    }

    public void markAuthorized(String authorizationId) {
        this.paymentAuthorizationId = authorizationId;
        this.status = "AUTHORIZED";
    }

    public Long getId() {
        return id;
    }

    public BigDecimal total() {
        return total;
    }
}
