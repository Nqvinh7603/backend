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

CoreDNS turns the Service name into a ClusterIP, a virtual IP. Network rules on each node (kube-proxy or eBPF) rewrite that virtual IP to the IP of a ready pod.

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

## 1. The steps from DNS name to pod IP

The code calls `http://order/orders`. The name `order` takes four steps to become a connection to the right pod:

1. The app does a DNS lookup, and `order` is expanded to `order.shop.svc.cluster.local`.
2. CoreDNS returns the ClusterIP, say `10.96.12.7`.
3. The app opens a connection to `10.96.12.7:80`.
4. A rule on the node picks a ready pod and rewrites the target to `10.244.3.15:8080`.

Step 4 happens on the caller's own node, with no central proxy in the path. The pod list comes from EndpointSlices that Kubernetes keeps up to date, so the app has no need to register with Eureka.

## 2. Why gRPC sends every request to one pod

The pod is chosen when the connection opens. gRPC opens one HTTP/2 connection and keeps using it, so every request from that client goes to the same pod. With 5 pods, the other four sit idle.

The simplest fix is a headless Service (`clusterIP: None`): DNS returns each pod's IP and the gRPC client spreads calls itself with `round_robin`. If many services have this problem, a service mesh is worth the effort, since it balances per request without touching each client.

## 3. `ExternalName` Services for addresses outside the cluster

An `ExternalName` Service has no pods. DNS returns another domain name, which is handy for giving an external database or API an internal name.

## Follow-up questions

- **Can't reach a service, where do you look?** `kubectl get endpointslice`. Empty means a wrong label or no ready pod.
- **What happens when a pod dies?** It is removed from the EndpointSlice, and the rules on each node follow within seconds.
- **Trap:** Planning capacity as 5 pods at 20% each goes wrong when clients hold connections open. That figure is roughly right only if every request opens a new one.
