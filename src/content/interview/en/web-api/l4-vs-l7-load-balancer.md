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

An L4 load balancer spreads connections and never reads the content. L7 understands HTTP, so it can spread individual requests. gRPC puts its requests on one long-lived connection, so behind L4 new pods get almost no work.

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

## 1. Scaling from 3 to 6 pods leaves the new three idle

`kubectl scale` has finished and all six pods are `Ready`, yet the requests-per-second chart still shows only three active lines. The gRPC clients opened their HTTP/2 connections earlier and send every request over them. kube-proxy picks a pod once, when a connection opens, so the old connections still lead to the old pods.

## 2. L4 sees IP and port, L7 reads the request

L4, such as NLB or kube-proxy, knows only IPs and ports and forwards packets without looking inside. It is very fast and works for any TCP protocol, including PostgreSQL and Kafka.

L7, such as ALB, Nginx or Envoy, reads URLs, headers and cookies. That lets it route by path, retry, and spread requests that share one connection. The price is extra CPU and latency. Choose L7 for HTTP and gRPC APIs, and L4 for other protocols.

## 3. Three ways to rebalance gRPC

- Let the client balance: use a headless Service so DNS returns each pod's IP, and turn on the `round_robin` policy in the gRPC client.
- Put an L7 proxy or a service mesh such as Envoy or Istio in between to split each request.
- Set `MAX_CONNECTION_AGE` on the server so old connections close periodically and clients reconnect.

Pair the first with the third. A gRPC client usually looks up DNS again only when a connection closes, so without `MAX_CONNECTION_AGE` it still doesn't know about the new pods.

## Follow-up questions

- **When do you pick L4?** For non-HTTP protocols, very low latency, or when TLS should go straight through to the app.
- **How do you spot uneven load?** Look at requests per second for each pod.
- **Trap:** Adding pods whenever CPU is high. Behind L4 only new connections reach the new pods, and the old ones stay overloaded.
