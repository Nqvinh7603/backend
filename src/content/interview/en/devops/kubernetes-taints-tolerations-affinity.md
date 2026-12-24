---
title: "How do taints, tolerations, nodeSelector and affinity differ? When do you use each?"
level: mid
access: pro
order: 620
subtopic: k8s-ops
tags: [kubernetes, scheduling, high-availability]
posts: [kubernetes-cho-backend-dev-phan-2]
related: [kubernetes-pod-pending-crashloop-imagepull-debug, kubernetes-pdb-node-drain, kubernetes-requests-limits-jvm-hpa]
quiz:
  question: "The cluster has 2 expensive GPU nodes. Only ML jobs should run there; regular pods must stay off. The right setup?"
  options:
    - "Only add nodeSelector `gpu=true` to the ML jobs"
    - "Give regular pods huge requests"
    - "Taint the GPU nodes; ML jobs get a toleration and a nodeSelector for the GPU nodes"
    - "Use pod anti-affinity on regular pods"
  answer: 2
  why: "A taint pushes away every pod without a toleration. A toleration only permits, it doesn't attract; add a nodeSelector or affinity so ML jobs actually land on GPU nodes."
  wrong:
    - "A nodeSelector only steers ML jobs to GPU nodes; it does not stop regular pods from being scheduled there."
    - "Huge requests make regular pods hard to place anywhere and reserve resources for nothing; they can still land on GPU nodes."
    - "Pod anti-affinity keeps pods away from other pods by label, not away from a kind of node."
---

## Short answer

**nodeSelector, node affinity**: the pod **chooses** nodes. **Taint**: the node **rejects** pods; a **toleration** is the pod's ticket in. **Pod anti-affinity, topology spread**: spread replicas across nodes and zones.

| Mechanism | Direction | Used for |
|---|---|---|
| nodeSelector | pod pulled to labelled nodes | `disktype=ssd` |
| node affinity | same, required or preferred | pick zone, machine type |
| taint + toleration | node pushes away pods without a ticket | GPU nodes, dedicated nodes |
| pod anti-affinity | pod avoids other pods | replicas not on one node |
| topology spread | even spread across zones | survive losing a zone |

**3 points to say:**

1. Affinity attracts, taints repel.
2. A toleration doesn't attract the pod.
3. Spread replicas so one node failing doesn't take all.

## 1. Dedicated GPU nodes

A taint is a VIP room with a bouncer: no ticket, no entry; but holding a ticket doesn't mean you'll walk into that room.

```bash
kubectl label nodes gpu-1 dedicated=gpu
kubectl taint nodes gpu-1 dedicated=gpu:NoSchedule
```

```yaml
tolerations:
  - { key: dedicated, operator: Equal, value: gpu, effect: NoSchedule }
nodeSelector:
  dedicated: gpu
```

## 2. Spreading replicas across zones

```yaml
topologySpreadConstraints:
  - maxSkew: 1
    topologyKey: topology.kubernetes.io/zone
    whenUnsatisfiable: ScheduleAnyway
    labelSelector: { matchLabels: { app: api } }
```

3 replicas in 3 zones: lose one zone and 2 remain.

## Follow-up questions

- **`NoSchedule` vs `NoExecute`?** `NoExecute` also evicts running pods without a toleration.
- **Pod Pending because of affinity?** A required rule too strict for any node; switch to preferred.
- **Trap:** "It has a toleration, so it runs on the GPU node." Without a nodeSelector the scheduler may still place it on a regular node.
