---
status: hidden
title: "Multi-tenant data design: shared tables with tenant_id, a schema per tenant, or a database per tenant?"
level: senior
access: pro
order: 450
subtopic: domain-cases
tier: extended
tags: [multi-tenant, saas, data-isolation]
posts: [sharding-chon-shard-key-va-resharding]
related: [shard-key-selection-cross-shard-queries, sql-view-vs-materialized-view]
quiz:
  question: "A SaaS uses shared tables with a `tenant_id` on every row. What is the biggest risk to guard against?"
  options:
    - "None, because a `tenant_id` foreign key filters by the logged-in tenant"
    - "Only noisy neighbors; putting `tenant_id` last in the primary key fixes it"
    - "One query forgetting to filter `tenant_id` leaks data; block it with RLS or automatic filters"
    - "The schema can no longer change, so move to a database per tenant now"
  answer: 2
  why: "Shared tables mean tenants are separated by a single `WHERE` clause; forget it once and data leaks. An FK filters nothing, and `tenant_id` should lead the key, not trail it."
  wrong:
    - "A foreign key only checks that the value exists; it filters nothing. A query without `WHERE tenant_id` still returns every tenant's rows."
    - "Noisy neighbors are real but less serious than a data leak, and `tenant_id` belongs first in the key so tenant filters use the index."
    - "A shared table can still change schema, and more easily, since one migration covers every tenant."
---

## Short answer

Three increasing levels of isolation: **shared tables with `tenant_id`**, **a schema per tenant**, **a database per tenant**. More isolation is safer, but **costlier to operate**. In practice you **mix** them.

```mermaid
flowchart TD
  R["Request with tenant"] --> M["Routing table<br/>tenant → location"]
  M -->|"small tenant"| S["Shared tables<br/>tenant_id + RLS"]
  M -->|"large tenant"| SC["Own schema"]
  M -->|"legal needs"| D["Own database"]
```

**3 points to say:**

1. More separation: safer and costlier.
2. Shared tables: block a forgotten `WHERE` automatically.
3. Move big tenants out.

## 1. How do the three models differ?

Like housing: shared tables are rooms in a shared house, a schema per tenant is flats in one building, a database per tenant is a detached house.

| Criterion | Shared tables | Own schema | Own DB |
|---|---|---|---|
| Reasonable tenant count | tens of thousands | hundreds | tens |
| Migrations | once | N times | N times |
| Data-leak risk | high | low | very low |
| Backing up one tenant | hard | possible | easy |

## 2. How do you do shared tables right?

Tenants are separated by one `WHERE` condition; forget it once and **data leaks**.
- `tenant_id` **leads** the primary key and indexes: `PRIMARY KEY (tenant_id, id)`.
- Don't rely on remembering the filter: use PostgreSQL **Row-Level Security** (RLS) or Hibernate `@TenantId`.

```sql
ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoice
  USING (tenant_id = current_setting('app.tenant_id')::bigint);
```

The table owner and superusers **bypass RLS**: connect the app as a different role, or set `FORCE ROW LEVEL SECURITY` (it does not stop superusers).

## 3. When do you separate?

Enterprise customers needing data in a specific country, their own encryption keys, or heavy load that slows others. A **tenant → location routing table** from day one makes moving them easy later.

## Follow-up questions

- **Moving a big tenant to its own DB?** Copy by `tenant_id` + CDC, cut over, update the routing table.
- **Where do cross-tenant reports run?** A separate analytics store, not the operational DB.
- **Trap:** setting the tenant id with a session-level `SET` behind PgBouncer in transaction mode. Use `SET LOCAL` in every transaction.
