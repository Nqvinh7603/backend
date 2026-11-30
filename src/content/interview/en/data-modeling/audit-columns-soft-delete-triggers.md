---
title: "Audit columns, soft delete and triggers: how do you use them correctly?"
level: mid
access: pro
order: 320
subtopic: schema-patterns
tags: [data-modeling, soft-delete, audit, trigger]
posts: [quy-trinh-data-modeling-va-table-template, orm-va-jpa-phan-2]
related: [data-modeling-process-new-feature, atomic-counters-and-aggregated-metrics, jpa-inheritance-strategies]
---

## Short answer

Entity tables usually get a standard set: `id`, `created_at`, `created_by`, `updated_at`, `updated_by`, `version` (optimistic locking), and maybe `deleted_at` for **soft delete**. **Don't apply it blindly**: a ledger is append-only, so it only needs `created_*`. **Triggers** suit small, purely data-level jobs that must hold no matter who writes; not business logic.

## 1. What does soft delete cost?

```sql
ALTER TABLE customer ADD COLUMN deleted_at timestamptz;
-- uniqueness only among live rows
CREATE UNIQUE INDEX uq_customer_email ON customer(email) WHERE deleted_at IS NULL;
```

- **Every query** must remember `WHERE deleted_at IS NULL` (Hibernate 6 has `@SoftDelete`, or use a view).
- **FKs can still point** at "deleted" rows; the table grows.
- **MySQL has no partial indexes**: a generated column is the usual workaround for uniqueness.
- **GDPR "real deletion"**: soft delete isn't enough.

If you only need restore/audit, consider moving rows to an **archive/history** table.

## 2. How is a ledger different?

Mistakes are fixed with **a reversing entry**, never an edit. Drop `updated_*` and `version`, since they imply edits are allowed. Turn the convention into a constraint: `REVOKE UPDATE, DELETE` from the app role, or a blocking trigger.

## 3. What do triggers give and cost?

| Gain | Cost |
|---|---|
| Nobody can bypass them, not even manual scripts | Logic hidden from code review |
| Good for `updated_at`, audit tables | Every write gets slower (MySQL runs them per row) |
| | Triggers calling triggers are hard to debug; affect bulk loads and migrations; hard to test and to port |

**Don't use triggers to call external systems** or publish events: use an outbox or CDC.

## 4. Set `updated_at` in the app or in a trigger?

- **App** (`@UpdateTimestamp`, JPA auditing): readable, but manual scripts skip it.
- **Trigger**: always right, but hidden.

## Summary

- Standard columns: `created_*`, `updated_*`, `version`, optional `deleted_at`.
- Soft delete: conditional unique, filter everywhere; not a substitute for real deletion.
- Ledgers: append-only, block edits with permissions.
- Triggers for small data-level jobs; outgoing events via outbox/CDC.

## Follow-up questions

- **What's `version` for?** With `@Version` it prevents lost updates when two people edit the same record.
- **What does serious auditing need?** Who changed what, old and new values: a history table or CDC into a separate store, not just `updated_by`.
- **What does Spring Data JPA auditing need?** `@EnableJpaAuditing`, entities with `AuditingEntityListener` (via a shared `@MappedSuperclass`) and an `AuditorAware` bean returning the current user; bulk `@Modifying` updates and hand-written SQL are not audited.
- **Trap:** "Soft delete is a safe default for every table." It invites missing-filter bugs and leaks of "deleted" data.

::::deep[Setting up JPA auditing, and where it does not run]
```java
@Configuration @EnableJpaAuditing          // its own class, not on @SpringBootApplication
class JpaAuditingConfig {}

@MappedSuperclass @EntityListeners(AuditingEntityListener.class)
public abstract class BaseEntity {
    @CreatedDate @Column(updatable = false) private Instant createdAt;
    @LastModifiedDate private Instant updatedAt;
    @CreatedBy @Column(updatable = false) private String createdBy;
    @LastModifiedBy private String updatedBy;
}
```

- `AuditorAware` reads `SecurityContextHolder` and returns `"system"` for jobs/consumers with no user; store an id rather than a username (usernames change).
- It doesn't run for `@Modifying @Query("update ...")`, native SQL or migration scripts; an entity with no changes produces no UPDATE, so `updatedAt` stays put. If it must always be right, use `DEFAULT now()` or a DB trigger.
- `@EnableJpaAuditing` on the `@SpringBootApplication` class breaks test slices such as `@WebMvcTest` at startup.
- Use `Instant`, not `LocalDateTime`. `@LastModifiedDate` is also filled on insert (`modifyOnCreate = true`).
- Hibernate's `@CreationTimestamp`/`@UpdateTimestamp` only handle time; for old/new values use Hibernate Envers, a history table or CDC.
::::
