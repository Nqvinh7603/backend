package com.example.reports;

import java.math.BigDecimal;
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

    @Query("""
            select coalesce(sum(i.amount), 0) from Invoice i //#ok-3
            where i.tenantId = :tenantId and i.issuedAt >= :from and i.issuedAt < :to //#ok-3
            """) //#ok-3
    BigDecimal sumAmount(@Param("tenantId") long tenantId, @Param("from") Instant from, //#ok-3
            @Param("to") Instant to); //#ok-3

    @Query("""
            select count(i) from Invoice i
            where i.tenantId = :tenantId and i.issuedAt >= :from and i.issuedAt < :to
            """)
    long countForPeriod(@Param("tenantId") long tenantId, @Param("from") Instant from,
            @Param("to") Instant to);

    /** Native so Postgres can use the (issued_at, customer_id) index and stop at LIMIT. */
    @Query(value = """
            select i.customer_id as "customerId", sum(i.amount) as total
            from invoice i
            where i.issued_at >= :from and i.issued_at < :to //#native-query-no-tenant
            group by i.customer_id
            order by total desc
            limit :limit
            """, nativeQuery = true)
    List<CustomerTotal> topCustomers(@Param("from") Instant from, @Param("to") Instant to, //#+native-query-no-tenant
            @Param("limit") int limit); //#+native-query-no-tenant
}
