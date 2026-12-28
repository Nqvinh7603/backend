---
status: hidden
title: "How does Ingress differ from NodePort and LoadBalancer Services? How do you expose 10 HTTP services?"
level: mid
access: pro
order: 530
subtopic: kubernetes
tags: [kubernetes, ingress, gateway-api, service]
posts: [kubernetes-cho-backend-dev-phan-2, kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, kubernetes-service-discovery-dns, nginx-in-front-of-spring-boot]
quiz:
  question: "A team runs 10 HTTP APIs in the cloud, each as a `type: LoadBalancer` Service. What's the best proposal?"
  options:
    - "Switch them all to NodePort to open ports directly on every node"
    - "Keep it; one load balancer per service is the only standard way"
    - "Merge the 10 services into one Deployment so one Service is enough"
    - "One Ingress or Gateway routing by host and path, Services as ClusterIP"
  answer: 3
  why: "Each LoadBalancer is a separately billed cloud load balancer. One shared HTTP entry routes by host and path and keeps TLS in one place; NodePort opens odd ports on every node."
  wrong:
    - "Clients would need node IPs and an odd port per API. NodePort gives no TLS and no routing by host or path either."
    - "Each LoadBalancer Service is a separately billed cloud load balancer. An Ingress lets all 10 APIs share one."
    - "Ten APIs are ten different apps that deploy and scale separately. Merging Deployments does not solve the entry point."
---

## Short answer

A Service gives pods a stable address at layer 4. NodePort opens a port on every node, and LoadBalancer asks the cloud for a dedicated LB. Ingress is a shared HTTP entry at layer 7, routing by host and path.

```mermaid
flowchart TD
  U["Client"] --> LB["One load balancer"]
  LB --> G["Ingress / Gateway<br/>TLS, host, path"]
  G -->|"/orders"| S1["Service orders<br/>ClusterIP"]
  G -->|"/users"| S2["Service users<br/>ClusterIP"]
```

**3 points to say:**

1. Service is layer 4, Ingress layer 7.
2. Many HTTP APIs: one entry point.
3. Ingress needs a controller.

## 1. Using one Ingress for many HTTP APIs

Say you have ten APIs. Make all ten Services `type: LoadBalancer` and the cloud creates ten load balancers, bills each one, and leaves you with TLS in ten places. Switch to NodePort and clients have to call a node IP on some port between 30000 and 32767, with no TLS and no routing by path.

For HTTP APIs, leave the ten Services as ClusterIP, the default type, reachable only inside the cluster. Put one Ingress or Gateway in front: `/orders` goes one way, `/users` another, and TLS lives in one place.

You still need LoadBalancer for things that don't speak HTTP, such as a TCP broker. NodePort suits labs, or on-prem setups that already have an LB.

## 2. What the Ingress controller does

An Ingress object is only a set of rules stored in the cluster. An Ingress controller (Traefik, HAProxy, your cloud's controller) reads them and forwards requests, so install that first.

The Kubernetes community's ingress-nginx project stopped maintenance in March 2026. Clusters still on it need a migration plan, because nobody patches new vulnerabilities.

## 3. Choosing the Gateway API for new clusters

It is the successor to Ingress and is GA. The infra team owns the `Gateway` with its ports and TLS, and app teams declare an `HTTPRoute` for their own services. A 90/10 canary split is written as weights in the route; with Ingress you depend on each controller's own annotations.

## Follow-up questions

- **Where does TLS terminate?** Usually at the Ingress, with certs renewed by cert-manager.
- **Spring Boot behind Ingress getting the client IP?** `server.forward-headers-strategy=framework`.
- **Trap:** Forget the controller and `kubectl apply` still reports success for the Ingress, but no request ever gets in.
