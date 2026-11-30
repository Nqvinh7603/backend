---
title: "How do L4 and L7 load balancers differ, and why do new pods get no traffic when you scale a gRPC service?"
level: mid
access: pro
order: 420
subtopic: failure-handling
tags: [load-balancer, networking, grpc, kubernetes]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, giao-tiep-dong-bo-rest-grpc-http2]
related: [http2-http3-vs-http1, rest-vs-grpc-vs-graphql, http-vs-https-tls-handshake]
---

## Short answer

**L4** balances by TCP/UDP **connection** (IP + port) without reading content: very fast, works for any protocol. **L7** understands HTTP: routes by path/header, terminates TLS, retries, rate-limits and balances **per request**. **gRPC** uses **one long-lived HTTP/2 connection** and multiplexes every request over it; a Kubernetes Service (kube-proxy) is L4, so clients stay stuck on the 3 old pods and the 7 new ones get almost no traffic.

## 1. How do L4 and L7 differ?

| Criterion | L4 (NLB, kube-proxy, HAProxy TCP) | L7 (ALB, Nginx, Envoy) |
|---|---|---|
| Balancing unit | Connection | Request |
| Sees | IP, port | URL, headers, cookies, body |
| TLS | Usually pass-through | Terminate, re-encrypt |
| Features | Few, very low latency | Routing, retries, auth, canaries, observability |
| Cost | Low | Higher (HTTP parsing) |

## 2. When do you pick which?

- **L4**: non-HTTP protocols (DBs, MQTT, Kafka), very high throughput, preserving client IPs, end-to-end TLS.
- **L7**: HTTP APIs needing path routing, header-based canaries, a WAF; especially **gRPC/HTTP/2**, which needs per-request balancing.

## 3. How do you fix the gRPC problem?

1. **Client-side LB**: a headless Service (DNS returns every pod IP) + the `round_robin` policy in the gRPC client; the list must refresh as pods change.
2. **An L7 proxy / service mesh** (Envoy, Istio, Linkerd): the proxy connects to every pod and spreads individual requests.
3. **Server-side `MAX_CONNECTION_AGE`** (e.g. 5 minutes): forces clients to reconnect periodically and gradually even out; simple but slow to converge.

The same thing happens with large HTTP/1.1 keep-alive pools or DB connection pools behind L4, just less visibly.

## Summary

- L4: per connection, fast, HTTP-blind.
- L7: per request, routing, TLS, retries.
- gRPC behind L4: long-lived connections stick to old pods.
- Fix: client-side LB, a service mesh, or `MAX_CONNECTION_AGE`.

## Follow-up questions

- **Which balancing algorithms?** Round robin, least connections, least request/P2C (Envoy), consistent hashing for cache affinity.
- **What does L7 cost?** An extra hop and a failure point; LB health checks, outlier detection and timeouts must match the app.
- **Spotting uneven distribution?** Per-pod RPS metrics; a clear skew after scaling signals connection-level balancing.
- **Trap:** "Adding pods spreads the load automatically." Only for new connections; long-lived ones stay on the old pods.

::::deep[Deployment forms, stacking L4 in front of L7, and TLS at L4]
- **Hardware** (F5 BIG-IP): very fast, expensive, inflexible; still seen in banks and private datacenters.
- **Software** (Nginx, HAProxy, Envoy, Traefik): runs on ordinary machines, configured as code.
- **Cloud** (AWS ALB/NLB, GCP Load Balancing, Cloudflare): scales itself, pay per use; on a cloud it's usually the first choice.

Large systems often **stack them**: an outermost L4 layer (anycast, NLB) spreads connections over an L7 fleet (Envoy/Nginx), which then reads host, path and headers to route to services.

L4 **doesn't have to pass TLS through**: AWS NLB has TLS listeners that terminate right at L4; the difference is that it still can't route on HTTP content afterwards.
::::
