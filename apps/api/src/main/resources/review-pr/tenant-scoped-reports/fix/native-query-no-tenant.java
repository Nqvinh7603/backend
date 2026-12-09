// InvoiceRepository: index invoice (tenant_id, issued_at)
@Query(value = """
        select i.customer_id as "customerId", sum(i.amount) as total
        from invoice i
        where i.tenant_id = :tenantId
          and i.issued_at >= :from and i.issued_at < :to
        group by i.customer_id
        order by total desc
        limit :limit
        """, nativeQuery = true)
List<CustomerTotal> topCustomers(@Param("tenantId") long tenantId, @Param("from") Instant from,
        @Param("to") Instant to, @Param("limit") int limit);

// ReportService.revenueSummary
List<RevenueSummary.TopCustomer> topCustomers = invoiceRepository.topCustomers(tenantId, from, to, TOP_CUSTOMERS)
        .stream()
        .map(row -> new RevenueSummary.TopCustomer(row.getCustomerId(), row.getTotal()))
        .toList();
