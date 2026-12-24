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

A **Service** gives pods a stable address (layer 4). **NodePort** opens a port on every node; **LoadBalancer** asks the cloud for a dedicated LB. **Ingress** is a shared HTTP entry (layer 7), routing by **host and path**.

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

## 1. How do the four types differ?

Like a building: ClusterIP is an internal room number, NodePort a side door on every floor, LoadBalancer a dedicated front gate, Ingress a receptionist who directs visitors by the name they ask for.

| Type | Who can call it | Use when |
| --- | --- | --- |
| ClusterIP | inside the cluster | default for internal services |
| NodePort | `node-IP:30000-32767` | labs, on-prem with your own LB |
| LoadBalancer | Internet via cloud LB | non-HTTP TCP |
| Ingress / Gateway | Internet, by host and path | many HTTP APIs |

## 2. How does Ingress work?

An Ingress object is only **rules**. You install an **Ingress controller** (Traefik, HAProxy, your cloud's controller) to read them and forward requests. The community ingress-nginx project stopped maintenance in March 2026, so clusters still using it need a migration plan.

## 3. What does the Gateway API add?

It's Ingress's GA successor: it separates the **Gateway** (infra team owns the entry and TLS) from **HTTPRoute** (app teams declare their routes), and supports weighted traffic splits for canaries without controller-specific annotations.

## Follow-up questions

- **Where does TLS terminate?** Usually at the Ingress, with certs renewed by cert-manager.
- **Spring Boot behind Ingress getting the client IP?** `server.forward-headers-strategy=framework`.
- **Trap:** "Create an Ingress and it works." Without a controller, the Ingress just sits there unread.
