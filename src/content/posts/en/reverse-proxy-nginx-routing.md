---
title: "Reverse proxying with Nginx: path-based routing and X-Forwarded headers"
description: "Build an Nginx reverse proxy that routes /, /api and /blog to three services with Docker Compose and test every request: how location picks a block, the trailing-slash rule of proxy_pass, X-Forwarded headers and when to trust them, and production settings such as timeouts, keepalive, buffering and retries."
date: 2026-11-18
area: devops-tooling
level: mid
kind: practice
series: backend-advanced
tags: [nginx, reverse-proxy, proxy-pass, x-forwarded-for, path-routing]
---

Put a frontend, an API and a blog behind one domain and you skip CORS and per-endpoint TLS; rate limiting, logging and gzip live in one place. This post builds an Nginx **reverse proxy** (1.29.8, Docker Compose) that routes by path to three services, runs every request, and shows the four usual mistakes.

Worth reading first: [Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao) (URL conventions behind an API gateway).

:::summary
- A reverse proxy sits on the server side: clients see one address, the proxy routes by path.
- `location`: an exact `=` match stops; the longest prefix is remembered, but a regex beats it unless the prefix has `^~`.
- `proxy_pass` without a URI: path unchanged; with a URI (even `/`): the part matching the location is replaced.
- A `proxy_set_header` in a child location drops every header set at `server` level.
- Trap #1: taking the first `X-Forwarded-For` entry as the client IP; read from the right instead.
- Production: keepalive needs all three lines, buffering off for SSE, don't retry POST, mind upstream DNS.

**Picture it:** a building's front desk: visitors know one door, the receptionist reads the department (the path) and sends them to the right floor, and only trusts "where this visitor came from" notes written by the desk itself.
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

- Keepalive needs three lines: `keepalive`, HTTP 1.1, `Connection ""`.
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

## 1. Reverse proxy vs forward proxy, load balancer and API gateway

**Key idea:** a reverse proxy takes requests on behalf of the services inside; load balancers and API gateways are reverse proxies with one more job.

| Kind | Sits on | Does |
| --- | --- | --- |
| **Forward proxy** | Client (corporate proxy, VPN) | The destination sees the proxy's IP |
| **Reverse proxy** | Server | Hides the services behind it |
| **Load balancer** | Server, layer 4 (TCP) or 7 (HTTP) | Spreads load across copies of **the same** service |
| **API gateway** | Server, layer 7 | Adds token validation, per-client rate limits, quotas, response aggregation |

Nginx can play all three server-side roles; here it routes by path.

::::deep[Nginx or a full API gateway]
API gateways: think Kong, APISIX, Spring Cloud Gateway, AWS API Gateway; they also do request transformation and API docs.

:::tradeoff[Nginx as a reverse proxy vs a full API gateway]{level=mid}
- **Nginx (or Caddy, HAProxy)**: light, fast, readable static config. Enough for TLS, path/host routing, compression, static caching and per-IP rate limits. Missing: JWT validation, per-API-key quotas, dynamic config over an API (open source needs a reload), dashboards.
- **An API gateway** (Kong, APISIX, Spring Cloud Gateway): plugins for auth, quotas, header-based canaries, route changes without reloads. The cost: one more system to run (often with its own database or etcd), and one more place where business logic can creep in where it doesn't belong. How a canary splits traffic and which numbers tell you to stop it is in [Deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).
- Pick Nginx when the need is "one entry point, route by path, TLS". Pick a gateway when many teams and many external clients need auth, quotas and frequent route changes. Plenty of systems use both: cloud load balancer → Nginx ingress → services.
:::

- Checking a JWT correctly (pinning the algorithm, `exp`, `iss`, `aud`), whether at the gateway or in the service: [Authentication: session cookies and JWT](/en/posts/xac-thuc-session-cookie-va-jwt).
- Nginx's per-IP `limit_req` is only one layer of defence against application-layer DDoS; combining it with per-user or per-API-key limits: [Web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10).
::::

## 2. What we're building

**Key idea:** one Nginx in front of three services: `/api/` to the backend, `/blog/` and `/content/` to the blog, everything else to the frontend.

```mermaid
flowchart LR
  C[Client] --> P[Nginx :80]
  P -- "/ (e.g. /home)" --> FE[Frontend :8000]
  P -- "/api/... (e.g. /api/orders)" --> BE[Backend :8080]
  P -- "/blog/... and /content/..." --> BL[Blog :9000]
```

| Path the client calls | Goes to | Path the backend receives |
| --- | --- | --- |
| `/`, `/home` | frontend | unchanged |
| `/api/orders/145` | backend | unchanged, `/api/orders/145` |
| `/blog/posts/1` | blog | **prefix stripped**: `/posts/1` |
| `/content/hot` | blog | unchanged, `/content/hot` |

The blog gets both treatments on purpose (prefix kept, prefix stripped) to show how `proxy_pass` handles paths.

## 3. The Docker Compose lab

**Key idea:** the three services behind the proxy are fake Nginx containers that return JSON with the path and headers they received.

`gateway.conf` (the main proxy):

```nginx
upstream backend {
    server be:8080;
    keepalive 32;
}

server {
    listen 80;
    server_name _;

    client_max_body_size 10m;

    # Common headers for every proxied location
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Request-Id      $request_id;

    proxy_connect_timeout 2s;
    proxy_read_timeout    30s;

    location = /healthz {
        access_log off;
        return 200 "ok\n";
    }

    # /api/... -> backend, path kept as is (no URI part in proxy_pass)
    location /api/ {
        proxy_pass http://backend;
    }

    # /blog/... -> blog, prefix stripped (URI part "/" in proxy_pass)
    location /blog/ {
        proxy_pass http://blog:9000/;
    }

    # /content/... -> blog, path kept
    location /content/ {
        proxy_pass http://blog:9000;
    }

    # everything else -> frontend
    location / {
        proxy_pass http://fe:8000;
    }
}
```

::::deep[The rest of the lab: echo.conf, compose.yaml, commands and a Docker Desktop note]
`echo.conf` (for fe, be and blog):

```nginx
server {
    listen 8000;
    listen 8080;
    listen 9000;
    default_type application/json;
    location / {
        return 200 '{"service":"$hostname","port":"$server_port","uri":"$request_uri","host":"$http_host","xff":"$http_x_forwarded_for","real_ip":"$http_x_real_ip","proto":"$http_x_forwarded_proto"}\n';
    }
}
```

`compose.yaml`:

```yaml
services:
  gateway:
    image: nginx:1.29-alpine
    ports: ["8088:80"]
    volumes: ["./gateway.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [fe, be, blog]
  fe:
    image: nginx:1.29-alpine
    hostname: fe
    volumes: ["./echo.conf:/etc/nginx/conf.d/default.conf:ro"]
  be:
    image: nginx:1.29-alpine
    hostname: be
    volumes: ["./echo.conf:/etc/nginx/conf.d/default.conf:ro"]
  blog:
    image: nginx:1.29-alpine
    hostname: blog
    volumes: ["./echo.conf:/etc/nginx/conf.d/default.conf:ro"]
```

Start it and test the config:

```bash
docker compose up -d
docker compose exec gateway nginx -t
# nginx: configuration file /etc/nginx/nginx.conf test is successful

curl -s -H 'X-Forwarded-For: 6.6.6.6' http://localhost:8088/api/orders/145
```

On Docker Desktop for Mac, `network_mode: host` (common in examples) doesn't behave as it does on Linux (the "host" is Docker's VM, not your Mac). Using Compose's default network and calling services by name, as above, works everywhere.
::::

What actually came back (trimmed):

| Request | Service | `uri` the backend got | Note |
| --- | --- | --- | --- |
| `/` | fe | `/` | |
| `/home` | fe | `/home` | |
| `/api/orders/145` | be | `/api/orders/145` | prefix kept |
| `/apiv2` | fe | `/apiv2` | doesn't match `/api/`, falls through to `/` |
| `/blog/posts/1` | blog | `/posts/1` | prefix stripped |
| `/blog` | (proxy) | 301 → `/blog/` | see section 5 |
| `/content/hot` | blog | `/content/hot` | |
| `/healthz` | (proxy) | `ok` | answered by the proxy |

Headers the backend saw for `/api/orders/145`: `host: localhost`, `xff: 6.6.6.6, 172.22.0.1`, `real_ip: 172.22.0.1`, `proto: http`. The proxy **appends** the address it sees to `xff`; it doesn't replace it (section 6).

## 4. Which `location` wins

**Key idea:** the longest prefix wins and file order doesn't matter; but `=` stops at once, and a regex beats the prefix unless the prefix has `^~`.

Nginx first normalises the URI (decodes `%XX`, resolves `.` and `..`, merges `//` into `/`), then picks:

| Step | Checks | Result |
| --- | --- | --- |
| 1 | Every **prefix location** | Remember the **longest** match |
| 2 | `location = /path` matches **exactly** | Stop |
| 3 | The longest prefix has `^~` | Stop, skip regexes |
| 4 | **Regex** locations (`~` case-sensitive, `~*` case-insensitive) **in file order** | First match wins |
| 5 | No regex matches | Use the prefix from step 1 |

:::pitfall[`location /api` without a trailing slash also matches `/apiv2` and `/api-docs`]{level=mid}
Prefixes compare characters, not path segments: it also matches `/api-internal`. Write `location /api/`; if you also need bare `/api`, add `location = /api { return 301 /api/; }`.
:::

:::pitfall[A regex location can steal requests from a longer prefix location]{level=mid}
Add `location ~* \.(png|jpg|css)$ { root /var/www; }` and `/api/users/7/avatar.png` is served from disk, never reaching the backend. Fix it with `location ^~ /api/` or nest the regex inside the location that needs it.
:::

::::deep[Sample declarations and the two location traps in detail]
| Declaration | Meaning |
| --- | --- |
| `location = /healthz` | exactly `/healthz` |
| `location ^~ /static/` | prefix that beats regexes |
| `location ~* \.(png\|jpg)$` | regex, checked in order |
| `location /api/` | ordinary prefix |
| `location /` | catch-all |

- `location /api` also matches `/apixyz`. In the lab, `/apiv2` falls through to the frontend because we wrote `location /api/`. Instead of a redirect you can proxy bare `/api` separately.
- Regexes are checked after the longest prefix is found, and a matching regex wins; the full example: `location /api/ { proxy_pass http://backend; }`.
::::

## 5. `proxy_pass` with or without a URI

**Key idea:** without a URI (just `http://host:port`) the path goes as the client sent it; with a URI (even `/`) the part that matched the location is replaced by that URI.

| location | proxy_pass | Request | Backend got |
| --- | --- | --- | --- |
| `/api/` | `http://backend` | `/api/orders` | `/api/orders` |
| `/blog/` | `http://blog:9000/` | `/blog/posts/1` | `/posts/1` |
| `/v1/` | `http://be:8080/internal/` | `/v1/users` | `/internal/users` |
| `/api` | `http://be:8080/` | `/api/orders` | `//orders` |
| `/api` | `http://be:8080/` | `/apiv2` | `/v2` |
| `~ ^/img/(.*)$` | `http://fe:8000/static/$1` | `/img/a.png` | `/static/a.png` |

The two `/api` rows are the classic bug: `/api` is replaced by `/`, so the remaining `/orders` becomes `//orders`, and `/apiv2` becomes `/v2`.

:::pitfall[The location and the `proxy_pass` URI must both have, or both lack, the trailing slash]{level=mid}
`location /api { proxy_pass http://be:8080/; }` is the broken example.

- To strip the prefix, both get a slash: `location /api/ { proxy_pass http://be:8080/; }`.
- To keep the path, drop the URI: `proxy_pass http://be:8080;`.
- Regex location: use `proxy_pass` without a URI, or build it with variables such as `http://fe:8000/static/$1`.
:::

`/blog` (no trailing slash) gets a `301` to `/blog/`, and the `Location` **loses port 8088**; fix it with `absolute_redirect off;`.

::::deep[Automatic redirects: why `/blog` gets a 301 without the port, `absolute_redirect` and `proxy_redirect`]
The exact result: `301 Location: http://localhost/blog/`. Nginx does this on its own: when a prefix location ends in `/` and is handled by `proxy_pass`, a request equal to that string minus the slash is redirected to the version with the slash. The port goes missing because Nginx builds absolute URLs from the server name and the port it `listen`s on (80), and knows nothing about the port mapping outside.

:::pitfall[Redirects generated by Nginx use the port it listens on, not the one the client sees]{level=mid}
Behind a port mapping (`8088:80`) or a load balancer, Nginx's automatic redirects (adding the trailing slash, `return 301 /path`) build an absolute URL from the port and scheme Nginx sees, so the client is sent to `http://host/...` with the wrong port or scheme.

Set `absolute_redirect off;` and Nginx sends a relative URL instead (I tested it: the result is `Location: /blog/`). For redirects generated by the backend, use `proxy_redirect` or make the backend read `X-Forwarded-Host`/`X-Forwarded-Proto` (section 6).
:::

:::til[`proxy_redirect default` rewrites the backend's `Location` header for you]{level=mid}
`proxy_redirect default;` is on unless you change it. With `location /one/ { proxy_pass http://up:8080/two/; }`, when the backend returns `Location: http://up:8080/two/x`, Nginx rewrites it to `/one/x` before sending it to the client.

It only works when the URL in `Location` starts exactly with the `proxy_pass` value. If the backend uses a different host name (taken from the `Host` header, say), you need your own `proxy_redirect` rule. `default` can't be used when `proxy_pass` contains variables.
:::
::::

## 6. X-Forwarded headers and whom to trust

**Key idea:** through a proxy the backend loses the client IP, Host and scheme; Nginx carries them in headers, but only trust the parts your own proxies added.

| Header | Value Nginx sets | Used for |
| --- | --- | --- |
| `Host` | `$host` | the original domain (virtual hosts, building URLs) |
| `X-Real-IP` | `$remote_addr` | the IP connected directly to the proxy |
| `X-Forwarded-For` | `$proxy_add_x_forwarded_for` | IPs along each hop: previous value + `, ` + `$remote_addr` |
| `X-Forwarded-Proto` | `$scheme` | `https` when TLS ends at the proxy |
| `X-Request-Id` | `$request_id` | links proxy logs to backend logs |

:::pitfall[A `proxy_set_header` in a child location drops every header set at server level]{level=mid}
Inheritance only happens when the current level has **no** `proxy_set_header`: `location /ws/` adds `Upgrade` and the backend gets `Host: be:8080` and no client IP. Put the common headers in a file and `include` it again.
:::

### How far to trust `X-Forwarded-For`

:::pitfall[Taking the first `X-Forwarded-For` entry as the client IP lets clients pick their own IP]{level=senior}
The lab sent `X-Forwarded-For: 6.6.6.6` and the backend got `6.6.6.6, 172.22.0.1`: anyone can fake the first entry (dodge rate limits, pollute logs). Trust the **first entry from the right** that isn't one of your proxies.

- Nginx: `set_real_ip_from` with `real_ip_recursive on`.
- Spring Boot: `server.request.header.forwarded.strategy=web-server`, with `server.tomcat.remoteip.internal-proxies` set to your load balancer's range.
- Outermost layer: overwrite with `proxy_set_header X-Forwarded-For $remote_addr;`.
:::

::::deep[Default headers, the realip module and the Spring Boot side]
- If you set nothing, Nginx sends `Host: $proxy_host` (the name in `proxy_pass`) and no `X-Forwarded-*`; tested: the backend got `host: be:8080` and an empty `xff`.
- The newer standard is `Forwarded` (RFC 7239: `Forwarded: for=203.0.113.7;proto=https;host=shop.vn`), but `X-Forwarded-*` is far more common.
- The inheritance trap: `server` sets `Host`, `X-Forwarded-For`, `X-Forwarded-Proto`, then a child location with its own `proxy_set_header` loses them all. Besides `include`, you can repeat them in full.
- A fake IP also fakes location. A client can send any `X-Forwarded-For` and proxies only append to the end, so the first entry is whatever the client put there (very common code reads it anyway). The right way: walk **from right to left**; the first IP that isn't your proxy is the client. Nginx's `realip` module does exactly this.

```nginx
set_real_ip_from  172.16.0.0/12;   # only trust proxies in this range
real_ip_header    X-Forwarded-For;
real_ip_recursive on;              # skip every trusted IP from the right
```

| Connection from | `X-Forwarded-For` received | `$remote_addr` after realip |
| --- | --- | --- |
| 127.0.0.1 (untrusted) | `6.6.6.6` | `127.0.0.1` (header ignored) |
| 172.22.0.2 (trusted) | `1.2.3.4, 6.6.6.6` | `6.6.6.6` (`1.2.3.4` ignored, it's left of the first untrusted IP) |

**On the Spring Boot side.** The backend has to read these headers for `request.getRemoteAddr()`, `request.getScheme()`, `ServletUriComponentsBuilder` and redirects to come out right:

```properties
# Tomcat RemoteIpValve reads X-Forwarded-For / -Proto / -Host / -Port
# Boot 4.2+; before 4.2 it was server.forward-headers-strategy=native
server.request.header.forwarded.strategy=web-server
# Only trust your real proxy/LB IPs (a regex); the default is the private ranges
server.tomcat.remoteip.internal-proxies=10\\.0\\.\\d{1,3}\\.\\d{1,3}
```

- Since Spring Boot 4.2, `server.forward-headers-strategy` is deprecated in favour of `server.request.header.forwarded.strategy`, and the value `native` is renamed `web-server`. Setting both properties fails startup.
- `web-server` (formerly `native`) uses Tomcat's `RemoteIpValve`, which by default trusts only private ranges. The value `framework` uses Spring's `ForwardedHeaderFilter` instead, which suits servers other than Tomcat.
- With nothing configured (the default is `none` unless Spring Boot detects a cloud platform), an app behind TLS termination (TLS decrypted at the proxy) generates `http://` links and wrong OAuth2 redirect URIs, and `Secure` cookies aren't set.
::::

## 7. Production settings

**Key idea:** Nginx's defaults suit static websites more than APIs.

| Setting | Default | Problem | What to do |
| --- | --- | --- | --- |
| Timeouts | connect, read and send all 60s | read is measured **between two reads**: trickling one byte every 50 seconds keeps the connection forever | connect 1–2s, read per SLA |
| Upstream keepalive | none | a new TCP connection per request: ports run out on `TIME_WAIT` | `keepalive N;` + `proxy_http_version 1.1;` + `proxy_set_header Connection "";` |
| Buffering | `proxy_buffering on` | **breaks** SSE and streaming | `proxy_buffering off;` or `X-Accel-Buffering: no` |
| Retries | `proxy_next_upstream error timeout;` | since 1.9.13, no retry of `POST`, `PATCH`, `LOCK` unless `non_idempotent` | keep the default, cap tries |
| Body | `client_max_body_size 1m` | a 3 MB upload gets `413`, backend logs empty | set it per location |
| Upstream DNS | resolved **once, when the config is read** | 502 when a container gets a new IP | see the block below |

:::pitfall[Enabling `proxy_next_upstream ... non_idempotent` can create an order twice]{level=senior}
The backend wrote `POST /orders`, then timed out: a retry creates the order again. Only enable it when every write endpoint is idempotent ([Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan)); cap `proxy_next_upstream_tries` and `proxy_next_upstream_timeout`.
:::

Stripping the prefix at the proxy is convenient for the service, but the links and redirects it generates lack the prefix; I keep the prefix.

::::deep[Defaults in detail, upstream DNS, WebSocket, logs and the prefix trade-off]
- **Timeouts**: the three are `proxy_connect_timeout`, `proxy_read_timeout` and `proxy_send_timeout`; read isn't measured over the whole response. Keep connect short because inside a data centre a connection takes a few milliseconds; slow endpoints get their own location. Intentionally slow endpoints (exports, reports) are better moved to [async jobs and Idempotency-Key](/en/posts/rest-api-async-job-va-idempotency-key).
- **Keepalive**: tens of thousands of `TIME_WAIT` sockets, a pile-up that shows at a few thousand requests per second. Before 1.29.7 Nginx spoke HTTP/1.0 to upstreams by default (connection closed after each request); since 1.29.7 the default is 1.1, but writing it out still helps whoever reads the config and whatever machine runs an older build. Why `TIME_WAIT` sits on the side that closes first and only exhausts ports on the calling side is in [Networking for backend engineers](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls).
- **Buffering**: Nginx reads the backend's response quickly into buffers (spilling to temp files if needed) and feeds it to the client at the client's pace, freeing the backend early. Great for normal APIs; turn it off only on streaming locations (the client gets big chunks). `X-Accel-Buffering: no` is sent by the backend.
- **Retries**: cap the retry time as well.
- **Body**: the upload gets `413 Request Entity Too Large` from Nginx; give uploads a dedicated location with a larger limit. `client_max_body_size` (default `1m`) must be at least Spring's `spring.servlet.multipart.max-file-size`/`max-request-size`, or Nginx answers `413` before the request reaches Spring.
- **DNS**: open-source Nginx resolves host names in `proxy_pass`/`upstream` when it reads the config, and won't start if a name doesn't resolve (`host not found in upstream`).

:::pitfall[Nginx keeps a backend's old IP after the container or pod is recreated]{level=senior}
The name in `upstream { server be:8080; }` is resolved at start or reload. When the `be` container is recreated with a new IP, Nginx keeps sending to the old one and returns 502 until the next reload. Three fixes:

- Use a stable name (a Kubernetes Service with a fixed ClusterIP).
- Declare `resolver 127.0.0.11 valid=10s;` (Docker's DNS) and put the host in a variable (`set $be http://be:8080; proxy_pass $be;`) so Nginx re-resolves per TTL.
- Use the `resolve` parameter on `server` inside `upstream` (open source since 1.27.3; needs a `zone` in the `upstream` and a `resolver`; I ran `upstream dyn { zone dyn 64k; server be:8080 resolve; }` on 1.29.8).
:::

**Retrying non_idempotent.** Nginx can't know the request was processed. Idempotent means an `Idempotency-Key` or a unique constraint. `proxy_next_upstream_timeout` defaults to 0, meaning unlimited; cap it so retries don't multiply the load when the whole cluster is already struggling.

WebSocket needs the upgrade headers forwarded and a read timeout longer than the ping interval:

```nginx
location /ws/ {
    proxy_pass http://backend;
    # this location has its own proxy_set_header, so repeat the common ones
    proxy_set_header Host              $host;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade           $http_upgrade;
    proxy_set_header Connection        "upgrade";
    proxy_read_timeout 1h;
}
```

You can't `include` the common header file here if it contains `Connection ""`: both `Connection` lines would be sent. I also tried including a file with `proxy_http_version` into a location that sets `proxy_http_version` itself: Nginx refused to start with `"proxy_http_version" directive is duplicate`. Headers don't get a duplicate error like that, which is all the more reason to watch them.

**Observability.** Log JSON with `$request_id`, `$upstream_addr`, `$upstream_status`, `$request_time` (total time) and `$upstream_response_time` (backend time). The gap between the last two tells you whether the slowness is on the network to the client or in the backend. Pass `X-Request-Id` (or better, `traceparent`) to the backend to link it with application logs; see [Distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).

:::tradeoff[Strip the prefix at the proxy, or let the backend know its own prefix]{level=mid}
- **Strip at the proxy** (`location /blog/ { proxy_pass http://blog:9000/; }`): the service runs at `/` just like in local development, and the public prefix can change without touching the service. Downside: absolute links and redirects the service generates (`/posts/1`, `/login`) lack the prefix, and clients wander off to the frontend. You patch that with `proxy_redirect`, `sub_filter` (fragile), or by sending `X-Forwarded-Prefix` and making the service read it (Spring's `ForwardedHeaderFilter` supports it).
- **Keep the prefix** (`location /api/ { proxy_pass http://backend; }`, with Spring's `server.servlet.context-path=/api` or controllers mapped to `/api/...`): the service generates correct links and the proxy config stays simple. Downside: the prefix is baked into the service.
- For APIs I keep the prefix (the path is part of the API contract). For web apps with HTML and redirects I also keep it, or give the app its own subdomain instead of a path.
:::
::::


## Exercises

### Exercise 1: Route by service name

Task: a gateway sits in front of `user-service` and `order-service`. Public URLs look like `/user-service/v1/users/34` and `/order-service/v1/orders/145`; each service only knows `/v1/...`. Write the Nginx config.

::::deep[Solution to Exercise 1: a gateway that strips the prefix per service]
`snippets/proxy-headers.conf`, shared:

```nginx
proxy_set_header Connection        "";
proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

The gateway config:

```nginx
upstream user_service  { server user-service:8080;  keepalive 16; }
upstream order_service { server order-service:8080; keepalive 16; }

server {
    listen 80;
    absolute_redirect off;
    proxy_http_version 1.1;
    include /etc/nginx/snippets/proxy-headers.conf;

    location /user-service/ {
        proxy_pass http://user_service/;            # strip: /user-service/v1/users/34 -> /v1/users/34
        proxy_set_header X-Forwarded-Prefix /user-service;
        include /etc/nginx/snippets/proxy-headers.conf;   # because this location sets its own header
    }

    location /order-service/ {
        proxy_pass http://order_service/;
        proxy_set_header X-Forwarded-Prefix /order-service;
        include /etc/nginx/snippets/proxy-headers.conf;
    }

    location / { return 404; }
}
```

Test run (`nginx -t` passes, then real calls): `/user-service/v1/users/34` reaches user-service as `/v1/users/34` with `X-Forwarded-Prefix: /user-service`; `/order-service/v1/orders/145` reaches order-service as `/v1/orders/145`; `/other` gets 404.

Why it works:

- Both the location and the `proxy_pass` URI end in `/`, so the prefix is stripped cleanly.
- Each location sets its own header (`X-Forwarded-Prefix`), so the common headers have to be `include`d again there (the inheritance rule from section 6).
- `location / { return 404; }` rejects any path that belongs to no service instead of quietly routing it somewhere.
- A senior would also question whether public URLs should expose service names at all (see the trade-off in [Advanced REST API design](/en/posts/thiet-ke-rest-api-nang-cao)).
::::

### Exercise 2: `http://` links behind TLS

Task: TLS terminates at Nginx; Spring Boot behind it speaks HTTP. After logging in, users are redirected to `http://shop.vn/home` and the browser shows a warning. Find the cause and fix it.

::::deep[Solution to Exercise 2: X-Forwarded-Proto and the forwarded strategy]
The cause: Spring builds the redirect URL from `request.getScheme()`, which is `http` because the connection from Nginx is plain HTTP.

- Fix both ends: Nginx sends `proxy_set_header X-Forwarded-Proto $scheme;` (and `Host $host`); Spring Boot enables `server.request.header.forwarded.strategy=web-server` (before Boot 4.2: `server.forward-headers-strategy=native`) with `internal-proxies` matching Nginx's IP.
- To verify, call an endpoint that returns `request.getScheme()` and `getServerName()` through the proxy; you should see `https` and `shop.vn`.
- Add HSTS at Nginx (`add_header Strict-Transport-Security "max-age=31536000" always;`) so browsers never try `http://` again.
::::

### Exercise 3: Read the config, predict the result

Given:

```nginx
location /static/ { root /var/www; }
location ~* \.(png|jpg)$ { root /var/cdn; }
location /api { proxy_pass http://be:8080/; }
```

Where do `GET /static/logo.png` and `GET /api/v2/products` go?

::::deep[Solution to Exercise 3: regex beats prefix, and the trailing-slash bug]
I ran it, and it behaves exactly as below.

- `/static/logo.png` matches the prefix `/static/`, but the regex `\.png$` matches too and the regex wins, so the file is read from `/var/cdn/static/logo.png`. Fix it with `location ^~ /static/`.
- `/api/v2/products` matches `location /api`, `/api` is replaced by `/`, and the backend receives `//v2/products`. Fix it with `location /api/` (keep `proxy_pass http://be:8080/` to strip the prefix, or drop its trailing slash to keep it).
::::

## Remember

- [ ] `location` order: `=`, longest prefix, `^~`, regexes in file order.
- [ ] A `.png` regex can steal requests from `location /api/`; block it with `^~`.
- [ ] Location and `proxy_pass` URI both have or both lack the trailing slash, or you get `//orders` and `/v2`.
- [ ] Never take the first `X-Forwarded-For` entry; configure `realip` and `server.request.header.forwarded.strategy`.
- [ ] A child `proxy_set_header` wipes the parent's headers; use `include`.
- [ ] Production: timeouts, keepalive, buffering, retries, body size, upstream DNS.

## Useful phrases for interviews

- "The reverse proxy is our single entry point: it terminates TLS and routes by path prefix."
- "If the location ends with a slash, the proxy_pass URI should too; otherwise the path gets mangled."
- "We strip the prefix at the proxy and pass X-Forwarded-Prefix so the service can still build correct links."
- "We only trust forwarded headers from our own load balancer's address range."
- "The client IP is the first untrusted address when you read X-Forwarded-For from the right."
- "We turned on upstream keepalive, which removed thousands of TIME_WAIT sockets."
- "Retries at the proxy are limited to idempotent requests, and they're capped so they can't amplify an outage."
- "The gap between request time and upstream response time tells us whether the backend or the network is slow."

## References

- [nginx: ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) (`proxy_pass`, `proxy_set_header`, timeouts, buffering, `proxy_next_upstream`)
- [nginx: ngx_http_core_module, `location`](https://nginx.org/en/docs/http/ngx_http_core_module.html#location)
- [nginx: ngx_http_realip_module](https://nginx.org/en/docs/http/ngx_http_realip_module.html)
- [nginx: ngx_http_upstream_module](https://nginx.org/en/docs/http/ngx_http_upstream_module.html) (`keepalive`, `resolve`)
- [RFC 7239: Forwarded HTTP Extension](https://www.rfc-editor.org/rfc/rfc7239)
- [Spring Boot 4.2 Release Notes, Forwarded Headers](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes) (`server.request.header.forwarded.strategy`, `native` renamed `web-server`)
