---
title: "Reverse proxying with Nginx: path-based routing and X-Forwarded headers"
description: "You call `/api/orders` and the backend receives `//orders`, all because of one missing slash in the Nginx config. Follow a request through the proxy to understand location, proxy_pass, where headers get lost, and how to read a client IP without being fooled."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [nginx, reverse-proxy, proxy-pass, x-forwarded-for, path-routing]
---

:::summary
Most Nginx routing bugs come down to the trailing `/`: `location` and `proxy_pass` must both have it or both lack it. Add one `proxy_set_header` line in a child location and every header set at `server` level disappears. For the client IP, read `X-Forwarded-For` from the right, because anyone can write the left part.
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

You have three services, a frontend, an API and a blog, and you want customers to see a single address. Put Nginx in front, let it read the path and pass each request to the right place. Something in this position is called a reverse proxy.

```mermaid
flowchart LR
  C["Client"] --> P["Nginx :80"]
  P -- "/" --> FE["Frontend :8000"]
  P -- "/api/..." --> BE["Backend :8080"]
  P -- "/blog/... (prefix stripped)" --> BL["Blog :9000"]
```

For the API you write one line, `location /api { proxy_pass http://be:8080/; }`, and call `/api/orders`. The backend answers 404. Its log says it received `//orders`. You try `/apiv2`, a path that doesn't exist anywhere in the system, and that gets through to the backend too, under the name `/v2`.

## One slash at the end

Nginx handles the path with a single rule. If the address in `proxy_pass` is only a host, like `http://backend`, the path goes through untouched. If anything follows the host, even just a `/`, the part of the path that matched the `location` is replaced by it.

Apply that to the line above: `/api` is replaced by `/`, what remains is `/orders`, and together they make `//orders`. For `/apiv2` what remains is `v2`, which gives `/v2`. It got in because `location /api` only compares the first characters, and `/apiv2` does start with `/api`.

So write `location /api/` with the slash, then choose. If the backend should still see `/api/orders`, use `proxy_pass http://backend;`. To strip the prefix, use `proxy_pass http://blog:9000/;`, and `/blog/posts/1` arrives as `/posts/1`. For an API I keep the prefix. Once it is stripped, the service doesn't know it lives under `/blog`, and any link or redirect it builds sends people the wrong way.

## Which location gets the request

With several `location` blocks, Nginx looks for the longest prefix that matches, whatever order you wrote them in. It doesn't use it right away, though. It goes on to check the regex locations in file order, and the first one that matches wins.

That is how a `location ~* \.png$` added for caching images can steal `/api/reports/42.png`. Writing `location ^~ /api/` prevents it: once this prefix matches, regexes are skipped. And `location = /healthz` takes exactly that path and stops there.

## Add one header, lose the whole set

Behind the proxy, the backend only sees a connection from Nginx. The client's IP, the domain, http or https are all gone, so Nginx has to pass them on as headers: `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`. People usually set these once at `server` level. Then one day you add a single `proxy_set_header` line to `location /api/`, and the API starts building links with the wrong domain.

`proxy_set_header` is only inherited when the inner level has none of its own. One line there and the whole outer set is dropped. To avoid it, keep the headers in a file and `include` it again in those places:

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

Spring Boot also has to be told to read these headers, or the app still believes it runs on http. Boot 4.2 uses `server.request.header.forwarded.strategy=web-server`; older versions use `server.forward-headers-strategy=native`.

## Clients who declare their own IP

The API allows 100 requests a minute per IP and takes the IP from the first entry of `X-Forwarded-For`. Someone sends `X-Forwarded-For: 6.6.6.6`, a different number next time, and never reaches the limit.

Nginx doesn't remove what the client sent; it adds the IP it sees to the end. The backend receives `6.6.6.6, 172.22.0.1`: the first was written by the client, the second by your proxy. Read from the right, skip your own proxies, and the first IP left is the client's. In Nginx, `set_real_ip_from` with `real_ip_recursive on` does exactly this. In Spring Boot, give the proxies' IP range in `server.tomcat.remoteip.internal-proxies`.

::::deep[A few defaults to change when an API sits behind it]
| Setting | Default | What it causes | Set it to |
| --- | --- | --- | --- |
| Timeouts | connect, read, send 60s | a hung upstream keeps clients waiting a minute; `read` is measured between two reads, so a trickle holds on forever | connect 1–2s, read per SLA |
| Keepalive to upstreams | off before 1.29.7, on since 1.29.7 | a new TCP connection per request, ports exhausted by `TIME_WAIT` | older versions: `keepalive`, HTTP/1.1 and `Connection ""` |
| Buffering | `proxy_buffering on` | SSE arrives in lumps | `proxy_buffering off;` in that location |
| Retries | `POST` and `PATCH` are not resent | turning on `non_idempotent` can create an order twice | leave it |
| Body size | `client_max_body_size 1m` | a 3 MB upload gets `413` and the backend log shows nothing | set it per location |
| Upstream DNS | looked up once when the config is read | 502 when a container changes IP | `resolver` and a variable in `proxy_pass` |
::::

## When you need an API gateway

One Nginx file is enough while you only split paths, hold TLS and limit by IP. When many teams plug in services, and outside customers need token checks and quotas per API key, something like Kong or Spring Cloud Gateway starts to be worth running as one more system.

## Exercises

### Exercise 1: Read the config, predict the outcome

```nginx
location /static/ { root /var/www; }
location ~* \.(png|jpg)$ { root /var/cdn; }
location /api { proxy_pass http://be:8080/; }
```

Where do `GET /static/logo.png` and `GET /api/v2/products` go? The AI says "static is read from `/var/www`, the API gets `/api/v2/products`". Is it right?

::::deep[Solution to Exercise 1]
Wrong on both. `/static/logo.png` matches the `/static/` prefix but also the regex, and the regex wins: the file is read from `/var/cdn/static/logo.png`. Fix it with `location ^~ /static/`.

`/api/v2/products` matches `location /api`, and `/api` is replaced by `/`, so the backend gets `//v2/products`. Change it to `location /api/`, then keep the trailing `/` in `proxy_pass` to strip the prefix, or drop it to keep the prefix.

To be sure, put an echo server behind Nginx that returns the path it received, and `curl` each one.
::::

### Exercise 2: http links behind TLS

TLS ends at Nginx and Spring Boot runs plain HTTP behind it. After logging in, customers are sent to `http://shop.vn/home` and the browser warns them. Why, and where do you fix it?

::::deep[Solution to Exercise 2]
Spring builds the redirect URL from `request.getScheme()`, and it sees `http` because Nginx connects to it over HTTP.

Both ends need a change. Nginx sends `X-Forwarded-Proto $scheme` and `Host $host`. Spring Boot turns on forwarded headers, with `internal-proxies` matching Nginx's IP. With either one missing, the other does nothing.

To check, write a temporary endpoint that returns `getScheme()` and `getServerName()`; called through the proxy, it should say `https` and `shop.vn`.
::::

## Useful phrases for interviews

- "The reverse proxy is our single entry point: it terminates TLS and routes by path prefix."
- "If the location ends with a slash, the proxy_pass URI should too; otherwise the path gets mangled."
- "We strip the prefix at the proxy and pass X-Forwarded-Prefix so the service can still build correct links."
- "We only trust forwarded headers from our own load balancer's address range."
- "The client IP is the first untrusted address when you read X-Forwarded-For from the right."
- "We turned on upstream keepalive, which removed thousands of TIME_WAIT sockets."
- "Retries at the proxy are limited to idempotent requests, and they're capped so they can't amplify an outage."
- "The gap between request time and upstream response time tells us whether the backend or the network is slow."
