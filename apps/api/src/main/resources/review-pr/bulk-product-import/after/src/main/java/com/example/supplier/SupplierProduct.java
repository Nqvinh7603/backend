package com.example.supplier;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.math.BigDecimal;

@Entity
@Table(name = "supplier_product", //#ok-3
        uniqueConstraints = @UniqueConstraint(columnNames = {"supplier_id", "sku"})) //#ok-3
public class SupplierProduct {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY) //#identity-disables-batching
    private Long id;

    @Column(name = "supplier_id", nullable = false)
    private long supplierId;

    @Column(nullable = false, length = 64)
    private String sku;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal price;

    protected SupplierProduct() {
    }

    public SupplierProduct(long supplierId, String sku, String name, BigDecimal price) {
        this.supplierId = supplierId;
        this.sku = sku;
        this.name = name;
        this.price = price;
    }

    public Long getId() {
        return id;
    }
}
