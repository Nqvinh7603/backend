---
title: "Audit columns, soft delete and triggers: how do you use them correctly?"
level: mid
access: pro
order: 220
subtopic: schema-patterns
tier: extended
tags: [data-modeling, soft-delete, audit, trigger]
posts: [quy-trinh-data-modeling-va-table-template, orm-va-jpa-phan-2]
related: [data-modeling-process-new-feature, atomic-counters-and-aggregated-metrics, jpa-inheritance-strategies]
quiz:
  question: "Table `users` has `email UNIQUE` and soft delete via `deleted_at`. A user deletes their account and signs up again with the same email. What happens?"
  options:
    - "A unique violation; you need a conditional unique that only covers non-deleted rows"
    - "It succeeds, because the DB skips rows with `deleted_at` when checking unique"
    - "It succeeds, because the ORM filters deleted rows in queries and constraints"
    - "The old row is hard-deleted automatically on a duplicate email insert"
  answer: 0
  why: "A soft-deleted row is still in the table, so it still holds the unique value. The DB has no idea what `deleted_at` means; use a conditional unique (partial index) over non-deleted rows only."
  wrong:
    - "To the DB, `deleted_at` is just another column; the unique index still counts every row in the table."
    - "The ORM only adds a filter to the queries it generates. The DB checks the constraint, and the ORM has no say there."
    - "The DB deletes nothing on a duplicate insert: it rejects the insert with a unique error."
---

## Short answer

Entity tables get standard columns `created_*`, `updated_*`, `version`, optionally `deleted_at` for **soft delete**; but don't apply them blindly. **Triggers** are only for small, pure-data jobs.

```mermaid
flowchart TD
  T{"Table kind?"} -->|"editable entity"| E["created_*, updated_*<br/>version"]
  E -->|"needs restore"| S["+ deleted_at"]
  T -->|"ledger"| L["Only created_*<br/>block UPDATE"]
  T -->|"external events"| O["Outbox / CDC<br/>not triggers"]
```

**3 points to say:**

1. Soft delete needs a conditional unique index.
2. A ledger is append-only.
3. Triggers never call outside systems.

## 1. What does soft delete cost?

Like moving files to the recycle bin: you can restore them, but the bin still takes space and still clashes on names.

```sql
ALTER TABLE customer ADD COLUMN deleted_at timestamptz;
CREATE UNIQUE INDEX uq_customer_email ON customer(email) WHERE deleted_at IS NULL;
```

- Without the conditional unique, a user who deletes their account can't sign up again with the same email.
- **Every query** must remember `deleted_at IS NULL` (Hibernate has `@SoftDelete`).
- A "really delete" requirement (GDPR) isn't met by soft delete.

## 2. How is a ledger table different?

Mistakes get **a reversing entry**, never an edit. Drop `updated_*` and `version`; block edits with permissions: `REVOKE UPDATE, DELETE` from the app's user.

## 3. What do triggers give and cost?

| Gain | Cost |
|---|---|
| Nobody can bypass them, not even manual scripts | logic hidden from code review |
| Good for `updated_at`, audit tables | slower writes, hard to test and debug |

For events to outside systems use an **outbox** or **CDC**, not triggers.

## Follow-up questions

- **`updated_at` in the app or a trigger?** The app (`@LastModifiedDate`) is readable but manual scripts skip it; a trigger is always right but hidden.
- **What does serious auditing need?** Who changed what, old and new values: a history table or Hibernate Envers.
- **Trap:** "Soft delete is a safe default for every table." It's easy to forget the filter and leak "deleted" data.
