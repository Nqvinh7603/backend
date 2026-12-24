---
status: hidden
title: "How do you design authentication and authorization for a microservices system?"
level: senior
access: pro
order: 270
subtopic: communication
tags: [microservices, oauth2, jwt, authorization, zero-trust]
posts: [spring-security-rest-jwt-resource-server, microservices-ranh-gioi-service]
related: [api-gateway-spring-cloud-gateway, resource-server-jwt-validation-checklist, mtls-service-to-service-authentication, idor-object-level-authorization]
quiz:
  question: "The gateway already verified the JWT. The internal `invoice` service gets a request with that JWT asking for invoice 42. What should it do?"
  options:
    - "Trust it, since internal requests already passed the gateway"
    - "Just read `userId` from the token and skip the signature to save CPU"
    - "Verify the signature via JWKS, `iss`, `aud`, and check access to invoice 42"
    - "Call the IdP on every request, since a service cannot verify a JWT itself"
  answer: 2
  why: "Do not trust the internal network: each service verifies the JWT with public keys from JWKS, no IdP call needed. Access to a specific invoice can only be checked by the service that owns that data."
  wrong:
    - "The internal network is no trust boundary: a compromised service can call `invoice` directly, bypassing the gateway."
    - "Without the signature check anyone can forge a token with any `userId`. Verifying with a public key costs very little CPU."
    - "A JWT is signed; a service verifies it locally with the public key from JWKS, cached, without asking the IdP each time."
---

## Short answer

**Centralized authentication, distributed authorization**: an **IdP** (login server) issues **short-lived JWTs**, the gateway rejects early, but **every service still verifies the JWT itself**. Permissions on data are checked by the service that owns that data.

```mermaid
sequenceDiagram
  Client->>IdP: OIDC login
  IdP-->>Client: Short-lived JWT access token
  Client->>Gateway: Request with JWT
  Gateway->>Service: Valid token, forward
  Service->>Service: Verify JWT, check data permission
```

**3 points to say:**

1. Don't trust the internal network.
2. Services verify JWTs via JWKS.
3. Object permissions are checked in the service.

## 1. Who does what?

Like an office building: the guard at the gate checks badges, but each office still checks your badge before opening its filing cabinet.

| Component | Responsibility |
|---|---|
| IdP (Keycloak, Auth0) | login, MFA, issuing tokens, publishing public keys (JWKS) |
| Gateway | reject requests without a valid token, rate limit |
| Each service | verify the token again, check permission on the object |

## 2. Why not just trust the gateway?

- An attacker who takes over one pod can **call services directly**, skipping the gateway.
- An `X-User-Id` header added by the gateway can be forged by anyone on the network.
- Verify with a cached public key; no IdP call needed.

```yaml
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://id.shop.vn/realms/shop
  audiences: orders-api        # tokens issued for other services are rejected
```

## 3. Which token does service-to-service use?

- **Forward the user token**: simple, but `aud` must include the target service.
- **Token exchange**: swap it for a new token only for the target, with a narrower scope.
- **Client credentials**: background jobs with no user; the service uses its own identity.

## Follow-up questions

- **Does invoice 42 belong to this user?** Query with the owner (`WHERE id = ? AND customer_id = ?`) to block IDOR.
- **Put every permission in the token?** Tokens bloat and changes wait for expiry; keep only coarse roles and scopes.
- **Trap:** "The gateway checked the token, so services can skip it." One compromised pod opens the whole system.
