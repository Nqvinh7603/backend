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
### Reverse proxy and forward proxy
A **reverse proxy** sits on the server side. Clients see one address, and the proxy reads the path and forwards each request to the right service. A forward proxy sits on the client side.

```mermaid
flowchart TD
  C["Client"] --> P["Nginx :80"]
  P -->|"/api/..."| BE["Backend :8080"]
  P -->|"/blog/, /content/"| BL["Blog :9000"]
  P -->|"everything else"| FE["Frontend :8000"]
```

### How Nginx picks a location
Nginx finds the **longest matching prefix**, but a matching regex location beats it unless the prefix has `^~`. An exact `=` match stops the search at once.

| Directive | Meaning |
| --- | --- |
| `location = /healthz` | Matches only `/healthz` |
| `location ^~ /static/` | Prefix, regexes are skipped |
| `location ~* \.(png)$` | Regex, checked in file order |
| `location /api/` | Plain prefix |

### proxy_pass keeps or strips the path prefix
If `proxy_pass` has only a host, the path goes through unchanged. If it has a URI, even just `/`, the part that matched the location is replaced by that URI, so the trailing slash must be on both.

| location → proxy_pass | Backend receives |
| --- | --- |
| `/api/` → `http://backend` | `/api/orders` |
| `/blog/` → `http://blog:9000/` | `/posts/1` |
| `/api` → `http://be:8080/` | `//orders`, `/apiv2` becomes `/v2` |

### Reading the client IP from X-Forwarded-For
Nginx adds the IP it sees to the end of whatever the client sent. The first entry is written by the client, so read **from right to left** and skip your own proxies.

```text
Client sends:     X-Forwarded-For: 6.6.6.6
Backend receives: 6.6.6.6, 172.22.0.1
Real IP:          172.22.0.1 (right to left)
Nginx:            set_real_ip_from + real_ip_recursive
Spring:           forwarded.strategy=web-server
```

### Nginx settings to change when proxying an API
Many Nginx defaults suit static sites better than APIs.

- Before 1.29.7, keepalive needs `keepalive`, HTTP 1.1 and `Connection ""`.
- SSE needs `proxy_buffering off` so events arrive at once.
- Don't retry `POST`, and cap the number of retries.
- Upstream DNS is looked up once at start, so a redeploy can cause 502s.

### Remember
- `location /api` without a trailing slash also matches `/apiv2`.
- One `proxy_set_header` in a child location drops all `server` headers.
- Without forwarded headers, an app behind TLS builds `http://` links.
- APIs should keep the prefix, because stripping it can break redirects.
### Interview points
- How do reverse and forward proxies differ? → Reverse sits server side, forward sits client side.
- How do you get the real client IP? → Read `X-Forwarded-For` from the right, skip your proxies.
- Why do SSE events arrive in bursts? → `proxy_buffering` is on by default; turn it off there.
### Common mistakes
- Trusting the first `X-Forwarded-For` entry, so anyone can fake an IP and dodge rate limits.
- Letting a `.png` regex take requests meant for `location /api/`.
- Enabling `non_idempotent` retries, so an order can be created twice.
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

## The trailing slash in location and proxy_pass

Nginx handles the path with a single rule. If the address in `proxy_pass` is only a host, like `http://backend`, the path goes through untouched. If anything follows the host, even just a `/`, the part of the path that matched the `location` is replaced by it.

Apply that to the line above: `/api` is replaced by `/`, what remains is `/orders`, and together they make `//orders`. For `/apiv2` what remains is `v2`, which gives `/v2`. It got in because `location /api` only compares the first characters, and `/apiv2` does start with `/api`.

So write `location /api/` with the slash, then choose. If the backend should still see `/api/orders`, use `proxy_pass http://backend;`. To strip the prefix, use `proxy_pass http://blog:9000/;`, and `/blog/posts/1` arrives as `/posts/1`. For an API I keep the prefix. Once it is stripped, the service doesn't know it lives under `/blog`, so any link or redirect it builds lacks the prefix and sends people to the wrong address.

## Location matching order: prefix, regex, ^~ and =

With several `location` blocks, Nginx looks for the longest prefix that matches, whatever order you wrote them in. It doesn't use it right away, though. It goes on to check the regex locations in file order, and the first one that matches wins.

That is how a `location ~* \.png$` added for caching images can also take `/api/reports/42.png`. Writing `location ^~ /api/` prevents it: once this prefix matches, Nginx skips the regexes. And `location = /healthz` takes exactly that path and stops there.

## proxy_set_header inheritance and the X-Forwarded headers

Behind the proxy, the backend only sees a connection from Nginx. It doesn't know the client's IP, the domain, or whether the request came over http or https, so Nginx has to send those along as headers: `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`. People usually set these once at `server` level. Later you add a single `proxy_set_header` line to `location /api/`, and the API starts building links with the wrong domain.

The reason is that `proxy_set_header` is only inherited when the inner level has none of its own. One line there and the whole outer set is dropped. To avoid it, keep the headers in a file and `include` it again in those places:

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

## Getting the client IP from X-Forwarded-For

Suppose the API allows 100 requests a minute per IP and takes the IP from the first entry of `X-Forwarded-For`. Someone sends `X-Forwarded-For: 6.6.6.6`, a different number next time, and never reaches the limit.

Nginx doesn't remove what the client sent; it adds the IP it sees to the end. The backend receives `6.6.6.6, 172.22.0.1`: the first was written by the client, the second by your proxy. Read from the right, skip your own proxies, and the first IP left is the client's. In Nginx, `set_real_ip_from` with `real_ip_recursive on` does exactly this. In Spring Boot, give the proxies' IP range in `server.tomcat.remoteip.internal-proxies`.

::::deep[A few defaults to change when an API sits behind it]
| Setting | Default | What it causes | Set it to |
| --- | --- | --- | --- |
| Timeouts | connect, read, send 60s | a hung upstream keeps clients waiting a minute; `read` is measured between two reads, so an upstream that sends a little at a time holds the connection forever | connect 1–2s, read per SLA |
| Keepalive to upstreams | off before 1.29.7, on since 1.29.7 | a new TCP connection per request, ports exhausted by `TIME_WAIT` | older versions: `keepalive`, HTTP/1.1 and `Connection ""` |
| Buffering | `proxy_buffering on` | SSE events are held back and arrive in bursts | `proxy_buffering off;` in that location |
| Retries | `POST` and `PATCH` are not resent | turning on `non_idempotent` can create an order twice | leave it |
| Body size | `client_max_body_size 1m` | a 3 MB upload gets `413` and the backend log shows nothing | set it per location |
| Upstream DNS | looked up once when the config is read | 502 when a container changes IP | `resolver` and a variable in `proxy_pass` |
::::

## When to use an API gateway instead of Nginx

One Nginx file is enough while you only split paths, hold TLS and limit by IP. When many teams plug in services, and outside customers need token checks and quotas per API key, something like Kong or Spring Cloud Gateway starts to be worth running as one more system.

## Exercises

### Exercise 1: Predict the location and the path the backend gets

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

### Exercise 2: Redirects to http when TLS ends at Nginx

TLS ends at Nginx and Spring Boot runs plain HTTP behind it. After logging in, customers are sent to `http://shop.vn/home` and the browser warns them. Why, and where do you fix it?

::::deep[Solution to Exercise 2]
Spring builds the redirect URL from `request.getScheme()`, and it sees `http` because Nginx connects to it over HTTP.

Both ends need a change. Nginx sends `X-Forwarded-Proto $scheme` and `Host $host`. Spring Boot turns on forwarded headers, with `internal-proxies` matching Nginx's IP. With either one missing, the redirect stays wrong.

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
