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

A load balancer spreads requests across healthy instances. An API gateway manages API calls: who may call, how often, and which service gets the call. Usually the load balancer sits in front of the gateway cluster.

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

## 1. The load balancer picks an instance, the API gateway checks the caller

A partner calls `GET /orders/42` with an API key. The load balancer gets the request first, uses its health checks to see which instances are up, and forwards it to one of them. It doesn't care whose API key that is.

The gateway takes over and reads the headers. A bad key gets a 401, and a key that has already made 100 calls this minute gets a 429. If all is well, the gateway looks at the path `/orders/**` and routes to `order-service`. AWS ALB and HAProxy are load balancers; Spring Cloud Gateway and Kong are API gateways.

## 2. The load balancer sits in front of the API gateway cluster

```text
Internet → CDN → LB (TLS) → API gateway cluster → order-service, user-service…
```

With a single gateway instance, one crash stops the whole system from taking requests. That's why the gateway runs as several instances with a load balancer in front. Behind it, an internal load balancer or service discovery picks the `order-service` instance.

## 3. A system with a few services may only need Nginx

One Nginx that handles TLS, path routing and load balancing is enough for a few internal services. Add a gateway when you need central authentication, per-client quotas or an API open to partners. The price is one more network hop per request.

## Follow-up questions

- **Where does rate limiting go?** By IP at the CDN or load balancer; by user or API key at the gateway.
- **Can the gateway replace the load balancer?** Not fully, since the gateway cluster itself still needs something in front.
- **Trap:** If services skip authorization because the gateway checked the token, user A can read user B's orders. Only `order-service` knows who owns order 42.
