---
status: hidden
title: "How does service discovery work in Kubernetes, from the DNS name to the pod?"
level: mid
access: pro
order: 550
subtopic: kubernetes
tags: [kubernetes, service-discovery, dns, kube-proxy]
posts: [kubernetes-cho-backend-dev]
related: [service-discovery-eureka-vs-kubernetes, kubernetes-pod-deployment-service, kubernetes-readiness-liveness-probes]
quiz:
  question: "A gRPC client calls a ClusterIP Service with 5 ready pods, yet almost every request lands on one pod. Why?"
  options:
    - "CoreDNS always returns the same pod's IP to every client"
    - "kube-proxy is a central proxy that gets overloaded and forwards to one pod"
    - "ClusterIP balances per connection; gRPC keeps one long-lived HTTP/2 connection"
    - "An EndpointSlice can only hold one ready pod at a time"
  answer: 2
  why: "kube-proxy/eBPF picks a pod when a connection opens, and gRPC reuses one long-lived HTTP/2 connection, so every request goes to the same pod; use a headless Service with client-side LB or a service mesh. CoreDNS returns the ClusterIP, not pod IPs."
  wrong:
    - "CoreDNS returns the Service's ClusterIP, a virtual IP, not any pod's IP."
    - "kube-proxy does not sit in the traffic path; it only installs network rules on each node."
    - "An EndpointSlice lists every ready pod, all 5 of them here."
---

## Short answer

**CoreDNS** turns a Service name into a **ClusterIP** (a virtual IP); network rules on **each node** (kube-proxy or eBPF) rewrite that IP to a **ready** pod's IP. No proxy sits in the middle, and no Eureka is needed.

```mermaid
flowchart TD
  A["Pod calls http://order"] -->|"DNS lookup"| D["CoreDNS"]
  D -->|"returns ClusterIP"| A
  A --> K["kube-proxy / eBPF rules<br/>on that same node"]
  K -->|"DNAT"| P["IP of a ready pod"]
  E["EndpointSlice:<br/>ready pods matching selector"] --> K
```



**3 points to say:**

1. DNS: name → ClusterIP.
2. Node rules: ClusterIP → pod.
3. Load spreads per connection, not per request.

## 1. Where does a call to `http://order/orders` go?

Like dialing a switchboard: you call one shared number (ClusterIP), and it connects you to a free clerk (a ready pod).

1. The app looks up `order`, expanded to `order.shop.svc.cluster.local`.
2. **CoreDNS** returns the ClusterIP, say `10.96.12.7`.
3. The app opens a connection to `10.96.12.7:80`.
4. A rule on the node **picks a ready pod** and rewrites the target to `10.244.3.15:8080`.

## 2. How do Service types differ?

| Type | DNS returns | Use when |
|---|---|---|
| ClusterIP | one virtual IP | normal internal calls |
| Headless (`clusterIP: None`) | **each pod's** IP | StatefulSets, clients choosing pods |
| ExternalName | another domain name | an internal name for an outside service |

## 3. A common production trap?

The pod is chosen **when the connection opens**. gRPC uses **one long-lived HTTP/2 connection**, so all requests pile onto one pod even with 5 pods. Fix: a headless Service with client-side load balancing, or a service mesh.

## Follow-up questions

- **Can't reach the service?** Check `kubectl get endpointslice`: empty means a wrong label or no ready pod.
- **What happens when a pod dies?** It's removed from the list, and every node's rules update within seconds.
- **Trap:** "5 pods means each gets 20% of requests." Only if every request opens a new connection.
