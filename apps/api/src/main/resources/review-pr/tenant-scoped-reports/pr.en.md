Adds the monthly revenue summary for the finance dashboard: total revenue, invoice count and the top 10 customers of a month.

**Changes**
- `GET /api/reports/revenue?month=2026-11`, restricted to `ROLE_FINANCE`. The tenant comes from `X-Tenant-Id`, which the web app already sends; future months return 400.
- `ReportService.revenueSummary`: closed months are cached in Redis (`revenue-summary`), since their invoices no longer change; the current month is always computed live.
- `InvoiceRepository`: aggregate queries for sum and count; the top-customers query is native so Postgres can use the `(issued_at, customer_id)` index and stop at `LIMIT`.

**Testing**
- Seeded 400k invoices: first call 180 ms, cached calls under 5 ms.
- Unit tests for the month boundaries in `Asia/Ho_Chi_Minh` and the future-month check.
