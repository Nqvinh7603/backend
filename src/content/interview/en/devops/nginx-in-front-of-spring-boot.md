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

Embedded Tomcat can face the Internet on its own. You put Nginx in front so it takes care of TLS, static files, slow clients and load balancing.

```mermaid
flowchart TD
  C["Client HTTPS"] -->|"443"| N["Nginx: TLS, gzip, rate limit"]
  N -->|"/static/"| F["Static files from disk"]
  N -->|"upstream + X-Forwarded-*"| A1["Spring Boot :8080"]
  N --> A2["Spring Boot :8081"]
```

**3 points to say:**

1. Nginx handles TLS and static files.
2. The JVM runs as a normal user.
3. Configure forwarded headers on both sides.

## 1. Nginx handles slow clients, static files and TLS

Uploading a photo over a weak network can take a full minute. If Tomcat is on the outside, one thread sits reading for that minute, and a few hundred users take every thread. Nginx by default receives the full request before passing it on, so Tomcat is only busy during the real work.

Nginx also serves static files straight from disk without touching the JVM. The TLS certificate is set up and renewed in one place.

On Linux, ports under 1024 normally need root. Nginx holds 80 and 443 while the app listens on 8080 as a normal user, so taking over the app doesn't hand over the machine.

## 2. Load balancing two instances with Nginx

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

The `upstream` block splits requests between ports 8080 and 8081. During a deploy you restart one port at a time while the other keeps answering.

## 3. Fixing redirects to `http://` with `X-Forwarded-Proto`

Nginx has removed TLS and calls the app over HTTP, so the app believes the user came over HTTP too. `X-Forwarded-Proto` carries the real scheme across. Spring Boot has to be told to read it with `server.forward-headers-strategy=native`; miss either side and the redirect stays wrong.

Keep 8080 closed to the outside: anyone calling it directly is on plain HTTP and skips Nginx's TLS.

## Follow-up questions

- **On Kubernetes, do you need Nginx next to every app?** Usually not; an Ingress or cloud load balancer is already there.
- **How do you change the config without downtime?** `nginx -t && nginx -s reload`.
- **How does a 502 differ from a 504?** 502 means Nginx couldn't reach the app, for example during a restart. 504 means the app didn't answer within `proxy_read_timeout`, 60 seconds by default.
- **Trap:** If you drop timeouts in the app because Nginx is there, a hung DB gets users a 504 while the Tomcat threads stay stuck behind it.
