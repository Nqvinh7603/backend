---
title: "How does service discovery work? How does Eureka differ from a Kubernetes Service?"
level: mid
access: pro
order: 40
tags: [service-discovery, eureka, kubernetes, spring-cloud]
posts: [microservices-ranh-gioi-service, spring-cloud-config-discovery-gateway]
related: [api-gateway-spring-cloud-gateway, spring-cloud-config-runtime-refresh, timeout-retry-backoff-jitter]
---

## Short answer

Service discovery lets a service find the live instances of another service, because IPs change constantly as things scale and restart. Client-side (Eureka, Consul): the caller downloads the registry and picks an instance itself. Server-side (Kubernetes Service, a load balancer): you call a stable name and the infrastructure picks the instance. On Kubernetes you usually don't need Eureka.

## Deep dive

### Eureka

Eureka is only a directory; it never forwards requests. Services register themselves and heartbeat every 30 seconds; after 90 seconds without a heartbeat the lease expires. Callers cache the registry (refresh ~30 seconds) and pick an instance through Spring Cloud LoadBalancer. Eureka favours availability (AP): servers replicate asynchronously, so data can be stale; if heartbeats drop below 85% of the expected rate it enters **self-preservation** and evicts nobody.

```java
@Bean @LoadBalanced
RestClient.Builder restClientBuilder() { return RestClient.builder(); }
// http://order-service/orders -> interceptor swaps in an instance's IP:port
```

Without `@LoadBalanced`, `order-service` is resolved through DNS like any hostname → `UnknownHostException`.

### Why do requests still fail minutes after an instance crashed?

A crash doesn't deregister: 90 seconds of lease + server cache + ~30 seconds of client/LoadBalancer cache, plus self-preservation, so traffic keeps hitting the dead instance. Fix it on the caller side: short connect timeouts and retry on another instance (idempotent requests only), Actuator health checks, graceful shutdown so instances deregister when stopping.

### On Kubernetes

Service + DNS already provide discovery and load balancing; readiness probes pull failing pods from endpoints almost immediately. Running two discovery systems side by side just adds ways to disagree. Eureka/Consul still help when a system mixes VMs and clusters during a migration.

## Tips & follow-ups

- Follow-up: "What does client-side load balancing buy you?" → one fewer hop, zone-aware picks, retry on another instance.
- Senior angle: discovery is always somewhat stale; resilience belongs in the caller (timeouts, retries, circuit breakers), not in a perfectly accurate registry.
- Know what was retired: Ribbon was replaced by Spring Cloud LoadBalancer.
- **Common misconception:** Eureka is a load balancer or proxy. It only returns a list; requests go straight from client to instance.
