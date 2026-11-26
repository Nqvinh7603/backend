---
title: "Multi-tenant data design: shared tables with tenant_id, a schema per tenant, or a database per tenant?"
level: senior
access: pro
order: 1280
tags: [multi-tenant, saas, data-isolation]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, sql-view-vs-materialized-view]
---

## Short answer

Three increasing levels of isolation: shared tables with `tenant_id`, a schema per tenant, a database per tenant. More isolation means more safety, easier per-tenant backup/deletion and no noisy neighbors, but higher operating cost. In practice you mix them: small tenants share tables, large tenants or those with legal requirements get their own.

## Deep dive

| | Shared tables | Schema/tenant | DB/tenant |
|---|---|---|---|
| Tenant count | tens of thousands+ | hundreds–thousands | tens–hundreds |
| Migrations | once | N times | N times |
| Data leak risk | high (forgotten `WHERE`) | low | very low |
| Backup/restore one tenant | hard | possible | easy |
| Noisy neighbor | yes | yes (same server) | isolatable |

### Doing shared tables right

- `tenant_id` leads the primary key and every index: `PRIMARY KEY (tenant_id, id)`; it doubles as the shard key when you need to scale.
- Do not rely on developers remembering `WHERE tenant_id`: use PostgreSQL Row-Level Security, or Hibernate `@TenantId` (Hibernate 6) / a repository-level filter.

```sql
ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoice
  USING (tenant_id = current_setting('app.tenant_id')::bigint);
-- per transaction: SET LOCAL app.tenant_id = '42';
```

- Limit resources per tenant (rate limits, quotas) so one tenant cannot slow everyone down.

### Schema/DB per tenant

The catalog bloats with thousands of schemas; migrations run N times and you must track which tenant failed; per-tenant connection pools easily explode the connection count. It suits enterprise customers needing data residency, dedicated encryption keys or their own SLA.

## Tips & follow-ups

- Follow-up: "How do you move a large tenant to its own DB?" — copy by `tenant_id` + CDC, cut over, update the tenant → DB routing table.
- Push cross-tenant reporting to an analytics store instead of scanning the operational DB.
- Senior point: design a tenant → location routing table from day one so you can change the model per tenant later.
- **Common misconception:** a session-level `SET` for the tenant id is safe behind PgBouncer transaction mode — you need `SET LOCAL`.
