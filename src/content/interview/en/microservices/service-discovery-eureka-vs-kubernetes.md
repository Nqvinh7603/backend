---
title: "How does service discovery work? How does Eureka differ from a Kubernetes Service?"
level: mid
access: pro
order: 220
subtopic: communication
tags: [service-discovery, eureka, kubernetes, spring-cloud]
posts: [microservices-ranh-gioi-service, spring-cloud-config-discovery-gateway]
related: [api-gateway-spring-cloud-gateway, spring-cloud-config-runtime-refresh, timeout-retry-backoff-jitter, kubernetes-service-discovery-dns]
quiz:
  question: "The whole system runs on Kubernetes. Should you add Eureka so services can find each other?"
  options:
    - "Usually not: call the Service name, Kubernetes picks pods that passed readiness"
    - "Yes, because Kubernetes does not know which pods are ready for traffic"
    - "Yes, because without Eureka calls to a service name are not load balanced"
    - "Yes, because pod IPs are fixed, so Eureka must remember each one"
  answer: 0
  why: "Kubernetes Service + DNS + readiness probes already give server-side discovery: call a stable name, the platform picks a live pod. Eureka is only worth it when mixing VMs and the cluster."
  wrong:
    - "Kubernetes knows through readiness probes: a pod that is not ready is removed from the Service endpoints."
    - "A Kubernetes Service already spreads connections across the ready pods behind it, with no Eureka."
    - "Pod IPs change whenever a pod is recreated. That is exactly why you call the stable Service name instead."
---

## Short answer

Service discovery finds live instances while IPs keep changing. With Eureka, the caller downloads a registry and picks one itself. With Kubernetes, the caller uses a fixed Service name and the platform picks the pod.

```mermaid
flowchart TD
  C["Caller"] -->|"client-side"| E["Eureka: download registry"]
  E -->|"pick an instance"| I["Live instance"]
  C -->|"server-side"| K["Kubernetes Service, fixed name"]
  K -->|"platform picks a pod"| I
```

**3 points to say:**

1. Eureka is just a registry, always stale.
2. Callers need timeouts and retries.
3. On Kubernetes, drop Eureka.

## 1. `UnknownHostException` from a missing `@LoadBalanced`

You usually see `UnknownHostException: order-service` after creating a `RestClient.Builder` without `@LoadBalanced`: `order-service` gets looked up in DNS like an ordinary hostname.

```java
@Bean @LoadBalanced
RestClient.Builder restClientBuilder() { return RestClient.builder(); }
// http://order-service/orders → replaced with one instance's IP:port
```

With the annotation, Spring Cloud LoadBalancer takes the instance list downloaded from Eureka, picks one and swaps the name for its IP. The list exists because every service registers itself at startup and sends a heartbeat every 30 seconds. After 90 seconds of silence it counts as expired.

## 2. Why Eureka still returns dead instances

A killed process has no chance to deregister. Eureka waits out the 90 seconds, then caches on the server and in the caller add more, so requests can still hit the dead IP minutes later.

The fix belongs in the caller: a short connect timeout, then another instance on failure, retrying idempotent requests only. When deploying, shut down gracefully so the instance can deregister.

## 3. Service discovery on Kubernetes

The caller just uses `http://order-service`. DNS returns the Service's address and connections are spread over the pods behind it. Pod IPs change on every recreation, but the name stays. A pod that fails its readiness probe several times in a row, some tens of seconds, is taken off the list.

Running Eureka here as well gives you two registries that drift apart. Keep it only while part of the system still runs on VMs outside the cluster.

## Follow-up questions

- **Is Ribbon still used?** No, it's retired; Spring Cloud LoadBalancer replaces it.
- **What do you gain by picking the instance in the client?** One less hop, and you can prefer instances in the same zone.
- **Trap:** Calling Eureka a load balancer or a proxy mixes up its role. It only returns a list; requests go straight from client to instance.
