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

**Service discovery** finds instances that are **alive** while IPs keep changing. **Eureka**: the caller downloads a registry and **picks itself**. **Kubernetes Service**: call a **fixed name** and the platform picks a pod, so you usually **don't need Eureka**.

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

## 1. How does Eureka work?

Like a printed phone book: quick to look up, but when someone changes number or moves, the book isn't updated yet.

- Services register themselves and send a heartbeat every **30 seconds**; silent for **90 seconds** means removal.
- Callers cache the registry and pick an instance via **Spring Cloud LoadBalancer**.

```java
@Bean @LoadBalanced
RestClient.Builder restClientBuilder() { return RestClient.builder(); }
// http://order-service/orders → replaced with one instance's IP:port
```

Without `@LoadBalanced`, `order-service` is resolved by DNS as a normal hostname: `UnknownHostException`.

## 2. An instance crashed but errors last for minutes?

- A crash doesn't deregister: the 90-second lease plus several caches can mean minutes.
- Fix it at the **caller**: short connect timeouts, retry on another instance (idempotent requests only), graceful shutdown so instances deregister.

## 3. What about Kubernetes?

**Service + DNS** already finds and balances; the **readiness probe** removes bad pods after a few failed probes (tens of seconds). Adding Eureka just creates two registries that drift apart. Eureka still pays off when mixing VMs with a cluster.

## Follow-up questions

- **Is Ribbon still used?** No, it's retired; Spring Cloud LoadBalancer replaces it.
- **What does client-side balancing give you?** One less hop, zone-aware picks, retries on another instance.
- **Trap:** "Eureka is a load balancer or proxy." It only returns a list; requests go straight from client to instance.
