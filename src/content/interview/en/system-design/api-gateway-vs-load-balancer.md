---
title: "How does an API gateway differ from a load balancer, and how do they work together?"
level: mid
access: pro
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
  wrong:
    - "L4 sees only IPs and ports; it cannot read HTTP headers, so it knows nothing of API keys or tokens."
    - "Health checks test whether backend instances are alive; they do not count requests per client."
    - "More instances only add capacity. Clients over their quota or without a token still get through."
---

## Short answer

A **load balancer** **spreads load**: which healthy instance gets the request. An **API gateway** **manages APIs**: who may call, how often, and which service. They **complement** each other.

```mermaid
flowchart TD
  C["Client"] --> LB["Load balancer"]
  LB -->|"spreads load"| GW["API gateway cluster"]
  GW -->|"auth, rate limit, route"| D["LB / service discovery"]
  D --> S["Target service instance"]
```


**3 points to say:**

1. The LB answers "which instance?".
2. The gateway handles auth and per-client rate limits.
3. Usually the LB sits in front of the gateway.

## 1. Where do they differ?

Like an office building: the lift dispatcher (LB) just sends people to working lifts without asking who they are; the receptionist (gateway) checks badges, limits visits and points to the right office.

| | Load balancer | API gateway |
|---|---|---|
| Question | "Which instance?" | "Allowed to call, and where?" |
| Main job | Health checks, spreading load, TLS | Auth, per-client rate limits, API routing |
| Examples | AWS ALB, HAProxy, Nginx | Spring Cloud Gateway, Kong |

## 2. How are they arranged?

```text
Internet → CDN → LB (TLS) → API gateway cluster → order-service, user-service…
```

- The **outer LB** spreads traffic across gateway instances.
- The **gateway** checks tokens, rate limits per API key, routes `/orders/**` → order-service.

## 3. Does a small system need both?

**Not necessarily.** One Nginx with path routing and TLS covers a few services. You need a gateway for **central auth, per-client quotas, external partners**.

## Follow-up questions

- **Where does rate limiting go?** By IP at the LB/CDN; by user or API key at the gateway.
- **Can the gateway replace the LB?** The gateway cluster itself still needs something in front to spread load.
- **Trap:** "The gateway checked the token, so services skip authorization." The gateway knows who called; only the service knows what they may do.
