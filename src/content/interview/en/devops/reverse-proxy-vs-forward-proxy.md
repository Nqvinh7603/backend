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

A forward proxy sits on the client side and goes out to the Internet for the client. A reverse proxy sits on the server side and receives requests for the backend. The backend sees only the proxy, so the proxy must pass `X-Forwarded-*` along.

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

## 1. Where forward and reverse proxies sit

An employee opens a website from the office network. The browser sends the request to the company's Squid, and Squid fetches the page from the Internet, so the website sees only Squid's IP. That is a forward proxy; the company uses it to filter sites and control outbound traffic.

On arrival the request first meets the website's Nginx. Nginx decrypts TLS, picks a backend and passes the request in; the user can't tell how many machines are behind it. That is a reverse proxy, a job HAProxy and Envoy also do.

## 2. Passing the original IP and scheme in `X-Forwarded-*`

The backend's connection comes from Nginx, so it takes Nginx for the client, and this hop is usually plain HTTP. Logs, rate limits and redirect links all go wrong from there. Nginx has to pass on the original details:

```nginx
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

In Spring Boot, set `server.forward-headers-strategy=native` so Tomcat reads these headers.

## 3. Reading `X-Forwarded-For` from the right

```text
X-Forwarded-For: 1.2.3.4, 203.0.113.7, 10.0.0.5   // each hop appends the IP it saw
```

`10.0.0.5` is our own load balancer, so skip it. `203.0.113.7` is the first IP that isn't a trusted proxy, and that is the client. `1.2.3.4` was sent by the client itself and could be anything.

## Follow-up questions

- **Reverse proxy or API gateway?** For JWT auth, per-client quotas or per-API request changes, use a gateway.
- **Rate limiting suddenly blocks everyone?** Nginx is counting the IP of the load balancer in front of it. Declare `set_real_ip_from <LB range>` and `real_ip_header X-Forwarded-For`.
- **Trap:** Take the first `X-Forwarded-For` entry as the client IP and anyone can dodge your rate limit by sending a different fake IP each time.
