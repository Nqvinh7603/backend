-- Equality columns first (merchant_id, status), then the sort column (created_at DESC).
-- Serves WHERE merchant_id = ? AND status = ? ORDER BY created_at DESC LIMIT 20 with no sort.
CREATE INDEX CONCURRENTLY idx_orders_merchant_status_created
    ON orders (merchant_id, status, created_at DESC);

-- No single-column indexes on status / created_at: they do not help and slow every write.
