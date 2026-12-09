Adds an order-level sales report for store managers: filter by date range and status, sort by any column.

**Changes**
- `SalesReportRepository.findSales`: builds the SQL with a `StringBuilder`; the date range is bound with `?` parameters, the status condition is added only when present.
- `SalesReportController`: `GET /api/reports/sales?from=&to=&status=&sort=&direction=`, newest first by default. `/api/reports/**` is already restricted to the MANAGER role.
- Uses `JdbcTemplate` like the daily report to stay light, no entities loaded.

**Testing**
- `status=PAID` for November matches the order count on the admin page.
- `sort=c.full_name&direction=asc` returns customers in the right order.
