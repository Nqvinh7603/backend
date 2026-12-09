package com.example.reports;

import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    @Query("""
            select i from Invoice i
            where i.tenantId = :tenantId and i.issuedAt >= :from and i.issuedAt < :to
            order by i.issuedAt
            """)
    List<Invoice> findForPeriod(@Param("tenantId") long tenantId, @Param("from") Instant from,
            @Param("to") Instant to);
}
