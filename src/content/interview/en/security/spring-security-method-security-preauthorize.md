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

`@PreAuthorize` checks a permission expression before the method runs, and it can read the arguments. URL rules only look at the path and HTTP method.

| | URL rules | `@PreAuthorize` |
|---|---|---|
| Lives in | `SecurityFilterChain` | A bean's method |
| Based on | Path, HTTP method | Role, arguments |
| Good for | Coarse blocking | Business rules |

**3 points to say:**

1. You must add `@EnableMethodSecurity`.
2. The expression can read arguments: `#id`.
3. Denied: `AccessDeniedException`, a 403.

## 1. `@PreAuthorize` compares an argument with the logged-in user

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

`nam` calls `find("lan")`. `nam` is logged in, so the URL rule lets the request through. At `find`, Spring compares `#username`, which is `lan`, with the logged-in name, `nam`. They differ, so it throws `AccessDeniedException` and the method body never runs.

Remove `@EnableMethodSecurity` and the code still compiles and the app still starts, but the other two annotations check nothing.

## 2. `@PostAuthorize` checks the owner after loading the record

For `read(id)` the owner is inside the record, so the check has to wait for the result:

```java
@PostAuthorize("returnObject.owner == authentication.name")
public Account read(Long id) { }
```

By the time access is denied, the method has finished. Keep `@PostAuthorize` on reads, since an email already sent can't be taken back.

## 3. Use both URL rules and `@PreAuthorize`

URL rules do the coarse blocking in the filter, such as `/admin/**` needing the ADMIN role. `@PreAuthorize` sits on services for business rules, and it still applies when a job or a consumer calls in. Nobody is logged in there, so the job has to set an `Authentication` first; without one Spring throws an exception.

## Follow-up questions

- **What is on by default?** `@PreAuthorize`, `@PostAuthorize`, `@PreFilter`, `@PostFilter`.
- **`hasRole` or `hasAuthority`?** `hasRole('ADMIN')` checks the `ROLE_ADMIN` authority; `hasAuthority` checks the exact string you wrote.
- **Trap:** A `this.close(id)` call inside the same class skips the Spring AOP proxy, so a normal user can close accounts too.
