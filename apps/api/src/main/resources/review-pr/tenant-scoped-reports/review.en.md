**Request changes.** The report leaks data between tenants in three independent ways; each one alone is a reportable security incident.

**Blocking**
- `ReportController.java:33`: the tenant is read from `X-Tenant-Id`, which any user can set. Use `user.tenantId()` from the principal, as `/invoices` does.
- `InvoiceRepository.java:38` (called at `ReportService.java:40`): the native top-customers query has no `tenant_id` filter, so every tenant sees the platform-wide top 10.
- `ReportService.java:32`: the cache key is only the month; the first tenant to open a closed month fills the entry for everyone. Add the tenant to the key.

**What's good**
- Half-open date ranges (`>= from and < to`) in the report zone, so no invoice is counted in two months.
- Caching only closed months is a sound rule for data that stops changing.

**Tests to add**
- An integration test with two tenants and overlapping months: call `/revenue` as tenant A's user (with and without a forged `X-Tenant-Id`) and assert no id or total from tenant B appears, before and after the cache is warm.
- A repository test that runs every query with two tenants seeded, so a future query without the filter fails.
