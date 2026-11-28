---
title: "Why put Nginx in front of Spring Boot instead of exposing the application to the Internet directly?"
level: junior
access: free
order: 250
tags: [nginx, reverse-proxy, tls, spring-boot]
posts: [reverse-proxy-nginx-routing, docker-cho-spring-boot]
related: [reverse-proxy-vs-forward-proxy, nginx-location-proxy-pass-rules, nginx-upstream-keepalive-buffering-retry]
---

## Short answer

Spring Boot's embedded Tomcat **can face the Internet directly**, but a dedicated reverse proxy like **Nginx** does the "edge" jobs better: **TLS termination** and certificate renewal, **serving static files**, **buffering slow clients**, compression, rate limiting, **load balancing and rolling deploys** across several instances. The application listens only on an internal port (8080) and focuses on **business logic**.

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

## Summary

- Tomcat can face the outside, but edge jobs belong to a proxy.
- Nginx: TLS, static files, slow-client buffering, compression, rate limits, load balancing.
- The app listens on an internal port and runs as a normal user.
- Forwarded headers must be configured on both sides.

## Follow-up questions

- **On Kubernetes, do you need Nginx next to every app?** Usually not: an Ingress controller or cloud LB already sits at the edge; another Nginx just adds a hop.
- **Does Nginx detect dead instances by itself?** The open-source build only does it **passively** (`max_fails`, `fail_timeout`): a request has to fail first. Active checks are NGINX Plus, or use HAProxy/Envoy.
- **Trap:** "With Nginx in front, the app needs no timeouts." Nginx has its own `proxy_read_timeout` (60 seconds by default); the app still needs its own timeouts for the DB and outbound calls.

::::deep[Changing config without dropping connections, and two common 502s]
`nginx -t && nginx -s reload` checks the syntax and reloads: old workers finish in-flight requests, new workers take new ones, with no downtime. Two common sources of 502 behind a proxy: the app answers on a connection Tomcat's `keepalive_timeout` has already closed while Nginx still reuses it (set Nginx's keepalive shorter than the app's), and a deploy stops the app before Nginx stops sending to it (enable graceful shutdown, drain the instance from `upstream` first).
::::
