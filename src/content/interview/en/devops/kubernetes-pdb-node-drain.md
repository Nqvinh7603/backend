---
title: "What is a PodDisruptionBudget? Why does a service go down when you drain a node for an upgrade?"
level: mid
access: pro
order: 630
subtopic: k8s-ops
tags: [kubernetes, high-availability, maintenance]
posts: [kubernetes-cho-backend-dev-phan-2]
related: [kubernetes-taints-tolerations-affinity, zero-downtime-rolling-update-graceful-shutdown, kubernetes-readiness-liveness-probes]
quiz:
  question: "A Deployment has 2 replicas, both on the same node. An admin runs `kubectl drain` on it, with no PDB. What happens?"
  options:
    - "Kubernetes waits for new pods to be ready before evicting old ones"
    - "Both pods are evicted at once and the service has no pods until new ones are ready"
    - "The drain is refused because pods remain"
    - "Pods are moved to another node as they are"
  answer: 1
  why: "A drain evicts every pod on the node; without a PDB nothing limits how many go at once. A PDB with `maxUnavailable: 1` makes the drain wait until the other pod is ready elsewhere."
  wrong:
    - "That is how a Deployment's rolling update works; a drain just evicts and does not wait for replacements without a PDB."
    - "A drain evicts Deployment pods normally; it only holds back when a PDB blocks it."
    - "Kubernetes does not move pods: the old ones are deleted and the ReplicaSet starts new ones from scratch on another node."
---

## Short answer

A **drain** evicts every pod from a node. A **PDB** sets a limit: at least N pods up (`minAvailable`) or at most N down (`maxUnavailable`). When a drain hits a PDB it **waits** instead of evicting past the limit.

| Disruption | Does a PDB block it? |
|---|---|
| `kubectl drain`, node pool upgrade | yes |
| Cluster Autoscaler removing a node | yes |
| node crash, power loss | no |
| `kubectl delete pod`, rolling update | no |

**3 points to say:**

1. PDBs only cover voluntary disruptions.
2. You need 2+ replicas on different nodes.
3. A too-strict PDB blocks drains forever.

## 1. Declaring one

Like a shift rota at a desk: someone must always be there, and anyone wanting a break waits for a replacement.

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: api }
spec:
  maxUnavailable: 1
  selector:
    matchLabels: { app: api }
```

## 2. Common mistakes

- 1 replica with `minAvailable: 1`: the drain never finishes and node upgrades stall.
- A PDB but both replicas on one node: a node crash takes both; add topology spread.
- No readiness probe: pods count as "available" before the app takes requests.
- When the app is already short of healthy pods, even CrashLoop pods cannot be evicted and the drain stalls: set `unhealthyPodEvictionPolicy: AlwaysAllow`.

## Follow-up questions

- **`minAvailable` or `maxUnavailable`?** `maxUnavailable` stays correct when the HPA changes the replica count.
- **Zero-downtime rolling updates?** See [Zero-downtime deploys](https://steelreed.com/en/interview/devops/zero-downtime-rolling-update-graceful-shutdown/).
- **Trap:** "With a PDB, a node crash is fine." A PDB doesn't protect against failures; only multiple replicas across nodes do.
