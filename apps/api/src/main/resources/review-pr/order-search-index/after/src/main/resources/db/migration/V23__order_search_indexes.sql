-- Indexes for the merchant order search (GET /api/merchant/orders).
-- orders has ~50M rows: build CONCURRENTLY so checkout keeps writing during the build.
-- Flyway detects CONCURRENTLY and runs this migration outside a transaction.
CREATE INDEX CONCURRENTLY idx_orders_status ON orders (status); ##missing-composite-index
CREATE INDEX CONCURRENTLY idx_orders_created_at ON orders (created_at); ##missing-composite-index
