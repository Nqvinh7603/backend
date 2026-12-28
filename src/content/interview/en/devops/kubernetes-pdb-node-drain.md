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

A drain evicts every pod from a node. A PDB says how many pods must stay up (`minAvailable`) or how many may be down (`maxUnavailable`), so the drain has to wait.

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

## 1. Limiting evictions with `maxUnavailable`

It's upgrade day and an admin types `kubectl drain node-3`, but both replicas of `api` live there. Without a PDB they are evicted almost together, and the service is empty until new pods are ready on another node.

This PDB lets only one pod be missing at a time:

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: api }
spec:
  maxUnavailable: 1
  selector:
    matchLabels: { app: api }
```

Now the drain evicts the first pod, and the request to evict the second is refused. `kubectl drain` keeps retrying until the replacement is ready, then moves on.

## 2. Why a PDB can block a drain forever

The usual case is an app with 1 replica and `minAvailable: 1`. Evicting that pod would leave 0, so the PDB never allows it. Going to 2 replicas clears it.

A less obvious case: the app is already short of healthy pods and some are in CrashLoop. By default the PDB blocks evicting those broken pods as well. Set `unhealthyPodEvictionPolicy: AlwaysAllow` so they don't hold up the drain.

## 3. When a service still goes down despite a PDB

If both replicas share a node and it loses power, both are gone and the PDB has no say. Add topology spread so they sit on two nodes.

A missing readiness probe hurts too: a pod counts as available as soon as it runs, so the drain evicts the next old pod while the new app can't take requests yet.

## Follow-up questions

- **`minAvailable` or `maxUnavailable`?** Pick `maxUnavailable`; it stays correct when the HPA changes the replica count.
- **What about zero-downtime rolling updates?** A PDB doesn't govern those; see [Zero-downtime deploys](https://steelreed.com/en/interview/devops/zero-downtime-rolling-update-graceful-shutdown/).
- **Trap:** Count on a PDB to survive a node crash and you still go down. That takes several replicas on several nodes.
