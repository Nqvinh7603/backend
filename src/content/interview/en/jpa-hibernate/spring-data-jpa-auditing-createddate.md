---
title: "How do you use Spring Data JPA auditing with @CreatedDate, @LastModifiedDate and @CreatedBy, and what are the traps?"
level: mid
access: free
order: 190
tags: [auditing, spring-data-jpa, entity]
posts: [quy-trinh-data-modeling-va-table-template, orm-va-jpa-phan-2]
related: [audit-columns-soft-delete-triggers, jpa-inheritance-strategies, spring-data-jpa-derived-query-jpql-modifying]
---

## Short answer

**JPA auditing** fills `createdAt`, `updatedAt`, `createdBy` and `updatedBy` every time an entity is saved, instead of scattering `setCreatedAt(now())` across services (easy to forget, inconsistent). It takes three things: **`@EnableJpaAuditing`**, entities with the **`AuditingEntityListener`** (usually via a shared `@MappedSuperclass`), and an **`AuditorAware`** bean that knows "who" is acting. It runs through **JPA lifecycle callbacks**, so bulk UPDATEs and hand-written SQL are **not audited**.

## 1. How do you set it up?

```java
@Configuration @EnableJpaAuditing
class JpaAuditingConfig {}

@MappedSuperclass @EntityListeners(AuditingEntityListener.class)
public abstract class BaseEntity {
    @CreatedDate @Column(updatable = false) private Instant createdAt;
    @LastModifiedDate private Instant updatedAt;
    @CreatedBy @Column(updatable = false) private String createdBy;
    @LastModifiedBy private String updatedBy;
}
```

`@MappedSuperclass` lets child entities inherit the columns without creating a separate table.

## 2. Where does "who is acting" come from?

```java
@Component
class SecurityAuditorAware implements AuditorAware<String> {
    public Optional<String> getCurrentAuditor() {
        return Optional.ofNullable(SecurityContextHolder.getContext().getAuthentication())
            .filter(Authentication::isAuthenticated).map(Authentication::getName)
            .or(() -> Optional.of("system"));      // jobs, consumers have no user
    }
}
```

## 3. When does auditing not run?

| Case | Why |
|---|---|
| `@Modifying @Query("update ...")` | Bypasses entities and callbacks |
| Native SQL, migration scripts | Don't go through JPA |
| The entity didn't change | No UPDATE, so `updatedAt` stays the same |

If it must be correct no matter who writes, use `DEFAULT now()` or a trigger in the DB.

## 4. Any configuration traps?

- **`@EnableJpaAuditing` on the `@SpringBootApplication` class**: test slices without JPA, like `@WebMvcTest`, fail to start; put it on a separate configuration class as above.
- **Time type**: use `Instant` (or `OffsetDateTime`); `LocalDateTime` has no time zone and drifts when the server's zone changes.
- **`@LastModifiedDate` is also filled on create** (`modifyOnCreate = true` by default), so initially `updatedAt = createdAt`.

## Summary

- Auditing fills in when and by whom a row was created/modified.
- `@EnableJpaAuditing` + `AuditingEntityListener` + `AuditorAware`.
- A `@MappedSuperclass` base, `updatable = false` on the created columns.
- Bulk updates and hand-written SQL are not audited.

## Follow-up questions

- **How does it differ from Hibernate's `@CreationTimestamp`/`@UpdateTimestamp`?** Those only handle time and are Hibernate-specific; Spring Data auditing adds "who" and works across other Spring Data modules.
- **Need old and new values?** Audit columns only keep the last change; for history use Hibernate Envers, a history table or CDC.
- **Store `createdBy` as username or id?** An id is more stable; usernames can change.
- **Trap:** "With auditing, `updatedAt` is always right." Only for changes that go through entities.
