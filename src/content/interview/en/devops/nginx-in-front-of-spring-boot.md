---
title: "Why put Nginx in front of Spring Boot instead of exposing the application to the Internet directly?"
level: junior
access: free
order: 320
subtopic: proxy
tags: [nginx, reverse-proxy, tls, spring-boot]
posts: [reverse-proxy-nginx-routing, docker-cho-spring-boot]
related: [reverse-proxy-vs-forward-proxy]
quiz:
  question: "You put Nginx in front of Spring Boot, but the app redirects users to `http://` even though they came in over HTTPS. What is missing?"
  options:
    - "Forwarded headers: Nginx sends `X-Forwarded-Proto`, Spring Boot reads it"
    - "Run Spring Boot as root so it can listen on port 443 directly"
    - "Also open port 8080 to the Internet alongside Nginx"
    - "Raise the Nginx timeout so the app has time to redirect correctly"
  answer: 0
  why: "Nginx terminates TLS and calls the app over HTTP, so the app only learns the real scheme from `X-Forwarded-Proto`; both sides must be configured. Running the app as root does not fix the redirect and throws away Nginx's security benefit."
---

## Short answer

Embedded Tomcat **can face the Internet directly**, but **Nginx** does the edge jobs better: **TLS termination**, **static files**, **buffering slow clients**, compression, rate limiting, **load balancing** across instances. The app listens only on internal port 8080 and handles **business logic**.

```mermaid
flowchart TD
  C["Client HTTPS"] -->|"443"| N["Nginx: TLS, gzip, rate limit"]
  N -->|"/static/"| F["Static files from disk"]
  N -->|"upstream + X-Forwarded-*"| A1["Spring Boot :8080"]
  N --> A2["Spring Boot :8081"]
```

**3 points to say:**

1. Nginx handles **TLS, static files, slow-client buffering, compression, rate limiting, load balancing**; slow clients don't hold Tomcat threads.
2. **Security**: Nginx owns ports 80/443, the JVM runs as a **regular user** on 8080; hide the `Server` header and Tomcat error pages.
3. Configure **forwarded headers on both sides** (Nginx sends, Spring Boot reads), and the app still needs **its own timeouts**.

## 1. Which jobs does Nginx take on?

| Job | Why Nginx does it better |
|---|---|
| TLS, HTTP/2, HTTP/3 | Configured in one place, renewed by certbot; no certificates stuffed into a Java keystore |
| Static files | An event loop + the kernel's `sendfile`, no JVM heap used |
| Slow clients, uploads | Reads the whole request before passing it on, so Tomcat threads aren't held |
| gzip/brotli compression, caching | Saves app CPU and bandwidth |
| Rate limits, rejecting large bodies | `limit_req`, `client_max_body_size` before a request reaches the app |
| Several instances | `upstream` balances load and drains instances one by one during deploys |

## 2. Any security reasons?

- Ports below 1024 need root or `CAP_NET_BIND_SERVICE`; let **Nginx hold 80/443** while the JVM runs as a normal user on 8080.
- **Hide internals**: the `Server` header, Tomcat error pages, stack traces.
- A layer for a **WAF and IP allowlists** on `/actuator`.

## 3. What does a minimal config look like?

```nginx
upstream app { server 127.0.0.1:8080; server 127.0.0.1:8081; keepalive 32; }
server {
  listen 443 ssl; http2 on;
  location /static/ { root /srv/www; expires 30d; }
  location / {
    proxy_pass http://app;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Spring Boot must read the forwarded headers to know the client used HTTPS and its real IP.

## Follow-up questions

- **On Kubernetes, do you need Nginx next to every app?** Usually not: an Ingress controller or cloud LB already sits at the edge; another Nginx just adds a hop.
- **Does Nginx detect dead instances by itself?** The open-source build only does it **passively** (`max_fails`, `fail_timeout`): a request has to fail first. Active checks are NGINX Plus, or use HAProxy/Envoy.
- **Trap:** "With Nginx in front, the app needs no timeouts." Nginx has its own `proxy_read_timeout` (60 seconds by default); the app still needs its own timeouts for the DB and outbound calls.

::::deep[Changing config without dropping connections, and two common 502s]
`nginx -t && nginx -s reload` checks the syntax and reloads: old workers finish in-flight requests, new workers take new ones, with no downtime. Two common sources of 502 behind a proxy: the app answers on a connection Tomcat's `keepalive_timeout` has already closed while Nginx still reuses it (set Nginx's keepalive shorter than the app's), and a deploy stops the app before Nginx stops sending to it (enable graceful shutdown, drain the instance from `upstream` first).
::::
