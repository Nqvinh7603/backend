---
status: hidden
title: "Why put Nginx in front of Spring Boot instead of exposing the application to the Internet directly?"
level: junior
access: pro
order: 420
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
  wrong:
    - "That drops Nginx instead of fixing the bug. And an app running as root, once taken over, costs you the whole machine."
    - "Opening 8080 lets outsiders reach the app over plain HTTP, bypassing Nginx's TLS. The redirect stays wrong."
    - "Timeouts are unrelated: the app does not know the original request was HTTPS, so it redirects to `http://` however long it waits."
---

## Short answer

Embedded Tomcat **can face the Internet directly**, but **Nginx** does the front-door work better: **TLS**, **static files**, **buffering slow clients**, compression, rate limiting, **load balancing** across instances. The app listens only on internal port 8080.

```mermaid
flowchart TD
  C["Client HTTPS"] -->|"443"| N["Nginx: TLS, gzip, rate limit"]
  N -->|"/static/"| F["Static files from disk"]
  N -->|"upstream + X-Forwarded-*"| A1["Spring Boot :8080"]
  N --> A2["Spring Boot :8081"]
```



**3 points to say:**

1. Nginx handles TLS, static files, slow clients.
2. The JVM runs as a normal user on 8080.
3. Configure forwarded headers on both sides.

## 1. What does Nginx take on?

Like a hotel receptionist: greets guests, checks papers, gives directions, so the chef (app) just cooks.

| Job | Why Nginx does it better |
|---|---|
| TLS, HTTP/2 | configured in one place, certificates renewed automatically |
| Static files | no JVM memory used |
| Slow clients, uploads | reads the full request first, so Tomcat threads aren't held |
| Several instances | load balancing, draining one instance during deploys |

Ports under 1024 need root, so Nginx holds 80/443 and the JVM runs as a normal user.

## 2. A minimal config?

```nginx
upstream app { server 127.0.0.1:8080; server 127.0.0.1:8081; }
server {
  listen 443 ssl; http2 on;
  location / {
    proxy_pass http://app;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Host $host;                                  # without it the app sees Host "app"
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;  # the real client IP
  }
}
```

Nginx calls the app over HTTP, so the app only knows the user came via HTTPS from `X-Forwarded-Proto`. Spring Boot must be set to read it (`server.forward-headers-strategy=native`), or it redirects to `http://`.

## Follow-up questions

- **On Kubernetes, Nginx next to every app?** Usually not; an Ingress or cloud load balancer already sits at the front.
- **Changing config without downtime?** `nginx -t && nginx -s reload`.
- **Users see 502 on every app deploy?** Nginx calls in while the app restarts. Run two instances and restart one at a time; a request over 60 seconds gets a 504 from `proxy_read_timeout`.
- **Trap:** "With Nginx in front, the app needs no timeouts." The app still needs its own timeouts for the DB and outbound calls.
