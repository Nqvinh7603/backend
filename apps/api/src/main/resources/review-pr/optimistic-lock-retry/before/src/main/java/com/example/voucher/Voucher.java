package com.example.voucher;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "voucher")
public class Voucher {

    @Id
    private Long id;

    @Column(nullable = false, unique = true)
    private String code;

    @Column(nullable = false)
    private int remaining;

    protected Voucher() {
    }

    public void redeemOne() {
        if (remaining <= 0) {
            throw new VoucherExhaustedException(id);
        }
        remaining--;
    }

    public Long getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public int getRemaining() {
        return remaining;
    }
}
