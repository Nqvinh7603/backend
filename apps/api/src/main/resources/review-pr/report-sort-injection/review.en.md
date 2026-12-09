**Request changes.** Two request parameters are concatenated into the SQL, so any MANAGER session can read or change the whole database.

**Blocking**
- `SalesReportRepository.java:38` pastes `status` between quotes: `PAID' union select ... from app_user --` dumps password hashes.
- `SalesReportRepository.java:40` appends `sort` and `direction` raw; a bind parameter cannot fix `order by`, it needs a whitelist.

**Should fix**
- `SalesReportRepository.java:41` (and `SalesReportController.java:28`) returns every matching row as one `List`; a wide date range loads millions of rows into the heap.

**What's good**
- The date range is bound with `?`, the same safe pattern as `findDailyTotals`, and the row mapper reads `order_date` as `LocalDate` without timezone conversion.
- Plain `JdbcTemplate` with only the needed columns is a good choice for a read-only report.

**Tests to add**
- An integration test sending `status=PAID' or '1'='1` and `sort=o.id;--` expects 400 and the same row count as before.
- A test that asks for a 5-year range gets at most one page of rows.
