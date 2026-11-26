---
title: "How do L4 and L7 load balancers differ, and why do new pods get no traffic when you scale a gRPC service?"
level: mid
access: pro
order: 160
tags: [load-balancer, networking, grpc, kubernetes]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, giao-tiep-dong-bo-rest-grpc-http2]
related: [http2-http3-vs-http1, rest-vs-grpc-vs-graphql, http-vs-https-tls-handshake]
---

## Short answer

L4 balances TCP/UDP connections (IP + port) without reading content, so it's very fast and protocol-agnostic. L7 understands HTTP: it routes by path/header, terminates TLS, retries, rate-limits and balances **per request**. gRPC uses one long-lived HTTP/2 connection and multiplexes every request over it; a Kubernetes Service (kube-proxy) is L4, so clients stay pinned to the 3 old pods and the 7 new ones get almost nothing.

## Deep dive

| | L4 (NLB, kube-proxy, HAProxy TCP) | L7 (ALB, Nginx, Envoy) |
|---|---|---|
| Balancing unit | Connection | Request |
| Sees | IP, port | URL, headers, cookies, body |
| TLS | Usually pass-through | Terminate, re-encrypt |
| Features | Few, very low latency | Routing, retries, auth, canary, observability |
| Cost | Low | Higher (HTTP parsing) |

### When to pick which
- L4: non-HTTP protocols (DBs, MQTT, Kafka), very high throughput, preserving the client IP, or end-to-end TLS.
- L7: HTTP APIs needing path routing, header-based canaries, WAF, and especially gRPC/HTTP/2 that needs per-request balancing.

### Fixing the gRPC case
1. **Client-side LB**: a headless Service (DNS returns every pod IP) + the `round_robin` policy in the gRPC client; it needs to refresh the list as pods change.
2. **L7 proxy / service mesh** (Envoy, Istio, Linkerd): the proxy holds connections to every pod and spreads individual requests.
3. **`MAX_CONNECTION_AGE`** on the server (e.g. 5 minutes): forces clients to reconnect periodically and rebalance — simple but converges slowly.

The same issue hits large HTTP/1.1 keep-alive pools or DB connection pools behind L4, just less visibly.

## Tips & follow-ups

- Follow-up: balancing algorithms? Round robin, least connections, least request / P2C (Envoy), consistent hashing for cache affinity.
- Senior point: L7 adds a hop and a failure point; LB health checks, outlier detection and timeouts must line up with the app's.
- Measure the spread: RPS per pod; a clear skew after scaling is the signature of connection-level balancing.
- **Common misconception:** add pods and load spreads evenly. Only new connections spread; long-lived ones stay on the old pods.
