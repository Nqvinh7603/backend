---
status: hidden
title: "How do you design authentication and authorization for a microservices system?"
level: senior
access: pro
order: 290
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

An IdP (login server) issues short-lived JWTs, and the gateway turns away invalid requests early. Every service still verifies the JWT itself and checks permissions on its own data.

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

## 1. JWT flow from the IdP to the service

The user logs in at an IdP such as Keycloak or Auth0, does MFA there and gets back a short-lived JWT. The IdP publishes its public keys at a JWKS address so anyone can check the signature.

The gateway drops bad or expired tokens and applies rate limits. The `invoice` service verifies the token again, then checks something the gateway can't know: whether invoice 42 belongs to this person.

## 2. Why every service must verify the JWT

An attacker already inside the network has no need to go through the gateway. If `invoice` trusts an `X-User-Id` header, they simply write that header themselves. A JWT they can't sign.

```yaml
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://id.shop.vn/realms/shop
  audiences: orders-api        # tokens issued for other services are rejected
```

This config makes the service check the signature, expiry, `iss` and `aud`. The public keys are cached, so there is no IdP call per request. Each service sets its own `audiences`.

## 3. Passing tokens between services

When `orders` has to call `invoice`, the simplest way is to forward the user's token, provided `aud` includes `invoice`. A token like that works in several places, so a leak does wider damage.

Token exchange is stricter: `orders` swaps it for a new token meant only for `invoice`, with a narrower scope. A background job has no user, so it gets a token through client credentials and acts under the service's own identity.

## Follow-up questions

- **How do you check that invoice 42 belongs to this user?** Put the owner in the query: `WHERE id = ? AND customer_id = ?`. Forgetting this is an IDOR bug.
- **Can you put every permission in the token?** The token bloats, and changes wait until it expires. Keep only coarse roles and scopes.
- **Trap:** Internal services skip the check because the gateway did it, and one compromised pod can read every customer's data.
