# Two single-column indexes cannot serve this query

The query is `WHERE merchant_id = ? AND status = ? ORDER BY created_at DESC LIMIT 20`. The `status` index is nearly useless: 5 values, `PAID` is 60% of rows. With `idx_orders_created_at`, Postgres walks the whole 50M-row table backwards and filters by merchant: a small merchant with 300 orders forces it through most of the table, tens of seconds. If the planner picks an existing `merchant_id` index instead, a large merchant pays the other way: it fetches all 400,000 of that merchant's orders, filters them and sorts them on every page view. Staging was fast because it has a few thousand rows.

Fix: one composite index shaped like the query, equality columns first, sort column last: `(merchant_id, status, created_at DESC)`. Postgres reads the first 20 rows already in order, no sort. Drop the two single-column indexes; each slows every write.
