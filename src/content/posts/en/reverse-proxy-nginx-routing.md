---
title: "Reverse proxying with Nginx: path-based routing and X-Forwarded headers"
description: "Build an Nginx reverse proxy that routes /, /api and /blog to three services with Docker Compose and test every request: how location picks a block, the trailing-slash rule of proxy_pass, X-Forwarded headers and when to trust them, and production settings such as timeouts, keepalive, buffering and retries."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [nginx, reverse-proxy, proxy-pass, x-forwarded-for, path-routing]
---

:::summary
```mermaid
flowchart LR
  C["Client"] --> P["Nginx :80"]
  P -- "/" --> FE["Frontend :8000"]
  P -- "/api/..." --> BE["Backend :8080"]
  P -- "/blog/... (prefix stripped)" --> BL["Blog :9000"]
```

- A reverse proxy sits on the server side: clients see one address, the proxy routes by path.
- `location`: an `=` match stops immediately; the longest prefix is remembered, but a regex beats it unless the prefix has `^~`.
- `proxy_pass` without a URI passes the path unchanged; with a URI (even just `/`) the matched location part is replaced.
- A `proxy_set_header` in a child location drops every header declared at `server` level.
- Trap number one: taking the first `X-Forwarded-For` entry as the client IP; read it from the right.

**Read on if:** you're putting Nginx in front of a few services, or your backend receives the path `//orders`.
:::

::::sheet
### What a reverse proxy is
A **reverse proxy** sits on the server side: clients see one address, and the proxy reads the path and forwards to the right service. A forward proxy sits on the client side.

```mermaid
flowchart TD
  C["Client"] --> P["Nginx :80"]
  P -->|"/api/..."| BE["Backend :8080"]
  P -->|"/blog/, /content/"| BL["Blog :9000"]
  P -->|"everything else"| FE["Frontend :8000"]
```

### Which location Nginx picks
It remembers the **longest matching prefix**, but a **regex** (checked in file order) beats it unless the prefix has `^~`. An exact `=` match stops at once.

| Directive | Meaning |
| --- | --- |
| `location = /healthz` | Only `/healthz` exactly |
| `location ^~ /static/` | Prefix that beats regexes |
| `location ~* \.(png)$` | Regex, checked in order |
| `location /api/` | Plain prefix |

### proxy_pass keeps or strips the path
Without a URI the path goes through **unchanged**; with a URI (even just `/`) the part matching the location is **replaced**. Location and URI must both have, or both lack, the trailing slash.

| location → proxy_pass | Backend receives |
| --- | --- |
| `/api/` → `http://backend` | `/api/orders` |
| `/blog/` → `http://blog:9000/` | `/posts/1` |
| `/api` → `http://be:8080/` | `//orders`, `/apiv2` becomes `/v2` |

### How far to trust X-Forwarded-For
The proxy **appends** the IP it sees to whatever the client sent. The first entry is self-declared by the client, so read **from the right**, skipping your own proxies.

```text
Client sends:     X-Forwarded-For: 6.6.6.6
Backend receives: 6.6.6.6, 172.22.0.1
Real IP:          172.22.0.1 (right to left)
Nginx:            set_real_ip_from + real_ip_recursive
Spring:           forwarded.strategy=web-server
```

### Defaults to change for production
Nginx defaults suit static sites, not always APIs.

- Keepalive before nginx 1.29.7 needs three lines: `keepalive`, HTTP 1.1, `Connection ""`.
- SSE: `proxy_buffering off`, or clients get one big chunk.
- Don't retry POST; cap the number of retries.
- Upstream DNS resolves once at start: 502 after a redeploy.

### Remember
- `location /api` without a trailing slash also matches `/apiv2`.
- `proxy_set_header` in a child location drops all `server` headers.
- Missing forwarded headers: the app behind TLS builds `http://` links.
- APIs usually keep the prefix; stripping it breaks redirects.
### Interview points
- Reverse vs forward proxy? → Reverse sits server side, forward sits client side.
- How to get the real client IP? → Read XFF from the right, skip your proxies.
- SSE events arrive in chunks? → `proxy_buffering` is on by default; disable it there.
### Common mistakes
- Trusting the first `X-Forwarded-For` entry: anyone can fake an IP, dodge rate limits.
- A `.png` regex stealing requests from `location /api/`.
- Enabling `non_idempotent` retries: an order can be created twice.
::::

## 1. The problem

The config says `location /api { proxy_pass http://be:8080/; }`. The backend gets `//orders` for `/api/orders`, and `/apiv2` reaches the backend as `/v2`. IP rate limiting reads the first `X-Forwarded-For` entry, so a client sending `X-Forwarded-For: 6.6.6.6` gets around the limit.

## 2. Key idea

A reverse proxy is **a building receptionist**: visitors know one door, the receptionist reads the room name (path) and takes them to the right floor, and only trusts "where this visitor came from" notes written by the receptionist. A **forward proxy** sits on the client side; a **load balancer** is a reverse proxy spreading load across copies of one service; an **API gateway** adds token auth and per-client quotas.

**Which `location` wins?** Nginx remembers the **longest matching prefix** (declaration order doesn't matter); an exact `location = /path` match stops immediately; a prefix with `^~` skips regexes; otherwise **the first matching regex in file order** beats the prefix. Prefixes compare characters: `location /api` also matches `/apiv2`, so write `location /api/`.

**What does `proxy_pass` do to the path?**

| location | proxy_pass | Request | Backend receives |
| --- | --- | --- | --- |
| `/api/` | `http://backend` (no URI) | `/api/orders` | `/api/orders` |
| `/blog/` | `http://blog:9000/` | `/blog/posts/1` | `/posts/1` |
| `/api` | `http://be:8080/` | `/api/orders` | `//orders` |
| `/api` | `http://be:8080/` | `/apiv2` | `/v2` |

The location and the `proxy_pass` URI must **both have** or **both lack** a trailing `/`.

### 2.1 Headers and whom to trust

Behind a proxy the backend loses the client IP, Host and scheme. Nginx sets `Host $host`, `X-Real-IP $remote_addr`, `X-Forwarded-For $proxy_add_x_forwarded_for` (appending, not replacing) and `X-Forwarded-Proto $scheme`. Anyone can forge the first `X-Forwarded-For` entry: trust **the first IP from the right** that isn't one of your proxies.

| Setup | Use when | Don't use when |
| --- | --- | --- |
| Nginx (Caddy, HAProxy) | one entry point, path/host routing, TLS, per-IP rate limits | you need JWT checks, per-API-key quotas, route changes without reloads |
| API gateway (Kong, APISIX, Spring Cloud Gateway) | many teams, external clients needing auth and quotas | static routing is enough: one more system to run |
| Stripping prefixes at the proxy | services that don't know their prefix | services that generate their own links and redirects: the prefix gets lost |

## 3. Sample configuration

```nginx
upstream backend { server be:8080; keepalive 32; }

server {
    absolute_redirect off;                         # automatic redirects keep the port behind port mapping
    include /etc/nginx/proxy_headers.conf;         # Host, X-Real-IP, X-Forwarded-For/-Proto, X-Request-Id
    location ^~ /api/ {                            # ^~: no regex can steal these requests
        proxy_pass http://backend;                 # no URI: /api/... passes unchanged
        proxy_http_version 1.1;
        proxy_set_header Connection "";            # three lines needed before nginx 1.29.7
        proxy_connect_timeout 2s; proxy_read_timeout 30s;
        include /etc/nginx/proxy_headers.conf;     # this location sets its own headers: include again
    }
    location /blog/ { proxy_pass http://blog:9000/; }   # strips the prefix; inherits server headers
    location / { proxy_pass http://fe:8000; }
}
```

`proxy_set_header` is only inherited when the current level has **none** of its own; add one line in a child location and every `server`-level header is gone.

::::deep[Dangerous production defaults and the Spring Boot side]
| Setting | Default | Problem | Do this |
| --- | --- | --- | --- |
| Timeouts | connect, read, send 60s | read is measured between two reads: a trickle keeps the connection forever | connect 1–2s, read per SLA |
| Upstream keepalive | off before 1.29.7 (HTTP/1.0 to upstreams); on since 1.29.7 | a new TCP connection per request, ports exhausted by `TIME_WAIT` | on older versions: `keepalive` + HTTP/1.1 + `Connection ""` |
| Buffering | `proxy_buffering on` | breaks SSE and streaming | `proxy_buffering off;` for that location |
| Retries | no retries for `POST`, `PATCH` | enabling `non_idempotent` can create orders twice | keep the default |
| Body size | `client_max_body_size 1m` | a 3 MB upload gets `413`, backend logs stay empty | set it per location |
| Upstream DNS | resolved once when the config is read | 502 when a container gets a new IP | `resolver` + a variable in `proxy_pass` |

- **realip**: `set_real_ip_from 172.16.0.0/12; real_ip_header X-Forwarded-For; real_ip_recursive on;` skips every trusted IP from the right.
- **Spring Boot** must read the headers for `getRemoteAddr()`, `getScheme()` and redirects to be right: `server.forward-headers-strategy=native` (renamed in Boot 4.2 to `server.request.header.forwarded.strategy=web-server`), with `server.tomcat.remoteip.internal-proxies` matching the proxy's IP range. Without it, an app behind TLS termination builds `http://` links and wrong OAuth2 redirect URIs.
::::

## 4. Working with AI

**Delegate to AI:** Nginx config from a route table, a compose lab to try it, `curl` checks for every path.

**Check yourself:**

- [ ] Location and `proxy_pass` both have or both lack the trailing `/`; no `location /api` without `/`.
- [ ] Locations with their own `proxy_set_header` include the shared headers again.
- [ ] The client IP comes from realip or right-to-left parsing, never the first `X-Forwarded-For` entry.
- [ ] Keepalive has all three lines; SSE has buffering off; no retries for `POST`.
- [ ] `nginx -t` runs in CI.

## 5. Exercises

### Exercise 1: Read the config, predict the outcome

```nginx
location /static/ { root /var/www; }
location ~* \.(png|jpg)$ { root /var/cdn; }
location /api { proxy_pass http://be:8080/; }
```

Where do `GET /static/logo.png` and `GET /api/v2/products` go? AI says "static is read from `/var/www`, the API gets `/api/v2/products`". Right?

::::deep[Solution to Exercise 1]
- `/static/logo.png` matches the `/static/` prefix, but the `\.png$` regex also matches and **the regex wins**: it's read from `/var/cdn/static/logo.png`. Fix with `location ^~ /static/`.
- `/api/v2/products` matches `location /api`, and `/api` is replaced by `/`: the backend gets `//v2/products`. Fix with `location /api/` (keep `proxy_pass http://be:8080/` to strip the prefix, drop the trailing `/` to keep it).
- Test: a compose lab with an echo server that returns the received path, then `curl` each request.
::::

### Exercise 2: `http://` links behind TLS

TLS ends at Nginx and Spring Boot runs plain HTTP behind it. After logging in, users are redirected to `http://shop.vn/home` and the browser warns. What's the cause and the fix?

::::deep[Solution to Exercise 2]
- Spring builds the redirect URL from `request.getScheme()` = `http`, because it receives an HTTP connection from Nginx.
- Fix both ends: Nginx sends `X-Forwarded-Proto $scheme` and `Host $host`; Spring Boot enables the forwarded strategy with `internal-proxies` matching Nginx's IP.
- Check: call an endpoint through the proxy that returns `getScheme()` + `getServerName()`; you should see `https` and `shop.vn`. Add HSTS in Nginx.
::::

## Summary

- `location`: `=` stops immediately, the longest prefix is kept, regexes beat prefixes unless `^~`.
- `proxy_pass` with a URI replaces the matched part; trailing `/` on both sides must agree.
- `proxy_set_header` in a child location wipes the `server` headers.
- Read the client IP from `X-Forwarded-For` right to left, trusting only your proxies.
- Production: keepalive with all three lines, buffering off for SSE, no POST retries.

Further reading: [Networking for backend engineers](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls).

## Useful phrases for interviews

- "The reverse proxy is our single entry point: it terminates TLS and routes by path prefix."
- "If the location ends with a slash, the proxy_pass URI should too; otherwise the path gets mangled."
- "We strip the prefix at the proxy and pass X-Forwarded-Prefix so the service can still build correct links."
- "We only trust forwarded headers from our own load balancer's address range."
- "The client IP is the first untrusted address when you read X-Forwarded-For from the right."
- "We turned on upstream keepalive, which removed thousands of TIME_WAIT sockets."
- "Retries at the proxy are limited to idempotent requests, and they're capped so they can't amplify an outage."
- "The gap between request time and upstream response time tells us whether the backend or the network is slow."
