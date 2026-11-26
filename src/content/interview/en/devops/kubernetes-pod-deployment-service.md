---
title: "What are a Pod, a Deployment and a Service in Kubernetes? How do you expose a service outside the cluster?"
level: junior
access: free
order: 70
tags: [kubernetes, pod, service]
posts: [kubernetes-cho-backend-dev]
related: [kubernetes-readiness-liveness-probes, kubernetes-requests-limits-jvm-hpa, zero-downtime-rolling-update-graceful-shutdown]
---

## Short answer

A Pod is the smallest unit Kubernetes schedules: one or a few containers sharing a network namespace (same IP, `localhost`) and volumes. A Deployment manages ReplicaSets to keep N pods of the right version running and drives rolling updates. A Service is a stable address (ClusterIP + DNS) that load-balances across pods matching a label selector, because pod IPs change every time a pod is recreated.

## Deep dive

### Why not run containers directly

A Pod groups containers that must live together (app + sidecar proxy/log agent), sharing an IP and lifecycle. Pods are cattle: when one dies it is replaced by a new pod with a new IP, so in production you never create bare pods but always go through a controller (Deployment for stateless apps, StatefulSet for things needing stable identity, Job/CronJob for run-to-completion tasks).

### Services and exposure

| Option | Use when |
|---|---|
| `ClusterIP` (default) | Internal calls: `http://order-service.shop.svc.cluster.local` |
| `NodePort` | Opens a 30000–32767 port on every node, mostly for testing |
| `LoadBalancer` | The cloud provisions a dedicated L4 load balancer per service, costly with many services |
| Ingress / Gateway API | One shared L7 entry point, host/path routing, TLS termination |

A Service only sends traffic to **ready** pods: a pod's endpoint is removed when its readiness probe fails.

```yaml
kind: Service
spec:
  selector: { app: order }
  ports: [{ port: 80, targetPort: 8080 }]
```

## Tips & follow-ups

- Follow-up: "Deployment vs StatefulSet?" — a StatefulSet gives stable pod names (`db-0`), a volume per pod and ordered startup.
- Strong signal: Gateway API is the successor to Ingress and separates infrastructure and application team roles.
- Service unreachable? `kubectl get endpoints` shows whether any ready pod matches the selector.
- **Common misconception:** a Service is a proxy process; in reality kube-proxy (iptables/IPVS) or eBPF programs rules on every node, with no extra hop.
