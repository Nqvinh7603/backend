// Keyset pagination: no OFFSET, no count(*). The cursor is the last row of the previous page.
@Query("""
        select new com.example.orders.OrderSummary(o.id, o.code, o.customerEmail, o.status, o.total, o.createdAt)
        from CustomerOrder o
        where o.merchantId = :merchantId
          and o.status = :status
          and (o.createdAt < :lastCreatedAt or (o.createdAt = :lastCreatedAt and o.id < :lastId))
        order by o.createdAt desc, o.id desc
        """)
List<OrderSummary> nextPage(long merchantId, OrderStatus status, Instant lastCreatedAt, long lastId,
                            Limit limit);
// Fetch size + 1 rows: if size + 1 came back there is a next page. Index: (merchant_id, status, created_at DESC, id DESC).
