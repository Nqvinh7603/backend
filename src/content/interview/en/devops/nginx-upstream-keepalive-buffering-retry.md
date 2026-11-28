---
title: "Configuring Nginx upstreams for production: what matters for keepalive, buffering, retries and DNS?"
level: senior
access: pro
order: 220
tags: [nginx, load-balancing, performance]
posts: [reverse-proxy-nginx-routing]
related: [reverse-proxy-vs-forward-proxy, nginx-location-proxy-pass-rules, zero-downtime-rolling-update-graceful-shutdown]
---

## Short answer

Enable **keepalive to upstreams** to reuse connections (needs `keepalive N`, `proxy_http_version 1.1`, and clearing the `Connection` header). **Turn off buffering** for SSE/streaming. Let the proxy **retry only when safe**: connection errors before sending are fine, timeouts after sending only for idempotent requests. And remember: open-source Nginx **resolves upstream names once** at start/reload, so a backend changing IP produces 502s.

## 1. How do you enable keepalive?

```nginx
upstream backend {
    server app1:8080 max_fails=3 fail_timeout=10s;
    server app2:8080;
    keepalive 32;                  # IDLE connections kept per worker
}
location / {
    proxy_pass http://backend;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
}
```

- By default Nginx talks **HTTP/1.0 + `Connection: close`** to upstreams: a new TCP connection per request, more CPU, more latency, **port exhaustion** (TIME_WAIT).
- Nginx's keepalive idle timeout must be **shorter than the backend's**, so it never sends on a connection the backend just closed.

## 2. How does buffering break SSE?

- `proxy_buffering on` (default) collects the response in buffers before sending: it frees the backend quickly when clients are slow.
- But it makes **SSE arrive in big chunks**.
- Fix: `proxy_buffering off;` for that location, or have the backend send `X-Accel-Buffering: no`; raise `proxy_read_timeout` for long connections.

## 3. When are proxy retries safe?

- `proxy_next_upstream error timeout` tries another server.
- Since **1.9.13**, Nginx by default **doesn't retry POST/PATCH/LOCK already sent** (you must enable `non_idempotent`), because the backend may have processed it.
- Cap `proxy_next_upstream_tries` so retries don't amplify load when the whole cluster is overloaded.

## 4. What if the backend's IP changes?

A redeployed container gets a new IP, but Nginx keeps the old one. Fix with one of:

- Point at a name with **a stable IP** (a Kubernetes Service).
- `resolver` + a variable in `proxy_pass`.
- The **`resolve`** parameter in `upstream` (open source since **1.27.3**).
- Reload Nginx as part of the deploy.

## Summary

- Keepalive: `keepalive N` + HTTP/1.1 + clear `Connection`.
- Turn off buffering for SSE.
- Don't retry non-idempotent requests; cap the attempts.
- Upstream names resolve only at start, unless you use `resolve`.

## Follow-up questions

- **Which balancing algorithm?** Round robin by default, `least_conn` for long uneven requests, `hash` for stickiness.
- **Health checks?** Passive (`max_fails`) is built in; active needs Nginx Plus or HAProxy/Envoy.
- **Trap:** "`keepalive` in `upstream` is the max number of connections." It's the number of **idle** connections cached per worker.

::::deep[Retries at several layers multiply load]
Proxy retries 2 times, the client 3 times, the downstream service 3 times: one failing request can become 18 calls to the layer below, right when it's weakest (a retry storm). Pick **one layer** to own retries (usually closest to the failure), let the others fail fast, and cap it with a retry budget.
::::
