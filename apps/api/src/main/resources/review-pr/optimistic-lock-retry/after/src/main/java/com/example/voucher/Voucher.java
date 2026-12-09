package com.example.voucher;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "voucher")
public class Voucher {

    @Id
    private Long id;

    @Column(nullable = false, unique = true)
    private String code;

    @Column(nullable = false)
    private int remaining;

    /** Optimistic lock: a concurrent redemption fails instead of overwriting {@code remaining}. */
    @Version
    @Column(nullable = false)
    private long version;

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
