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

A Pod is one or a few containers sharing an IP. A Deployment keeps the right number of pods at the right version. A Service gives them one fixed name and IP to be called by.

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

1. A replaced pod gets a new IP.
2. A Deployment keeps the count.
3. A Service gives a stable name.

## 1. The ReplicaSet recreates a deleted pod

Run `kubectl delete pod` and a few seconds later another pod has taken its place. The ReplicaSet created by the Deployment saw one missing and started a new one. That pod has a new name and a new IP, so anyone still holding the old IP is calling nothing.

That is why you don't create bare pods in production: when one dies, nobody brings it back. Use a Deployment for stateless apps, a StatefulSet when a pod needs a fixed name and disk, and a Job for work that runs once.

## 2. A Service finds pods by label

```yaml
kind: Service
spec:
  selector: { app: order }
  ports: [{ port: 80, targetPort: 8080 }]
```

This Service listens on port 80 and forwards to port 8080 of the pods labelled `app: order`, choosing only ready ones. If calls fail, look at the pods it can see:

```bash
kubectl get endpointslices -l kubernetes.io/service-name=order
```

An empty list means the label doesn't match, or no pod is ready yet.

## 3. Exposing a service with Ingress, LoadBalancer or NodePort

The default type, `ClusterIP`, is reachable only from inside. For an HTTP API I'd pick Ingress or the Gateway API: one shared entrance that routes to many services by host and path.

`LoadBalancer` asks the cloud for a separate load balancer per service, so the bill grows with every service. `NodePort` opens a port on every node and is mostly for testing.

## Follow-up questions

- **How do you call a service in another namespace?** Use `order.shop`, or the full `order.shop.svc.cluster.local`, where `shop` is the namespace.
- **When is Kubernetes overkill?** For a few services on one or two machines, Docker Compose or a managed container service is much cheaper.
- **Trap:** Put a pod IP in a config file and it works today, then breaks the next time the pod is replaced. Always call the Service name.
