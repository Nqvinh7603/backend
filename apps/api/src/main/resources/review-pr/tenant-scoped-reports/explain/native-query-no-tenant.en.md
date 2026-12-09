# The native top-customers query has no tenant filter

Every JPQL query in the repository has `i.tenantId = :tenantId`, but the native `topCustomers` query filters only by date, and `revenueSummary` calls it without the tenant. The `invoice` table is shared by all tenants, so the "top 10 customers" of tenant 7 are the 10 biggest customers of the whole platform, with their ids and totals. Tenant 7's dashboard shows other companies' customers, and its own list is wrong.

Fix: add `i.tenant_id = :tenantId` to the native query and pass `tenantId` from the service. Make the index `(tenant_id, issued_at)` so the query stays fast. A test with two tenants that asserts each sees only its own customers catches this for every future query too.
