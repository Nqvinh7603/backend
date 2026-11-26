---
title: "Audit columns, soft delete and triggers: how do you use them correctly?"
level: mid
access: pro
order: 1080
tags: [data-modeling, soft-delete, audit, trigger]
posts: [quy-trinh-data-modeling-va-table-template]
related: [data-modeling-process-new-feature, atomic-counters-and-aggregated-metrics]
---

## Short answer

Entity tables usually share a standard set of columns: `id`, `created_at`, `created_by`, `updated_at`, `updated_by`, `version` (optimistic locking) and possibly `deleted_at` for soft delete. Do not apply it blindly: a ledger is append-only, so it needs only `created_*`. Soft delete keeps history but complicates every query and unique constraint. Triggers suit small, purely data-level tasks that must hold no matter who writes — like `updated_at` or an audit table — not business logic.

## Deep dive

### Soft delete

```sql
ALTER TABLE customer ADD COLUMN deleted_at timestamptz;
-- uniqueness only among live rows
CREATE UNIQUE INDEX uq_customer_email ON customer(email) WHERE deleted_at IS NULL;
```

The cost: every query must remember `WHERE deleted_at IS NULL` (Hibernate 6 has `@SoftDelete`, or use a view), FKs can still point at "deleted" rows, and tables grow. MySQL has no partial indexes, so a generated column is often used for uniqueness. If the goal is only restore/audit, consider moving rows to an archive or history table instead. A GDPR "really delete" request is not satisfied by soft delete.

### Ledgers

Mistakes are fixed with a reversing entry, never an edit. Drop `updated_*` and `version` because they imply rows can change; turn the convention into a constraint: `REVOKE UPDATE, DELETE` from the application role, or a blocking trigger.

### Triggers

- Pro: nobody can bypass them (including ad-hoc scripts).
- Risks: logic hidden from code review; every write gets slower (MySQL fires per row); triggers calling triggers are hard to debug; bulk loads and migrations are affected; hard to test and to port.
- Do not use them to call external systems or publish events — use an outbox or CDC.

## Tips & follow-ups

- `updated_at` set by the application (`@UpdateTimestamp`, JPA auditing) is more readable, but manual scripts skip it; a trigger does not.
- `version` + `@Version` prevents lost updates between two people editing the same record.
- Senior point: serious auditing (who changed what, old/new values) belongs in a history table or CDC to a separate store, not just `updated_by`.
- **Common misconception:** soft delete is a safe default for every table — it easily causes missing-filter bugs and leaks "deleted" data.
