---
title: "What is a NetworkPolicy? How do you let only the `api` service reach the database in the cluster?"
level: mid
access: pro
order: 640
subtopic: k8s-ops
tags: [kubernetes, network-policy, security]
posts: [kubernetes-cho-backend-dev-phan-2]
related: [kubernetes-namespace-rbac-serviceaccount, kubernetes-service-discovery-dns, kubernetes-pdb-node-drain]
quiz:
  question: "You create a NetworkPolicy allowing only `api` pods into Postgres on 5432, yet other pods still connect. Most common reason?"
  options:
    - "Postgres doesn't support NetworkPolicy"
    - "Every node must be restarted"
    - "NetworkPolicy only applies to Services, not pods"
    - "The cluster's CNI doesn't enforce NetworkPolicy"
  answer: 3
  why: "A NetworkPolicy is only a declaration; a CNI such as Calico or Cilium enforces it. With a CNI that doesn't (plain Flannel, for example), the policy is created but does nothing."
  wrong:
    - "NetworkPolicy is enforced by the cluster's network layer. The app inside the pod needs no support for it."
    - "With a CNI that supports it, a policy takes effect as soon as it is created, with no node restart."
    - "It is the other way round: a NetworkPolicy selects pods with `podSelector` and does not attach to Services."
---

## Short answer

By default every pod in a cluster can reach every other. A NetworkPolicy is a firewall by pod and namespace labels. Deny everything in the namespace, then open each path you need. The CNI (Calico, Cilium) must enforce it.

| Policy | Meaning |
|---|---|
| `podSelector: {}`, `Ingress`, no rules | block all incoming traffic |
| `from: podSelector app=api` | only `api` pods in the namespace |
| `from: namespaceSelector` | pods from another namespace |
| `policyTypes: [Egress]` | block outgoing, remember DNS |

**3 points to say:**

1. Everything is open by default.
2. Deny all, then open each path.
3. The CNI must enforce it.

## 1. Allowing only `api` pods to reach Postgres

With no policy, any pod in the cluster can open a connection to Postgres and only the password stands in the way. This policy selects the `postgres` pods and accepts connections only from `api` pods in the same namespace:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: postgres-from-api, namespace: shop }
spec:
  podSelector: { matchLabels: { app: postgres } }
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector: { matchLabels: { app: api } }
      ports:
        - { protocol: TCP, port: 5432 }
```

Once a policy selects a pod, any incoming traffic that isn't allowed is blocked. Several policies on one pod add up. Other pods in `shop` are still open, so add a `podSelector: {}` policy with no rules to close the whole namespace.

## 2. Checking that the CNI enforces NetworkPolicy

A successful `kubectl apply` only means the declaration was stored. The blocking is done by the CNI: Calico and Cilium do it, plain Flannel doesn't. Check from a throwaway pod without the `api` label:

```bash
kubectl run t -n shop --rm -it --image=nicolaka/netshoot -- nc -zv -w 3 postgres 5432
```

If it fails to connect within 3 seconds, the policy is working.

## 3. Combining `podSelector` and `namespaceSelector` in `from`

With `podSelector` and `namespaceSelector` in a single entry, a pod has to match both. Split them into two entries, each with its own `-`, and matching either one is enough. Every pod in that other namespace can now reach Postgres.

## Follow-up questions

- **Permissions on the Kubernetes API?** That's RBAC, not NetworkPolicy; see [Namespaces, RBAC and ServiceAccounts](https://steelreed.com/en/interview/devops/kubernetes-namespace-rbac-serviceaccount/).
- **Filtering by HTTP path?** NetworkPolicy works on IPs and ports only; use Cilium or a service mesh.
- **Trap:** Block egress without opening port 53 to CoreDNS and the app reports "unknown host", so the team goes off to fix a CoreDNS that works fine.
