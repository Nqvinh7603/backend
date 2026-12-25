---
status: hidden
title: "What are a Pod, a Deployment and a Service in Kubernetes? How do you expose a service outside the cluster?"
level: junior
access: pro
order: 510
subtopic: kubernetes
tier: core
tags: [kubernetes, pod, service]
posts: [kubernetes-cho-backend-dev]
related: [kubernetes-readiness-liveness-probes, kubernetes-requests-limits-jvm-hpa, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "Pods of the `order` service are replaced constantly and their IPs change every time. How should other services call `order`?"
  options:
    - "By pod IP, updated in a config file after every deploy"
    - "Through a Service: stable name and IP, routed to ready pods matching labels"
    - "Through the Deployment, because it has a fixed IP for its pods"
    - "Through the ReplicaSet, because it tracks running pods and balances load"
  answer: 1
  why: "A Service gives a stable DNS name and ClusterIP, selects pods by label, and only sends to ready pods. Deployments and ReplicaSets only keep the right number of pods at the right version; they do not receive traffic."
  wrong:
    - "Pod IPs change whenever a pod is replaced, not just on deploys, so the config file is always behind."
    - "A Deployment has no IP at all. It only keeps the right number of pods at the right version."
    - "A ReplicaSet only keeps the pod count; it has no address and balances nothing."
---

## Short answer

A **Pod** is the smallest unit: one or a few containers **sharing an IP**. A **Deployment** keeps **N pods of the right version**. A **Service** is a **stable name and IP** spreading traffic over pods, since pod IPs keep changing.

```mermaid
flowchart TD
  I["Ingress / Gateway API"] --> S["Service: ClusterIP + DNS"]
  S -->|"label selector"| P1["Pod v2"]
  S -->|"label selector"| P2["Pod v2"]
  D["Deployment"] --> R["ReplicaSet: keeps N pods"]
  R --> P1
  R --> P2
```



**3 points to say:**

1. A dead pod means a new IP.
2. A Deployment keeps the count.
3. A Service gives a stable name.

## 1. How do the three relate?

Like a coffee shop: staff (pods) take breaks and get replaced; the manager (Deployment) always keeps 3 people at the counter; the hotline number (Service) never changes whoever is on duty.

- A dead pod is replaced by a new one with a **new IP**.
- Don't create bare pods in production; always go through a Deployment (stateless apps), StatefulSet (stable identity) or Job.

## 2. How does a Service pick pods?

```yaml
kind: Service
spec:
  selector: { app: order }
  ports: [{ port: 80, targetPort: 8080 }]
```

- A Service selects pods by **label** and sends only to **ready** pods.
- Can't connect? `kubectl get endpointslices -l kubernetes.io/service-name=order` shows whether any pod matches the label and is ready.

## 3. How do you expose it outside?

| Way | Use when |
|---|---|
| `ClusterIP` (default) | calls inside the cluster |
| `NodePort` | opens a port on every node, mostly for testing |
| `LoadBalancer` | the cloud provides a dedicated load balancer, costly |
| Ingress / Gateway API | one shared entrance, routing by host and path |

## Follow-up questions

- **Calling a service in another namespace?** Use `order-service.shop`, or the full `order-service.shop.svc.cluster.local`.
- **When is Kubernetes overkill?** A few services on one or two machines: Docker Compose or a managed container service is much cheaper.
- **Trap:** "Call pod IPs directly for speed." IPs change every time a pod is replaced; always go through a Service.
