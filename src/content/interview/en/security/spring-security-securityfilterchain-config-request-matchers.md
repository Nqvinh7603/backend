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

Declare a `SecurityFilterChain` bean where each `requestMatchers(...)` is one rule. Spring reads them top to bottom and stops at the first one that matches.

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

## 1. `requestMatchers` are checked top down and stop at the first match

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

`/admin/users` misses the first line and matches the second, so Spring asks for the ADMIN role and reads no further. `/orders` misses both, falls to `anyRequest()` and only needs a login. Try putting `/**` with `permitAll()` at the top: every request matches there and the rules below are never checked.

## 2. Endpoints without a rule fall to `anyRequest()`

Next week someone adds `/reports` and forgets the security config. Thanks to `anyRequest().authenticated()`, anonymous visitors still can't get in. Anyone with an account can, though, so a sensitive system should use `anyRequest().denyAll()`: an endpoint without a rule stays shut, and the first test run shows it.

## 3. `hasRole("ADMIN")` returns 403 because the `ROLE_` prefix is missing

`hasRole("ADMIN")` looks for an authority named `ROLE_ADMIN`, while you loaded the plain string `ADMIN` from the DB, so the two don't match. Add the prefix when loading, or change the rule to `hasAuthority("ADMIN")`. Fine-grained permissions such as `order:read` use `hasAuthority` as well.

## Follow-up questions

- **What if you configure nothing?** By default Spring Security requires every request to be authenticated.
- **401 versus 403?** 401: not logged in. 403: logged in but lacking permission.
- **Trap:** Putting `/api/**` `permitAll()` above `/api/admin/**` opens the admin pages to everyone, and the app still starts normally.
