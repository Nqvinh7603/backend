// Exact email match, served by an expression index (no new column, no table rewrite):
//   CREATE INDEX CONCURRENTLY idx_orders_merchant_email ON orders (merchant_id, lower(customer_email));
// The caller passes the email already trimmed and lowercased.
@Query("""
        select new com.example.orders.OrderSummary(o.id, o.code, o.customerEmail, o.status, o.total, o.createdAt)
        from CustomerOrder o
        where o.merchantId = :merchantId
          and o.status = :status
          and lower(o.customerEmail) = :email
        """)
Slice<OrderSummary> searchByEmail(long merchantId, OrderStatus status, String email, Pageable pageable);

// If "contains" is a real requirement: pg_trgm + GIN index on lower(customer_email) gin_trgm_ops.
