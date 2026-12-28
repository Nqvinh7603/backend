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

No. Hiding a button only changes the UI, while the API still accepts requests sent directly. The server has to check permissions on every endpoint.

| Request | Result |
|---|---|
| No token, bad or expired token | 401 Unauthorized |
| USER token on an ADMIN API | 403 Forbidden |
| ADMIN token | 2xx |

**3 points to say:**

1. Every API can be called directly.
2. 401: we don't know who you are; 403: we do, and it's forbidden.
3. Deny by default, open paths one by one.

## 1. Set the role per endpoint in `SecurityFilterChain`

Open DevTools, copy one of your own requests as curl, change it to `DELETE /api/products/7`, and a normal user is calling the delete API. So the rule has to live in the backend:

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf.disable())   // Bearer tokens only, no cookies
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(HttpMethod.GET, "/api/products/**").permitAll()
            .requestMatchers(HttpMethod.DELETE, "/api/products/**").hasRole("ADMIN")
            .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
        .build();
}
```

Spring reads the rules from top to bottom and stops at the first match. The final `anyRequest()` keeps a newly added endpoint from being open by accident. To check at a service method, turn on `@EnableMethodSecurity` and use `@PreAuthorize("hasRole('ADMIN')")`.

## 2. Send three requests to see 401, 403 and 204

```bash
curl -i -X DELETE localhost:8080/api/products/7                          # 401
curl -i -X DELETE -H "Authorization: Bearer $USER_TOKEN" .../products/7   # 403
curl -i -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" .../products/7  # 204
```

The last line gives 204 once the role in the token is mapped to `ROLE_ADMIN`. Then turn these into `MockMvc` tests with `@WithMockUser(roles = "USER")`, so a test fails if someone removes the rule by mistake.

## Follow-up questions

- **Right role, but editing someone else's order?** That's IDOR; you also have to check who owns the record.
- **Why does `hasRole("ADMIN")` return 403 for an admin token?** `hasRole` looks for `ROLE_ADMIN`, while a JWT gives `SCOPE_...` by default. Map the role claim with a `JwtAuthenticationConverter`.
- **Trap:** Guarding the `/admin` route in React and skipping the backend. Someone using Postman never loads the React page, and the delete still runs.
