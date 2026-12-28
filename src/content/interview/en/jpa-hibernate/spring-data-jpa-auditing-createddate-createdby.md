---
title: "How do you make Spring Data JPA fill createdAt, updatedAt and createdBy on an entity automatically?"
level: junior
access: pro
order: 430
subtopic: spring-data-queries
tags: [spring-data-jpa, auditing, entity]
posts: [orm-va-jpa]
related: [jpa-entity-vs-dto-api-response, spring-data-jpa-derived-query-jpql-modifying]
quiz:
  question: "An entity has `@CreatedDate` and `@EntityListeners(AuditingEntityListener.class)`, but `createdAt` is still null after save. What is the most common cause?"
  options:
    - "No `@EnableJpaAuditing` on a configuration class"
    - "The field must be of type `String`"
    - "`@Transactional` is missing on the entity"
    - "`@CreatedDate` only works with native SQL"
  answer: 0
  why: "Auditing only works once it is turned on with `@EnableJpaAuditing`. Without it nothing processes the annotations on the fields, so they stay null."
  wrong:
    - "`@CreatedDate` goes on a time type such as `Instant`; it needs no `String`."
    - "`@Transactional` does not go on an entity and has nothing to do with auditing."
    - "Auditing runs when an entity is saved through JPA, not with native SQL."
---

## Short answer

Use Spring Data JPA auditing: turn it on with `@EnableJpaAuditing`, put `AuditingEntityListener` on the entity and mark the fields. The user name comes from an `AuditorAware` bean.

| Annotation | Fills in |
|---|---|
| `@CreatedDate` | When it was created |
| `@LastModifiedDate` | When it was last changed |
| `@CreatedBy` | Who created it |
| `@LastModifiedBy` | Who last changed it |

**3 points to say:**

1. Turn it on with `@EnableJpaAuditing`.
2. The entity needs `AuditingEntityListener`.
3. `@CreatedBy` needs an `AuditorAware` bean.

## 1. Declare the audit columns in `BaseEntity`

When `orderRepository.save(order)` reaches the INSERT, `AuditingEntityListener` writes the current time into `createdAt` and `updatedAt`, and the logged-in user's name into `createdBy`. The service sets nothing. Put the three fields in a parent class so every entity that `extends BaseEntity` has them:

```java
@MappedSuperclass
@EntityListeners(AuditingEntityListener.class)
abstract class BaseEntity {
    @CreatedDate
    private Instant createdAt;

    @LastModifiedDate
    private Instant updatedAt;

    @CreatedBy
    private String createdBy;
}
```

On later edits only `updatedAt` moves, and only if a field on the entity really changed.

## 2. Supply the user name for `createdBy` with `AuditorAware`

The listener knows nothing about Spring Security. It asks the `AuditorAware` bean, and that bean reads the user from `SecurityContextHolder`:

```java
@Configuration
@EnableJpaAuditing
class JpaConfig {
    @Bean
    AuditorAware<String> auditor() {
        return () -> Optional.ofNullable(SecurityContextHolder.getContext().getAuthentication())
            .filter(Authentication::isAuthenticated)
            .map(Authentication::getName);
    }
}
```

A scheduled job has nobody logged in, so `createdBy` ends up null; return a name such as `system` if you want that to be clear. A request that isn't logged in still carries an anonymous authentication from Spring Security, and the column will say `anonymousUser`.

## Follow-up questions

- **Why not set the fields in the service?** With ten places that save, one gets forgotten sooner or later. Auditing runs on every entity save.
- **Does a `@Modifying` update set `updatedAt`?** No, it goes straight to the DB and skips the listener. Set `updatedAt` in the update statement yourself.
- **Trap:** Forget `@EnableJpaAuditing` and the app still runs without a single error. You find out when you open the table and every `created_at` is null.
