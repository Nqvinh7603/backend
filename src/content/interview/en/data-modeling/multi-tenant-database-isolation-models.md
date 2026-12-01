---
title: "Multi-tenant data design: shared tables with tenant_id, a schema per tenant, or a database per tenant?"
level: senior
access: pro
order: 450
subtopic: domain-cases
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
---

## Short answer

Three increasing isolation levels: **shared tables with `tenant_id`**, **a schema per tenant**, **a database per tenant**; more isolation is safer and avoids **noisy neighbors**, but **costs more to operate**. In practice you **mix** them.

```mermaid
flowchart TD
  R["Request with tenant"] --> M["Routing table<br/>tenant → location"]
  M -->|"small tenant"| S["Shared tables<br/>tenant_id + RLS"]
  M -->|"large tenant"| SC["Own schema"]
  M -->|"legal needs"| D["Own database"]
```

**3 points to say:**

1. Shared tables → own schema → own DB: **safety goes up, operating cost goes up**.
2. Shared tables: **`tenant_id` leads every key**, and forgotten `WHERE`s are stopped by **RLS** or an automatic filter.
3. Large tenants or legal requirements get their own; have a **tenant → location routing table** from day one.

## 1. How do the three models compare?

| Aspect | Shared tables | Schema/tenant | DB/tenant |
|---|---|---|---|
| Reasonable tenant count | Tens of thousands+ | Hundreds–thousands | Tens–hundreds |
| Migrations | Once | N times | N times |
| Data-leak risk | High (forgotten `WHERE`) | Low | Very low |
| Back up/restore one tenant | Hard | Possible | Easy |
| Noisy neighbours | Yes | Yes (same server) | Can be isolated |

## 2. How do you do shared tables right?

- **`tenant_id` first** in the PK and every index: `PRIMARY KEY (tenant_id, id)`; it doubles as the shard key later.
- **Don't rely on remembering `WHERE tenant_id`**: use Row-Level Security, or Hibernate `@TenantId` / a repository-level filter.
- **Per-tenant quotas and rate limits** so one tenant can't slow everyone down.

```sql
ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON invoice
  USING (tenant_id = current_setting('app.tenant_id')::bigint);
-- each transaction: SET LOCAL app.tenant_id = '42';
```

## 3. What's hard about schema/DB per tenant?

- **The catalog bloats** with thousands of schemas.
- **Migrations run N times**, and you must track which tenant failed.
- **Per-tenant connection pools** make connection counts explode.

It suits enterprise customers needing **data residency** (data kept in a given country), their own encryption keys or SLAs.

## Follow-up questions

- **How do you move a big tenant to its own DB?** Copy by `tenant_id` + CDC, cut over, update the tenant → DB routing table.
- **Where do cross-tenant reports run?** In an analytics store, not by scanning the operational DB.
- **Trap:** Session-level `SET` for the tenant id behind PgBouncer transaction mode. You must use `SET LOCAL`.
