---
title: "How do you configure a SecurityFilterChain to open public endpoints and lock the rest?"
level: junior
access: pro
order: 410
subtopic: spring-security-oauth
tags: [spring-security, securityfilterchain, authorization]
posts: [spring-security-rest-jwt-resource-server]
related: [authentication-vs-authorization-401-403, spring-security-filter-chain-jwt-filter, protect-endpoints-server-side-roles]
quiz:
  question: "Rules are declared in this order: `requestMatchers(\"/api/**\").permitAll()`, then `requestMatchers(\"/api/admin/**\").hasRole(\"ADMIN\")`. An anonymous user calls `/api/admin/users`. What happens?"
  options:
    - "Blocked: the more specific rule always wins"
    - "Allowed: the first matching rule is `permitAll()`"
    - "Blocked: `hasRole` is always checked before `permitAll`"
    - "The app fails at startup because the rules overlap"
  answer: 1
  why: "Spring Security checks rules in the order they are declared and applies only the first match. `/api/**` matches first, so the request passes and the admin rule after it is never checked."
  wrong:
    - "There is no most-specific-wins rule. Declaration order decides."
    - "The kind of rule gives no priority; only its position does."
    - "Overlapping patterns are valid. This is an ordering bug, not a startup error."
---

## Short answer

Declare a `SecurityFilterChain` bean. Inside `authorizeHttpRequests`, each `requestMatchers(...)` is one rule. Rules are checked in order and **the first match wins**, so `anyRequest()` always goes last.

| Rule | Meaning |
|---|---|
| `permitAll()` | Anyone gets in |
| `authenticated()` | Must be logged in |
| `hasRole("ADMIN")` | Needs the `ROLE_ADMIN` authority |
| `denyAll()` | Block everyone |

**3 points to say:**

1. Specific rules first, broad rules last.
2. End with `anyRequest()`.
3. `hasRole` adds the `ROLE_` prefix itself.

## 1. What does the code look like?

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(auth -> auth
        .requestMatchers("/login", "/signup").permitAll()
        .requestMatchers("/admin/**").hasRole("ADMIN")
        .anyRequest().authenticated());
    return http.build();
}
```

## 2. How does `hasRole` differ from `hasAuthority`?

`hasRole("ADMIN")` is a shortcut for `hasAuthority("ROLE_ADMIN")`. Use `hasAuthority` for fine-grained permissions such as `order:read`.

## 3. Why end with `anyRequest()`?

A new endpoint with no rule of its own stays locked. The rule list becomes an allow list.

## Follow-up questions

- **What if you configure nothing?** By default Spring Security requires every request to be authenticated.
- **401 versus 403?** 401: not logged in. 403: logged in but lacking permission.
- **Trap:** putting `/api/**` `permitAll()` before `/api/admin/**`. The first rule matches first, so the admin pages are open to everyone.
