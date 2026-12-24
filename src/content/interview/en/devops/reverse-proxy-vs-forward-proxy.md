---
status: hidden
title: "How does a reverse proxy differ from a forward proxy? How does a backend behind a proxy get the real client IP and scheme?"
level: junior
access: pro
order: 410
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
  wrong:
    - "The left side is whatever the client sent, so anyone can put a fake IP there."
    - "Behind proxies, the TCP peer address is just the proxy nearest the backend, not the client."
    - "The last entry is the address seen by the proxy nearest the backend; with several layers that is another proxy."
---

## Short answer

A **forward proxy** sits **on the client side**, going out for the client; servers see only the proxy. A **reverse proxy** sits **on the server side**, receiving requests for the backend, so it must send **`X-Forwarded-*`** to it.

```mermaid
flowchart TD
  C["Client"] --> F["Forward proxy<br/>corporate proxy, VPN"]
  F --> I["Internet"]
  I --> R["Reverse proxy<br/>Nginx, Envoy"]
  R -->|"X-Forwarded-For, Proto"| B1["Backend 1"]
  R --> B2["Backend 2"]
```



**3 points to say:**

1. Forward acts for clients, reverse for servers.
2. Missing headers: wrong IP, wrong HTTPS.
3. Read `X-Forwarded-For` from the right.

## 1. How do the two differ?

Like assistants: your assistant (forward) sends letters for you, so recipients don't know who you are; a company receptionist (reverse) receives mail for every department, so senders don't know which office gets it.

| | Forward proxy | Reverse proxy |
|---|---|---|
| Sits on | client side | server side |
| Hides | the client IP | the backend |
| Used for | web filtering, controlling outbound traffic | TLS, load balancing, caching |
| Examples | Squid, a corporate proxy | Nginx, HAProxy, Envoy |

## 2. What if `X-Forwarded-*` is missing?

- Logs and rate limits use **the proxy's IP**, not the client's.
- The app redirects to **`http://`** even though the client used HTTPS.

```nginx
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

## 3. The real client IP through several proxies?

```text
X-Forwarded-For: client, proxy1, proxy2   // each hop appends the IP it saw
```

The first entry **can be sent by the client** itself, so don't trust it. Read **from the right**, skipping IPs of proxies you trust; the first untrusted IP is the client.

## Follow-up questions

- **Reverse proxy or API gateway?** For JWT auth, per-client quotas, per-API request changes, use a gateway.
- **A backend exposed directly that reads this header?** Attackers fake `X-Forwarded-For` to dodge rate limits.
- **Rate limiting suddenly blocks everyone?** Nginx is counting the IP of the load balancer in front of it. Declare `set_real_ip_from <LB range>` and `real_ip_header X-Forwarded-For`.
- **Trap:** "The first `X-Forwarded-For` entry is the client IP." That value can be forged.
