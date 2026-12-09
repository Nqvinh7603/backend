package com.example.voucher;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "voucher_redemption")
public class Redemption {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "voucher_id")
    private long voucherId;
    @Column(name = "user_id")
    private long userId;
    @Column(name = "redeemed_at")
    private Instant redeemedAt;

    protected Redemption() {
    }

    public Redemption(long voucherId, long userId, Instant redeemedAt) {
        this.voucherId = voucherId;
        this.userId = userId;
        this.redeemedAt = redeemedAt;
    }

    public Long getId() {
        return id;
    }

    public long getVoucherId() {
        return voucherId;
    }

    public Instant getRedeemedAt() {
        return redeemedAt;
    }
}
