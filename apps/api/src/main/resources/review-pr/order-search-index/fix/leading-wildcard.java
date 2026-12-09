// Exact email match on a normalized, indexed column:
//   ALTER TABLE orders ADD COLUMN customer_email_lower TEXT GENERATED ALWAYS AS (lower(customer_email)) STORED;
//   CREATE INDEX CONCURRENTLY idx_orders_merchant_email ON orders (merchant_id, customer_email_lower);
@Query("""
        select new com.example.orders.OrderSummary(o.id, o.code, o.customerEmail, o.status, o.total, o.createdAt)
        from CustomerOrder o
        where o.merchantId = :merchantId
          and o.status = :status
          and o.customerEmailLower = :email
        """)
Slice<OrderSummary> searchByEmail(long merchantId, OrderStatus status, String email, Pageable pageable);

// If "contains" is a real requirement: pg_trgm + GIN index on lower(customer_email) gin_trgm_ops.
