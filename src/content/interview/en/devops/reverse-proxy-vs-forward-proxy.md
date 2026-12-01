---
title: "How does a reverse proxy differ from a forward proxy? How does a backend behind a proxy get the real client IP and scheme?"
level: junior
access: free
order: 310
subtopic: proxy
tags: [nginx, reverse-proxy, networking]
posts: [reverse-proxy-nginx-routing]
related: [nginx-in-front-of-spring-boot]
quiz:
  question: "A backend behind several proxies needs the real client IP from `X-Forwarded-For`. How should it be read?"
  options:
    - "Take the leftmost entry, because it is always the client IP"
    - "Read from the right, skip trusted proxy IPs, take the next one"
    - "Use the TCP connection's address, because the header is untrusted"
    - "Take the rightmost entry, because it was written most recently"
  answer: 1
  why: "Each proxy appends to the end, so the right side is written by your proxies, while the first entry comes from the client and can be spoofed. The TCP peer address is just the nearest proxy's IP."
---

## Short answer

A **forward proxy** sits **on the client side** and goes out to the Internet for the client; the server only sees the proxy. A **reverse proxy** sits **on the server side** and receives requests for the backend (TLS, load balancing, cache); the client only sees the proxy, so the proxy must send **`X-Forwarded-*`** to the backend.

```mermaid
flowchart TD
  C["Client"] --> F["Forward proxy<br/>corporate proxy, VPN"]
  F --> I["Internet"]
  I --> R["Reverse proxy<br/>Nginx, Envoy"]
  R -->|"X-Forwarded-For, Proto"| B1["Backend 1"]
  R --> B2["Backend 2"]
```

**3 points to say:**

1. A **forward proxy acts for the client** (hides client IP, controls egress); a **reverse proxy acts for the server** (hides backends, TLS, load balancing).
2. Without **`X-Forwarded-*`**: the backend logs the wrong IP, redirects to `http://`, builds links with the wrong host.
3. Read `X-Forwarded-For` **from the right**, skipping trusted proxies; the first entry **can be spoofed**. Need per-API logic → **API gateway**.

## 1. What breaks without X-Forwarded-*?

- Logs and rate limits key on **the proxy's IP**, not the client's.
- Redirects come out as **`http://`** even though the client uses HTTPS: redirect loops, broken `Secure` cookies.
- Absolute links get **the wrong host**.

```nginx
proxy_set_header Host              $host;
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

Spring Boot **4.2+**: `server.request.header.forwarded.strategy=web-server` (using Tomcat's `RemoteIpValve`) or `framework`; before 4.2 it's `server.forward-headers-strategy=native`.

## 2. Getting the real client IP through several proxies?

```text
X-Forwarded-For: client, proxy1, proxy2   // each layer appends the IP it saw
```

- The first entry **can be sent by the client itself** → **don't trust it**.
- Read **right to left**, skipping IPs in your trusted proxy ranges; the first untrusted IP is the client.
- Nginx: `set_real_ip_from` + `real_ip_recursive on`; Tomcat: `internalProxies`/`trustedProxies`.

## 3. Reverse proxy or API gateway?

| | Reverse proxy (Nginx) | API gateway (Spring Cloud Gateway, Kong, Envoy) |
|---|---|---|
| Enough when | One entry point, TLS, path routing, per-IP rate limits | You need per-API logic |
| Adds | | JWT validation, per-client quotas, request transforms, dynamic config, per-route observability |

## Follow-up questions

- **A more standard header?** `Forwarded` (RFC 7239), though `X-Forwarded-*` is still more common.
- **How does an L4 load balancer keep the client IP?** L4 doesn't read HTTP; use the **PROXY protocol**.
- **Trap:** "The first entry in `X-Forwarded-For` is the client IP." That value can be forged.

::::deep[Trust forwarded headers only from your own proxies]
Enabling forwarded-header handling on a backend **exposed directly to the Internet** invites spoofing: an attacker sends `X-Forwarded-For: 1.2.3.4` to dodge rate limits, or `X-Forwarded-Proto: https` to pass HTTPS checks. Backends should accept traffic only from the proxy (network policies, security groups), with an explicit list of trusted proxies.
::::

::::deep[The two kinds of proxy side by side]
| Criterion | Forward proxy | Reverse proxy |
|---|---|---|
| Sits on the side of | The client | The server |
| Configured by | Users, corporate IT | The service's operations team |
| Does the client know | Yes, it must be configured | No, it thinks it's talking to the server |
| Hides | The client's IP | The backend's IPs and layout |
| Used for | Web filtering, egress control, anonymity, VPN | TLS termination, load balancing, caching, compression, WAF |
| Examples | Squid, corporate proxies, in-cluster egress proxies | Nginx, HAProxy, Envoy, Cloudflare |

Backends often need a **forward proxy for outbound traffic** too: every call to third-party APIs goes through an egress proxy, giving a fixed IP partners can whitelist and blocking calls to unknown domains.
::::
