---
title: "How do you use @PreAuthorize? How does it differ from URL rules in the SecurityFilterChain?"
level: mid
access: pro
order: 450
subtopic: spring-security-oauth
tags: [spring-security, method-security, preauthorize]
posts: [phan-quyen-rbac-sso-va-oauth2]
related: [spring-security-securityfilterchain-config-request-matchers, rbac-abac-permission-checks, spring-aop-aspect-not-triggered-self-invocation-private]
quiz:
  question: "A service method in a Spring Boot app has `@PreAuthorize(\"hasRole('ADMIN')\")`, yet a normal user can still call it. What is the most common cause?"
  options:
    - "No `@EnableMethodSecurity` on a configuration class"
    - "`@PreAuthorize` only works on controllers"
    - "It must be written `hasRole('ROLE_ADMIN')`"
    - "`@PreAuthorize` only applies to GET requests"
  answer: 0
  why: "Spring Boot does not turn on method-level authorization by itself. Add `@EnableMethodSecurity` to a `@Configuration` class, and only then is `@PreAuthorize` evaluated."
  wrong:
    - "`@PreAuthorize` works on methods of any Spring bean, not only controllers."
    - "`hasRole` adds the `ROLE_` prefix itself, so `hasRole('ADMIN')` is already right."
    - "Method security knows nothing about HTTP methods; it guards a Java method call."
---

## Short answer

`@PreAuthorize` checks permission on the method itself with an expression, before the method runs. Turn it on with `@EnableMethodSecurity`. URL rules guard by path; `@PreAuthorize` guards by business rule and can read the arguments.

| | URL rules | `@PreAuthorize` |
|---|---|---|
| Lives in | `SecurityFilterChain` | A bean's method |
| Based on | Path, HTTP method | Role, arguments |
| Good for | Coarse blocking | Business rules |

**3 points to say:**

1. You must add `@EnableMethodSecurity`.
2. The expression can read arguments: `#id`.
3. Denied: `AccessDeniedException`, a 403.

## 1. What does the code look like?

```java
@Configuration
@EnableMethodSecurity
class MethodSecurityConfig { }

@Service
class AccountService {
    @PreAuthorize("hasRole('ADMIN')")
    public void close(Long id) { }

    @PreAuthorize("#username == authentication.name")
    public Account find(String username) { }
}
```

## 2. When do you use `@PostAuthorize`?

When you need the result to decide:

```java
@PostAuthorize("returnObject.owner == authentication.name")
public Account read(Long id) { }
```

The method still runs to the end before the check, so it only suits reads.

## 3. Which one should you use?

Both. URL rules block early in the filter. `@PreAuthorize` protects the service even when a job or a consumer calls it, with no HTTP involved.

## Follow-up questions

- **What is on by default?** `@PreAuthorize`, `@PostAuthorize`, `@PreFilter`, `@PostFilter`.
- **`hasRole` or `hasAuthority`?** `hasRole('ADMIN')` checks the `ROLE_ADMIN` authority; `hasAuthority` checks the exact string you wrote.
- **Trap:** method security runs on Spring AOP. A `this.close(id)` call inside the same class gets no permission check at all.
