---
title: "How do L4 and L7 load balancers differ, and why do new pods get no traffic when you scale a gRPC service?"
level: mid
access: pro
order: 420
subtopic: failure-handling
tags: [load-balancer, networking, grpc, kubernetes]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls, giao-tiep-dong-bo-rest-grpc-http2]
related: [http2-http3-vs-http1, rest-vs-grpc-vs-graphql, http-vs-https-tls-handshake]
quiz:
  question: "You scale a gRPC service from 3 to 6 pods behind an L4 load balancer (kube-proxy), but the new pods get almost no requests. Why?"
  options:
    - "L4 reads gRPC headers and deliberately keeps requests on warm-cache pods"
    - "gRPC sends requests over a long-lived HTTP/2 connection; L4 only balances when connections open"
    - "gRPC runs over UDP, so the load balancer cannot spread it"
    - "HTTP/2 limits each client to calling at most 3 servers"
  answer: 1
  why: "L4 balances per connection and never sees individual requests; gRPC clients keep their old connections, so every request still hits old pods. Fix with client-side LB, an L7 proxy or `MAX_CONNECTION_AGE`."
  wrong:
    - "L4 only looks at IP and port; it reads no HTTP/2 or gRPC header, so it knows nothing about requests or caches."
    - "gRPC runs on HTTP/2, which is TCP. An L4 load balancer spreads TCP connections just fine."
    - "HTTP/2 has no such limit. The client simply keeps using the connections it already opened to the 3 old pods."
---

## Short answer

**L4** balances by **connection**, without reading content, very fast. **L7** understands HTTP and balances **each request**: routing by path, header, retries.

```mermaid
flowchart TD
  C["gRPC client"] -->|"1 HTTP/2 connection"| L4["L4: kube-proxy"]
  L4 --> O["old pods get everything"]
  L4 -.->|"no requests"| N["new pods idle"]
  C -->|"via L7 or mesh"| L7["split every request"]
  L7 --> A["all pods receive"]
```


**3 points to say:**

1. L4 per connection, L7 per request.
2. gRPC uses one long-lived connection.
3. Behind L4, new pods get almost no traffic.

## 1. How do L4 and L7 differ?

Like lanes at a building gate: L4 only looks at the number plate to pick a lane, L7 opens the letter to see which office it's for.

| | L4 (NLB, kube-proxy) | L7 (ALB, Nginx, Envoy) |
|---|---|---|
| Balances by | Connection | Request |
| Sees | IP, port | URL, headers, cookies |
| Features | Few, very fast | Routing, retries, canary |

## 2. Why do new gRPC pods get no work?

gRPC runs on **HTTP/2**: the client opens **one long-lived connection** and sends every request over it. L4 only balances **when a connection opens**, so existing clients stay stuck to the old pods.

## 3. How do you fix it?

- **Client-side load balancing**: a headless Service + the `round_robin` policy in the gRPC client.
- **An L7 proxy or service mesh** (Envoy, Istio) splits each request.
- **`MAX_CONNECTION_AGE`** on the server: forces clients to reconnect periodically.

## Follow-up questions

- **When do you pick L4?** Non-HTTP protocols (DB, Kafka), very high speed, or keeping the client IP.
- **How do you spot uneven load?** Requests per second per pod after scaling.
- **Trap:** "Add pods and load spreads evenly." Only for new connections.
