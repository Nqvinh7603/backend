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

Enable upstream keepalive to reuse connections (needs `keepalive N`, `proxy_http_version 1.1` and clearing the `Connection` header). Turn buffering off for SSE/streaming. Let the proxy retry only when safe: a connection error before sending is retryable, a timeout after sending only for idempotent requests. And remember open-source Nginx resolves upstream names once at start/reload, so a backend changing IP means 502s.

## Deep dive

### Keepalive

```nginx
upstream backend {
    server app1:8080 max_fails=3 fail_timeout=10s;
    server app2:8080;
    keepalive 32;               # idle connections cached per worker
}
location / {
    proxy_pass http://backend;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
}
```

By default Nginx talks HTTP/1.0 with `Connection: close` to upstreams, a new TCP connection per request: CPU cost, extra latency, port exhaustion (TIME_WAIT). Nginx's keepalive idle timeout must be shorter than the backend's so it never sends on a connection the backend just closed.

### Buffering and SSE

`proxy_buffering on` (default) collects the response in buffers before sending, freeing the backend quickly for slow clients, but makes SSE arrive in large chunks. Disable it for that location (`proxy_buffering off;`) or have the backend send `X-Accel-Buffering: no`; raise `proxy_read_timeout` for long-lived connections.

### Retries

`proxy_next_upstream error timeout` tries another server. Since 1.9.13 Nginx does not retry POST/PATCH/LOCK requests already sent (unless `non_idempotent` is set), because the backend may have processed them. Cap `proxy_next_upstream_tries` to avoid amplifying load when the whole cluster is overloaded.

### DNS and containers

A backend redeployed in Docker gets a new IP while Nginx keeps the old one. Fixes: point at a name with a stable IP (a Kubernetes Service), or `resolver` + a variable in `proxy_pass`, or the `resolve` parameter in `upstream` (open source since 1.27.3), or reload Nginx as part of the deploy.

## Tips & follow-ups

- Balancing algorithms: round robin by default, `least_conn` for uneven long requests, `hash` for stickiness.
- Passive health checks (`max_fails`) are built in; active health checks need Nginx Plus or HAProxy/Envoy.
- Strong signal: retries at the proxy plus the client plus the service can multiply load many times over (retry storm).
- **Common misconception:** `keepalive` in `upstream` is the maximum number of connections; it is the number of idle connections cached per worker.
