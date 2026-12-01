---
title: "What are a Pod, a Deployment and a Service in Kubernetes? How do you expose a service outside the cluster?"
level: junior
access: free
order: 410
subtopic: kubernetes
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
---

## Short answer

A **Pod** is the smallest schedulable unit: one or a few containers **sharing an IP and volumes**. A **Deployment** keeps **N pods of the right version** through a ReplicaSet and handles rolling updates. A **Service** is a **stable name and IP** load-balancing to pods matching a label, because pod IPs keep changing.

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

1. **Pod**: one or a few containers sharing a **network namespace** (`localhost`) and volumes; when a pod dies its IP changes.
2. A **Deployment** manages ReplicaSets: replaces dead pods, does **rolling updates** and rollbacks.
3. A **Service** only routes to **ready** pods matching its selector; outside the cluster use **Ingress or Gateway API**.

## 1. Why not run containers directly?

- A pod groups containers that **must live together** (app + sidecar proxy/log agent), sharing IP and lifecycle.
- Pods are "cattle": when one dies it's replaced by a new pod with **a new IP**.
- Never create bare pods in production; always go through a controller:
  - **Deployment**: stateless apps.
  - **StatefulSet**: when stable identity is needed.
  - **Job/CronJob**: tasks that run to completion.

## 2. How do you expose a service?

| Option | Use when |
|---|---|
| `ClusterIP` (default) | Internal calls: `http://order-service.shop.svc.cluster.local` |
| `NodePort` | Opens a port 30000–32767 on every node, mostly for experiments |
| `LoadBalancer` | The cloud provisions an L4 LB per service, costly with many services |
| Ingress / Gateway API | One shared L7 entry, routing by host/path, TLS termination |

## 3. How does a Service pick pods?

```yaml
kind: Service
spec:
  selector: { app: order }
  ports: [{ port: 80, targetPort: 8080 }]
```

- It sends traffic only to **ready** pods: a failing readiness probe removes the endpoint.
- Can't reach it: `kubectl get endpoints` shows whether any pod **matches the selector and is ready**.

## Follow-up questions

- **Deployment vs StatefulSet?** StatefulSet has fixed pod names (`db-0`), a volume per pod, ordered startup.
- **What's the Gateway API?** The successor to Ingress, separating the infrastructure team's role from the app team's.
- **How does Kubernetes differ from Docker?** Docker builds images and runs containers on **one machine**; Kubernetes **orchestrates** containers across a cluster: it replaces dead pods, scales, does rolling updates and discovery. Since 1.24 Kubernetes no longer uses Docker Engine as its runtime but containerd/CRI-O; images built with Docker still run because they follow the OCI standard.
- **If Ingress is just YAML, who runs it?** An **Ingress controller** (Traefik, HAProxy, Envoy Gateway, a cloud controller such as the AWS Load Balancer Controller) reads the rules and acts as an L7 reverse proxy. The community **ingress-nginx project was retired in March 2026**; new clusters should pick another controller or go straight to Gateway API.
- **Does a successful `kubectl apply` mean the deploy is done?** No: apply only records the desired spec; wait for `kubectl rollout status` and check readiness.
- **Trap:** "A Service is a proxy process." kube-proxy (iptables/IPVS) or eBPF programs rules on each node; there's no intermediate hop.

::::deep[Service DNS, and why pods call each other by short names]
Each Service gets a DNS record `<service>.<namespace>.svc.cluster.local`. Within a namespace, calling `order-service` works thanks to the `search` list in the pod's `/etc/resolv.conf`; across namespaces use `order-service.shop`. A "headless" Service (`clusterIP: None`) returns each pod's IP directly, used with StatefulSets when clients must pick a specific pod (e.g. `db-0`).
::::

::::deep[When you don't need Kubernetes yet, and how a request travels through Ingress]
**You don't need Kubernetes yet** with a handful of services, steady traffic, one or two machines and nobody dedicated to operations: Docker Compose, a PaaS or a managed container service (Cloud Run, ECS) is far cheaper. **It earns its keep** with dozens of services, autoscaling, self-healing when nodes die, many teams deploying in parallel, and a need for RBAC and NetworkPolicy. Production almost always uses a managed offering (EKS, GKE, AKS) so you don't run the control plane and etcd yourself.

The path of `https://api.shop.vn/orders`:

```text
DNS → cloud LB (L4) → Ingress controller pod → match host + path
    → order Service (ClusterIP) → one ready order pod
```

One LB for every HTTP service instead of one `type: LoadBalancer` per service; TLS, HTTPS redirects and path rewrites live in one place.
::::

::::deep[The full production set, and what breaks without each piece]
| Object | Answers |
|---|---|
| Namespace | Which team/environment owns it, what quota |
| ConfigMap / Secret | Where config and passwords come from (not baked into the image) |
| requests/limits | How much CPU and RAM the scheduler must reserve |
| HPA | When to add or remove pods |
| PodDisruptionBudget | How many pods may go down during a node drain |
| ServiceAccount, NetworkPolicy | Which APIs the pod may call, who may call the pod |

- **No readiness probe**: the pod gets traffic before the app has started, so every deploy throws 502s.
- **No requests**: the scheduler places pods badly and a CPU-based HPA has nothing to compute against.
- **No PDB**: a node drain can take down every pod of the service at once.
- **Secrets written straight into YAML in Git**: base64 is not encryption; use External Secrets, Sealed Secrets or the cloud's secret manager.

Use immutable image tags (`order:1.4.0`), never `latest`. With an HPA, drop `replicas` from the Deployment in Git, otherwise every apply resets the pod count. A ConfigMap consumed as env vars needs a new rollout to take effect; for many environments use Helm or Kustomize and deploy through GitOps (Argo CD, Flux).
::::
