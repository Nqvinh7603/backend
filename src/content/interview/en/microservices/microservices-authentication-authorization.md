---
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
---

## Short answer

**Centralized authentication, distributed authorization**: an **IdP** handles login via **OIDC** and issues **short-lived JWTs**, the gateway rejects early, but **every service still verifies the JWT itself**. **Data-level** permissions can only be checked by the **service that owns the data**.

```mermaid
sequenceDiagram
  Client->>IdP: Log in via OIDC
  IdP-->>Client: Short-lived JWT access token
  Client->>Gateway: Request with JWT
  Gateway->>Service: Token valid, forward
  Service->>Service: Verify JWT, check data permission
```

**3 points to say:**

1. An **IdP** (Keycloak, Auth0, Cognito) handles login via **OIDC** and issues **short-lived JWTs**; the gateway drops requests without a valid token early.
2. **Each service verifies the JWT itself** (signature via JWKS, `iss`, `aud`) because the internal network isn't trusted; **object-level** permissions are checked by the data owner.
3. Service-to-service calls use **the service's own identity**: client credentials, **token exchange** or **mTLS**.

## 1. Who does what?

| Component | Responsibility |
|---|---|
| IdP | Login, MFA, issuing tokens and rotating signing keys, publishing JWKS |
| Gateway | Checks the token is valid, rate limits, blocks non-public routes |
| Each service | Re-verifies the token, checks scopes and **object-level permissions** |
| Service mesh / mTLS | Authenticates **service to service**, encrypts internal traffic |

## 2. Why doesn't a service simply trust the gateway?

- An attacker inside the network (a compromised pod) can **call the service directly**, bypassing the gateway.
- A header like `X-User-Id` added by the gateway **can be forged by anyone on the network**.
- Verifying a JWT with a cached public key **costs no I/O**; it is almost free.

```yaml
# application.yaml of each service
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://id.shop.vn/realms/shop
  audiences: orders-api        # tokens issued for other services are rejected
```

## 3. Which token does service A send when calling service B?

- **Forward the user's token**: simple, and B knows who is acting; but the token's `aud` must include B too, and the longer it lives the worse a leak is.
- **Token exchange** (RFC 8693): A trades the user's token for a new token **just for B**, with a narrower scope.
- **Client credentials**: background jobs and events with no user; A uses its own identity.
- **mTLS** authenticates the service itself at the connection level and encrypts traffic, usually with certs issued by a service mesh; it complements user tokens rather than replacing them. mTLS vs API keys vs JWT is compared in [How do services authenticate each other](/en/interview/security/mtls-service-to-service-authentication/).

## 4. Where does fine-grained authorization live?

- Scopes/roles: `@PreAuthorize("hasAuthority('SCOPE_orders.read')")` right in the service.
- Object permissions: query with the owner (`WHERE id = ? AND customer_id = ?`), preventing **IDOR**.
- Complex rules shared across services: a policy engine (OPA, OpenFGA) next to the service; **don't** call a home-made "auth-service" on every request.

## Follow-up questions

- **Revoke access immediately?** Short access tokens (5–15 minutes) plus a `jti` denylist for emergencies; see the JWT revocation question.
- **Put every permission in the token?** The token bloats, and permission changes wait for expiry; keep coarse roles/scopes in it and look up details in the service.
- **Trap:** "The gateway checked the token, so inner services needn't." That is the "hard shell, soft centre" model: one compromised pod opens the whole system.

::::deep[Calling another service with client credentials in Spring Boot 4]
```java
@Bean
RestClient inventoryClient(RestClient.Builder builder, OAuth2AuthorizedClientManager manager) {
    var oauth = new OAuth2ClientHttpRequestInterceptor(manager);   // fetches and refreshes tokens
    return builder.baseUrl("http://inventory").requestInterceptor(oauth).build();
}

// application.yaml
// spring.security.oauth2.client.registration.inventory:
//   provider: shop-idp
//   client-id: orders-service
//   client-secret: ${INVENTORY_CLIENT_SECRET}
//   authorization-grant-type: client_credentials
//   scope: inventory.reserve
```

Each request names its registration with `.attributes(clientRegistrationId("inventory"))`. The token is cached until close to expiry, so the IdP is not called on every request. Service B checks `aud`/the `inventory.reserve` scope like any other client.
::::
