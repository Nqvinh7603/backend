---
title: "How does an API gateway differ from a load balancer, and how do they work together?"
level: mid
access: free
order: 230
subtopic: building-blocks
tags: [api-gateway, load-balancer, architecture]
posts: [spring-cloud-config-discovery-gateway, reverse-proxy-nginx-routing]
related: [api-gateway-spring-cloud-gateway, load-balancer-how-it-works, reverse-proxy-vs-forward-proxy]
quiz:
  question: "You must cap each API key at 100 requests/minute and block requests without a token. Which component does this?"
  options:
    - "The API gateway: authentication and per-client rate limits are its job"
    - "An L4 load balancer, because it sits outermost and sees every request"
    - "The load balancer, using health checks to drop clients that call too much"
    - "Nothing: add instances and rate limiting is no longer needed"
  answer: 0
  why: "A load balancer only answers which instance gets the request; it does not understand tokens or clients. Authentication and per-client rate limits are the API-management job of a gateway, and health checks only test instances."
---

## Short answer

A **load balancer** handles **load distribution**: which healthy instance gets this request. An **API gateway** handles **API management**: who may call, how often, and which service to route to. The two are **complementary**, not substitutes.

```mermaid
flowchart TD
  C["Client"] --> LB["Load balancer"]
  LB -->|"spreads load"| GW["API gateway cluster"]
  GW -->|"auth, rate limit, route"| D["LB / service discovery"]
  D --> S["Target service instance"]
```

**3 points to say:**

1. **LB** (L4 or L7): health checks, balancing algorithm, TLS; no business knowledge, it only answers "which instance?".
2. **Gateway** (L7): authentication, **per-client rate limits**, API routing, transformation, response aggregation.
3. Usually **LB in front, gateway behind**; the gateway still needs an **LB/discovery** to pick instances. Small systems: one reverse proxy can be enough.

## 1. Where do they differ?

| Criterion | Load balancer | API gateway |
|---|---|---|
| Question it answers | "Which instance?" | "May this be called, and where to?" |
| Layer | L4 or L7 | L7, API-aware |
| Main jobs | Health checks, balancing algorithms, TLS | Authentication, per-client rate limits, API routing, transformation, aggregation |
| Business awareness | None | Partial (routes, quotas, versions) |
| Examples | AWS ALB/NLB, HAProxy, Nginx | Spring Cloud Gateway, Kong, AWS API Gateway, Apigee |

## 2. How are they arranged in practice?

```text
Internet → CDN/WAF → LB (L4/L7, TLS) → API gateway fleet
        → (discovery + internal LB) → order-service, user-service…
```

- **The outermost LB** takes raw traffic, terminates TLS, spreads it over gateway instances.
- **The gateway** checks tokens, rate-limits per user/API key, adds `X-User-Id`, routes `/orders/**` → order-service.
- Inside, picking an order-service pod is done by a **Kubernetes Service** or client-side LB.

## 3. Does a small system need both?

- **Not necessarily**. One Nginx or ALB with path routing, TLS and per-IP rate limits is enough for a few services.
- You need a gateway for **central authentication, per-client quotas, multiple API versions, external partners**.
- The line is blurring: ALB can do OIDC authentication, Envoy/Kong act as both LB and gateway. Choose by **the jobs you need done**, not product names.

## Follow-up questions

- **Can a gateway replace the LB?** A gateway can balance load to the services behind it, but the gateway fleet itself still needs something in front to spread load over it.
- **Where does rate limiting go?** Raw per-IP limits at the LB/CDN; per user, API key or plan at the gateway.
- **Trap:** "Once the gateway checks the token, services can skip authorisation." The gateway knows **who** is calling; only the service knows what that person **may do** with specific data.

::::deep[An easy picture: an office building]
The load balancer is the **lift dispatcher**: it just spreads people over working lifts and never asks who you are. The API gateway is **reception plus security**: it checks your badge, limits how often you enter, sends you to the right room, and sometimes collects papers from several rooms for you. A busy building needs both, and reception needs several staff, with someone dispatching people to each desk.
::::
