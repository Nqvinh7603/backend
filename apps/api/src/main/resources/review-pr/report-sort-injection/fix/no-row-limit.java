private static final int MAX_PAGE_SIZE = 100;

// Keyset page: the next page starts after the last (order_date, id) the client saw.
public List<SalesRow> findSalesPage(LocalDate from, LocalDate to, LocalDate afterDate, Long afterId, int size) {
    int limit = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
    return jdbcTemplate.query("""
            select o.id, o.order_date, c.full_name, o.status, o.total
            from orders o
            join customer c on c.id = o.customer_id
            where o.order_date between ? and ?
              and (o.order_date, o.id) < (?, ?)
            order by o.order_date desc, o.id desc
            limit ?
            """, ROW_MAPPER, from, to,
            afterDate != null ? afterDate : to.plusDays(1),
            afterId != null ? afterId : Long.MAX_VALUE,
            limit);
}

// Full export: stream to CSV with jdbcTemplate.setFetchSize(1000) + RowCallbackHandler, no List.
