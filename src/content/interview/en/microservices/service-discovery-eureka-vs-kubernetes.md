---
title: "How does service discovery work? How does Eureka differ from a Kubernetes Service?"
level: mid
access: pro
order: 220
subtopic: communication
tags: [service-discovery, eureka, kubernetes, spring-cloud]
posts: [microservices-ranh-gioi-service, spring-cloud-config-discovery-gateway]
related: [api-gateway-spring-cloud-gateway, spring-cloud-config-runtime-refresh, timeout-retry-backoff-jitter, kubernetes-service-discovery-dns]
---

## Short answer

**Service discovery** lets a service find the addresses of another service's **live** instances, since IPs change constantly with scaling and restarts. **Client-side** (Eureka, Consul): the caller downloads the registry and **picks an instance itself**. **Server-side** (Kubernetes Service, a load balancer): call a **fixed name** and the infrastructure picks. On Kubernetes you usually **don't need Eureka** anymore.

## 1. How does Eureka work?

- It's just a **registry**; it doesn't forward requests.
- Services register themselves and **heartbeat every 30 seconds**; no heartbeat for **90 seconds** and the lease expires.
- Callers **cache the registry** (refreshed ~every 30 seconds) and pick instances via **Spring Cloud LoadBalancer**.
- It favours **availability (AP)**: servers replicate asynchronously; if heartbeats drop below **85%** of expected, it enters **self-preservation** and evicts nobody.

```java
@Bean @LoadBalanced
RestClient.Builder restClientBuilder() { return RestClient.builder(); }
// http://order-service/orders → the interceptor swaps in one instance's IP:port
```

Without `@LoadBalanced`, `order-service` is resolved by DNS like a normal hostname → **`UnknownHostException`**.

## 2. Why do errors continue minutes after an instance crashes?

- A crash **doesn't deregister**: 90-second lease + server cache + client/LoadBalancer cache ~30 seconds, plus self-preservation.
- Fix it **on the caller**: short connect timeouts, **retry on another instance** (idempotent requests only), Actuator health checks, **graceful shutdown** to deregister on stop.

## 3. And on Kubernetes?

**Service + DNS** already do discovery and load balancing, and readiness probes remove failing pods almost instantly, so adding Eureka only creates two registries that can drift. Eureka/Consul still help when **mixing VMs and clusters** during a migration. The path from DNS name to pod is in [Service discovery in Kubernetes](/en/interview/devops/kubernetes-service-discovery-dns/).

## Summary

- Discovery: finding live instances when IPs keep changing.
- Eureka: an AP registry, 30s heartbeats, 90s leases, client-side choice.
- Registries always lag: resilience belongs in the caller.
- On Kubernetes, use Services + readiness and drop Eureka.

## Follow-up questions

- **What does client-side load balancing buy you?** One fewer hop, zone-aware choice, retries on another instance.
- **Is Ribbon still used?** No, it's retired; Spring Cloud LoadBalancer replaced it.
- **Trap:** "Eureka is a load balancer or proxy." It only returns a list; requests go straight from client to instance.

::::deep[Self-preservation and why Eureka chooses AP]
When the network between the Eureka server and many instances gets flaky, heartbeats drop sharply even though the instances are alive. Evicting them all would leave clients with nobody to call. Self-preservation chooses **a possibly stale registry** over an empty one: better to call a dead instance occasionally (callers can retry) than to have no instances at all. That's why caller-side resilience is mandatory.
::::

::::deep[Client-side vs server-side discovery at a glance]
| Criterion | Client-side (Eureka + Spring Cloud LoadBalancer) | Server-side (Kubernetes Service, ALB) |
|---|---|---|
| Who picks the instance | A library inside the caller | Infrastructure in between |
| Hops | Straight to the instance | One extra hop (with kube-proxy, practically none) |
| Polyglot | Each language needs its own client | The caller only needs a DNS name |
| Customisation | Zone-aware choice, easy retry on another instance | Limited to what the LB/mesh offers |

The trend today favours server-side because Kubernetes has it built in; when you need smarter algorithms (least request, per-instance retries), use a service mesh rather than going back to client-side.
::::
