---
title: "Is hiding the Delete button from normal users enough? How do you protect endpoints by role in Spring Security and see 401 vs 403 with real requests?"
level: junior
access: pro
order: 510
subtopic: authorization
tags: [spring-security, authorization, roles, 401, 403]
posts: [phan-quyen-rbac-sso-va-oauth2, spring-security-rest-jwt-resource-server]
related: [authentication-vs-authorization-401-403, rbac-abac-permission-checks, idor-object-level-authorization]
quiz:
  question: "The frontend hides the Delete product button from normal users. One of them sends `DELETE /api/products/7` with curl and their own token. What is correct?"
  options:
    - "It's blocked, because the frontend hid the button"
    - "It returns 401 because the user isn't logged in"
    - "It returns 200 if the backend trusts the UI"
    - "The backend must check the role itself and return 403"
  answer: 3
  why: "Hiding a button is only UX; anyone can call the API directly. The server knows who the user is (valid token) but they lack the right, so it must block and return 403; 401 is for unauthenticated requests."
  wrong:
    - "curl does not go through the frontend, so a hidden button stops no request."
    - "The user sent their own valid token, so they are authenticated. Lacking permission is 403."
    - "That is the vulnerability, not the correct behaviour: a backend that trusts the UI lets any user delete."
---

## Short answer

Hiding a button is **UI**, not security: anyone can send the request directly. Permissions must be **checked on the server**, for every endpoint.

| Request | Result |
|---|---|
| No token, bad or expired token | 401 Unauthorized |
| USER token on an ADMIN API | 403 Forbidden |
| ADMIN token | 2xx |

**3 points to say:**

1. Every API can be called directly.
2. 401: we don't know who you are; 403: we do, and it's forbidden.
3. Deny by default, open paths one by one.

## 1. How do you configure it?

Like an office building: the receptionist hiding the director's floor button isn't enough; the floor door must check badges itself.

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(HttpMethod.GET, "/api/products/**").permitAll()
            .requestMatchers(HttpMethod.DELETE, "/api/products/**").hasRole("ADMIN")
            .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
        .build();
}
```

To check at a service method: `@EnableMethodSecurity` and `@PreAuthorize("hasRole('ADMIN')")`.

## 2. Try it with real requests

```bash
curl -i -X DELETE localhost:8080/api/products/7                          # 401
curl -i -X DELETE -H "Authorization: Bearer $USER_TOKEN" .../products/7   # 403
curl -i -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" .../products/7  # 204
```

Turn these into `MockMvc` tests with `@WithMockUser(roles = "USER")` so nobody removes the rule by accident.

## Follow-up questions

- **Right role, but editing someone else's order?** That's IDOR: check the record's owner, not just the role.
- **Why does `hasRole("ADMIN")` return 403 for an admin token?** `hasRole` looks for `ROLE_ADMIN`; a JWT gives `SCOPE_...` by default, so map the claim.
- **Trap:** "Hiding routes on the frontend is safe enough." Postman, curl and DevTools still reach the API.
