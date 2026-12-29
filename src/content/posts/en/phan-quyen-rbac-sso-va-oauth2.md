---
title: "Authorization, SSO and OAuth2: from RBAC to OpenID Connect"
description: "A customer changes one number in the URL and reads someone else's booking, even though the API checks permissions. From there we cover ownership checks, roles and permissions, stale rights inside a token, then SSO and OpenID Connect when the company adds another app."
date: 2026-11-18
area: security
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [rbac, permission-based-access, sso, oauth2, openid-connect]
---

> **Backend security** series: [1. Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so) · [2. Storing passwords and encrypting personal data](/en/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10) · [4. Authentication: sessions, cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt) · **5. Authorization, SSO and OAuth2**

:::summary
Being allowed to read bookings doesn't mean being allowed to read every booking, so the owner condition belongs in the query itself. Code asks for permissions, and which role has which permission is kept in the database where it is easy to change. With several apps, hand login over to an identity provider that speaks OpenID Connect, and don't share a cookie on the parent domain.
:::

::::sheet
### RBAC and the limits of roles in code
**RBAC** (role-based access control) assigns roles to users, and code states which role may call which API. It is simple but hard to change.

- OPERATOR and SUPPORT differ by one right.
- The number of roles grows, with `OPERATOR_HN`, `OPERATOR_READONLY`…
- Changing access means editing `@PreAuthorize` and redeploying.

### Check permissions in code, store roles in the database
A permission is a resource plus an action (`flights:create`), and a role is a set of permissions. Code only checks permissions, while roles are data you can change at runtime.

```mermaid
flowchart TD
  U["User"] -->|"role_binding"| R["Role: OPERATOR"]
  R -->|"permission_binding"| P1["flights:create"]
  R --> P2["flights:read"]
  C["@PreAuthorize hasAuthority"] --> P1
```

### IDOR from a missing ownership check
`bookings:read` lets you read bookings but doesn't say whose. An API that checks only the permission has an **IDOR** bug, and changing the id in the URL exposes someone else's data.

```java
@PreAuthorize("hasAuthority('bookings:read')")
BookingDto get(long id, Jwt jwt) {
  return bookings
    .findByIdAndOwnerId(id, userId(jwt))
    .map(BookingDto::from)
    .orElseThrow(() -> notFound()); // 404
}
```

### Permissions in the JWT or looked up per request
Permissions in the token save a DB call, but a removed right stays until the token expires. Combine both approaches.

| Approach | Gain | Cost |
| --- | --- | --- |
| Permissions in token | No DB call | Big token, rights update late |
| Look up per request | Near-instant revocation | One more lookup |
| Combined | 5–15 min tokens, re-check sensitive actions | More moving parts |

### SSO with an identity provider, OAuth2 and OpenID Connect
A parent-domain cookie works only within one domain and trusts every subdomain. The standard answer is an **identity provider** (IdP) that holds the shared session, and apps use it through **OpenID Connect**.

| | Access token | ID token |
| --- | --- | --- |
| Meant for | API (resource server) | Client (app) |
| Answers | What you may do | Who you are |
| Format | JWT or opaque | Always JWT |

### Remember
- 401 means we don't know who you are; 403 means you lack the right.
- Use authorization code + PKCE for every user-facing client.
- Use client credentials for service-to-service calls.
- Implicit and password grants are gone (RFC 9700, OAuth 2.1; Spring Security 7 removed the password grant).
### Interview points
- Why check permissions, not roles? → Permissions rarely change; roles change at runtime.
- How do OAuth2 and OIDC differ? → OAuth2 delegates access, OIDC authenticates with an ID token.
- Why does the code flow need PKCE? → An intercepted code is useless without the verifier.
### Common mistakes
- Checking the permission but not ownership, which is an IDOR.
- Using an access token as proof of login, which allows account takeover.
- Putting tokens in a parent-domain cookie, so one hijacked subdomain exposes sessions.
::::

The booking API does check permissions: `hasAuthority('bookings:read')`, and only then `findById(id)`. A customer looking at their own booking at `/bookings/1042` gets curious, changes it to `/bookings/1043`, and sees someone else's. That evening a script walks through all the numbers. By morning, 38,000 bookings have leaked.

## IDOR: the API checks the permission but not ownership

`bookings:read` says this person may read bookings. It says nothing about who owns booking 1043. This bug is called IDOR (insecure direct object reference) and belongs to Broken Access Control, the group at the top of the OWASP Top 10. It is hard to spot, because the code clearly has a line that checks a permission.

```mermaid
flowchart LR
  A["Who are you: token"] --> P["What may you do: permission"]
  P --> O["On which object: owner, tenant"]
  O --> D["Data"]
```

The third box is what that API left out. I put it right in the query, in the lower method here:

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http
        .authorizeHttpRequests(a -> a
            .requestMatchers(HttpMethod.POST, "/flights").hasAuthority("SCOPE_flights:create")
            .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())) // scope -> SCOPE_*
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .build();
}

@GetMapping("/bookings/{id}")
@PreAuthorize("hasAuthority('SCOPE_bookings:read')")   // needs @EnableMethodSecurity
BookingDto get(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
    return bookings.findByIdAndOwnerId(id, Long.parseLong(jwt.getSubject())) // ownership in the query
        .map(BookingDto::from)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
}
```

Someone else's booking returns 404, exactly like one that doesn't exist. A 403 would confirm that booking 1043 is real. If several companies share the system, filter by `tenant_id` as well, and let Hibernate do it for you with `@TenantId`, because forgetting it in one query exposes a whole company's data.

Switching the id to a UUID makes guessing harder, but ids still get out through shared links and logs. So a UUID is only an extra layer, and you still have to check ownership.

## RBAC with permissions in code and roles in the database

Most projects start with `hasRole('OPERATOR')` written in the code. Then support staff arrive, almost the same as OPERATOR except that they may cancel bookings. So you add a role, change annotations and deploy. A few years later there are `OPERATOR_HN` and `OPERATOR_READONLY`, and nobody dares to delete any of them.

Let the code ask for a permission such as `flights:create`, and make a role just a group of permissions in the database. Letting SUPPORT cancel bookings is now one `INSERT`. An internal app with two or three roles that rarely change can check roles directly. When rules start to depend on attributes, like "the Hanoi branch may only edit flights from Hanoi", it is time to think about a separate policy engine such as OPA or Cedar.

Also remember the prefixes. `hasRole('ADMIN')` looks for the string `ROLE_ADMIN`, `hasAuthority('ADMIN')` looks for exactly `ADMIN`, and Spring turns the `scope` claim of a token into `SCOPE_...`, as in the code above.

## Permissions in a JWT stay valid until the token expires

With permissions inside the JWT, the API doesn't have to ask the database. In return, a token that is already out keeps its old rights until it expires. I keep access tokens at 5 to 15 minutes, and for sensitive actions such as refunds I look the permission up again at that moment. Exercise 2 is what happens when tokens live for 24 hours.

## SSO for several apps with an identity provider and OpenID Connect

The company builds an admin site and wants one login for both (single sign-on, SSO). The fastest way is a cookie with `Domain=domain.com` that every subdomain can read. It works, but every subdomain receives the cookie, including the marketing page an agency built and the domain name that still points at a cancelled service. If just one subdomain is taken over, everybody's session can be exposed. Add an app on another domain and you start again from zero.

I would give login a place of its own, called an identity provider (IdP), such as Keycloak or Entra ID. It keeps the passwords, MFA and the shared session, and each app has its own cookie. The price is one more system to run, so with only one app you don't need it yet.

Apps talk to the IdP with OpenID Connect, which is built on OAuth2. The two names get mixed up because each gives you a kind of token. OAuth2 issues an access token, which tells an API what the app may do on your behalf. OpenID Connect adds an ID token, which tells the app who you are. For login, check the ID token (`iss`, `aud`, `exp`, `nonce`). If you accept an access token as proof of login, a token issued to some other app can log in to yours as well.

For apps where people log in, use the authorization code flow with PKCE. At the start the app sends the hash of a random string, and when it exchanges the code for a token it has to show the original string. Someone who intercepts the code doesn't have it. A tutorial that still uses the implicit or password grant is out of date, and Spring Security 7 has removed the password grant completely.

## Exercises

### Exercise 1: Review the authorization of a cancel-booking endpoint

The requirement is that only ADMIN or the booking's owner may cancel. The project has a converter that turns the `roles` claim into authorities without a prefix (`ADMIN`). Find the bugs, think of tests, then fix it.

```java
@DeleteMapping("/bookings/{id}")
@PreAuthorize("hasRole('ADMIN') or hasAuthority('SCOPE_bookings:cancel')")
void cancel(@PathVariable long id) {
    Booking b = bookings.findById(id).orElseThrow(NotFound::new);
    b.cancel();
    bookings.save(b);
}
```

::::deep[Solution to Exercise 1]
Any customer with `bookings:cancel` can cancel anyone's booking, because `findById(id)` doesn't filter by owner. Change it to `findByIdAndOwnerId(id, userId(jwt))` and return 404 when nothing is found.

Real admins, on the other hand, always get a 403: `hasRole('ADMIN')` looks for `ROLE_ADMIN` while the converter produces `ADMIN`. Use `hasAuthority('ADMIN')`, or let the converter add `ROLE_`.

An admin cancelling someone else's booking should be a separate branch that checks the admin right first and writes an audit log.

Four tests: A cancels B's booking and gets 404, an admin cancels any booking and gets 204, a customer without the scope gets 403, and no token gets 401.
::::

### Exercise 2: An account can still call the API after losing its role

An operations employee leaves at 9:00, and an admin removes the role in the database at 9:05. The audit log shows that account calling `POST /flights` successfully at 11:40. Access tokens live 24 hours and carry a `scope` claim, and the API only checks the signature and `exp`. Why did this happen, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
A token issued before 9:05 still says `flights:create` and is valid until the next day. The API doesn't ask anyone, so it can't know the role was removed.

In the first 15 minutes, put the account's `sub` on a blocklist that the API checks. If there is no such list, rotate the signing key and accept that everyone has to log in again. Cancel the refresh tokens and the session at the IdP, then go through the audit log from 9:00.

The real fix is access tokens of 5 to 15 minutes, current permissions re-read at every refresh, and sensitive actions that check permissions on the spot. The leaving process also needs a step that calls the IdP's revoke API, so it doesn't depend on someone remembering.
::::

## Useful phrases for interviews

- "Authentication tells us who you are; authorization decides what you can do, and to which data."
- "Our code checks permissions, never role names, so access changes are data changes rather than deploys."
- "A permission says you may read bookings; an ownership check says you may read *this* booking."
- "Putting permissions in the token trades revocation speed for fewer lookups."
- "Sharing a cookie on the parent domain puts every subdomain inside the trust boundary."
- "OAuth is delegation; OpenID Connect adds authentication with the ID token."
- "Every client uses the authorization code flow with PKCE; OAuth 2.1 makes that mandatory."
- "Logout in SSO has to end the IdP session too, ideally with back-channel logout."
- "We return 401 when we don't know who you are and 403 when we do but you lack the permission."
- "Short-lived access tokens keep the revocation window small."
