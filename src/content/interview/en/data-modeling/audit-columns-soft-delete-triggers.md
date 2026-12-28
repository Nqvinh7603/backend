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

Editable tables get `created_*`, `updated_*` and `version`; add `deleted_at` for soft delete only when rows must be restorable. Keep triggers to small jobs that stay inside the DB.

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

## 1. A soft-deleted row still holds its unique value

A customer deletes their account, signs up the next day with the same email, and gets a unique violation. The delete only wrote a time into `deleted_at`, so the old row is still there, holding the email. Drop the plain `UNIQUE` on the email column and use a unique index that covers only the rows not yet deleted:

```sql
ALTER TABLE customer ADD COLUMN deleted_at timestamptz;
CREATE UNIQUE INDEX uq_customer_email ON customer(email) WHERE deleted_at IS NULL;
```

From then on every query has to filter on `deleted_at IS NULL`. Hibernate adds the filter for entities marked `@SoftDelete`; in hand-written SQL you have to remember it yourself. A GDPR request for real erasure isn't met by soft delete.

## 2. A ledger table only takes INSERTs, and mistakes get a reversing entry

If 500,000 was posted by mistake, add an entry of −500,000 and then post the correct one. No row is ever edited, so the table can do without `updated_*` and `version`. Enforce it with permissions: `REVOKE UPDATE, DELETE` from the app's user.

## 3. Triggers suit `updated_at` and audit tables

A trigger fires even when someone changes data with a manual script, which makes it a good place to set `updated_at` or copy old values to an audit table. In return every write gets slower, and the logic sits outside the application code, where it is hard to review and test. For events going to other systems, use an outbox or CDC.

## Follow-up questions

- **Set `updated_at` in the app or in a trigger?** The app (`@LastModifiedDate`) is easy to read but manual scripts skip it; a trigger always runs but is easy to miss.
- **What if you need to know who changed what?** Store the editor and the old and new values in a history table, or use Hibernate Envers.
- **Trap:** Adding `deleted_at` to every table out of habit. One query that forgets the filter puts deleted customer data back on the screen.
