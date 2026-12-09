package com.example.refund;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "refund_audit")
public class RefundAudit {

    public enum Outcome { APPROVED, FAILED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private long refundId;
    private long adminId;
    @Enumerated(EnumType.STRING)
    private Outcome outcome;
    private String detail;
    private Instant createdAt = Instant.now();

    protected RefundAudit() {
    }

    public RefundAudit(long refundId, long adminId, Outcome outcome, String detail) {
        this.refundId = refundId;
        this.adminId = adminId;
        this.outcome = outcome;
        this.detail = detail;
    }
}
