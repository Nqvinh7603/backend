package com.example.refund;

import org.springframework.data.jpa.repository.JpaRepository;

public interface RefundAuditRepository extends JpaRepository<RefundAudit, Long> {
}
