---
title: "How does a reverse proxy differ from a forward proxy? How does a backend behind a proxy get the real client IP and scheme?"
level: junior
access: free
order: 90
tags: [nginx, reverse-proxy, networking]
posts: [reverse-proxy-nginx-routing]
related: [nginx-location-proxy-pass-rules, nginx-upstream-keepalive-buffering-retry]
---

## Short answer

A forward proxy sits on the client side and goes out to the Internet on the client's behalf (corporate proxy, VPN); the server only sees the proxy. A reverse proxy sits on the server side, accepts requests for the backends and forwards them: TLS termination, load balancing, path routing, caching, rate limiting; the client only sees the proxy. Since the backend only sees the proxy's IP, the proxy must pass `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host`.

## Deep dive

### Why X-Forwarded-* matters

Without these headers the backend logs and rate-limits by the proxy's IP, generates `http://` redirects even though the client used HTTPS (causing redirect loops or broken `Secure` cookies), and builds absolute links with the wrong host. In Spring Boot 4.2+: `server.request.header.forwarded.strategy=web-server` (Tomcat's `RemoteIpValve`) or `framework`; before 4.2 it was `server.forward-headers-strategy=native`.

```nginx
proxy_set_header Host              $host;
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

### Getting the client IP through several proxies

`X-Forwarded-For: client, proxy1, proxy2` — each hop appends the IP it saw. The first element is client-supplied, so **do not trust it**. The right approach: read right to left, skipping IPs in your trusted proxy ranges; the first untrusted IP is the client. Nginx: `set_real_ip_from` + `real_ip_recursive on`; Tomcat: `internalProxies`/`trustedProxies`.

### Reverse proxy or API gateway

Nginx is enough for one entry point with TLS, path routing and per-IP rate limiting. Pick an API gateway (Spring Cloud Gateway, Kong, Envoy) when you need per-API logic: JWT validation, per-client quotas, request transformation, dynamic config, per-route observability.

## Tips & follow-ups

- Strong signal: trust forwarded headers only when the request really comes from your proxy; if the backend is directly exposed, attackers can spoof their IP.
- Follow-up: "Is there a standard header?" — `Forwarded` (RFC 7239), though `X-Forwarded-*` is still more common.
- An L4 load balancer does not read HTTP; to preserve the client IP use the PROXY protocol.
- **Common misconception:** the first entry in `X-Forwarded-For` is the client IP; that value can be forged.
