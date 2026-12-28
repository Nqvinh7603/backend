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

With nodeSelector and affinity the pod chooses nodes. With a taint the node rejects pods, except those with a toleration. Anti-affinity and topology spread keep replicas apart.

| Mechanism | Direction | Used for |
|---|---|---|
| nodeSelector | pod pulled to labelled nodes | `disktype=ssd` |
| node affinity | same, required or preferred | pick zone, machine type |
| taint + toleration | node pushes away pods without a toleration | GPU nodes, dedicated nodes |
| pod anti-affinity | pod avoids other pods | replicas not on one node |
| topology spread | even spread across zones | survive losing a zone |

**3 points to say:**

1. Affinity attracts, taints repel.
2. A toleration doesn't attract the pod.
3. Spread replicas so one node failing doesn't take all.

## 1. Reserving a GPU node with a taint and nodeSelector

There are two separate things to do: keep regular pods out, and get the ML job onto the right node.

```bash
kubectl label nodes gpu-1 dedicated=gpu
kubectl taint nodes gpu-1 dedicated=gpu:NoSchedule
```

The `taint` command does the first: from now on a pod without a toleration won't be scheduled on `gpu-1`. The `label` command prepares the second. Then declare this in the ML job's pod:

```yaml
tolerations:
  - { key: dedicated, operator: Equal, value: gpu, effect: NoSchedule }
nodeSelector:
  dedicated: gpu
```

`tolerations` lets the job onto the node, `nodeSelector` makes it go there. Leave out `nodeSelector` and the job may land on a node with no GPU. Leave out the taint and web pods take up the expensive machine.

## 2. Spreading replicas across zones with `topologySpreadConstraints`

The scheduler already tries to spread pods, but for an app that matters, say it explicitly:

```yaml
topologySpreadConstraints:
  - maxSkew: 1
    topologyKey: topology.kubernetes.io/zone
    whenUnsatisfiable: ScheduleAnyway
    labelSelector: { matchLabels: { app: api } }
```

`maxSkew: 1` means pod counts in any two zones differ by at most 1, so 3 replicas go one to each of 3 zones, and losing a zone leaves 2. `ScheduleAnyway` is only a preference: if a zone is full, the pod runs in another. `DoNotSchedule` makes it a requirement, and then a pod can get stuck in `Pending`.

## Follow-up questions

- **How do `NoSchedule` and `NoExecute` differ?** `NoSchedule` only stops new pods. `NoExecute` also evicts running pods without a toleration.
- **Pod Pending because of affinity, what now?** A required rule is too strict for any node. Loosen it or make it preferred.
- **Trap:** Adding only a toleration and waiting for the job to reach the GPU node. It can still run on a regular node and report that no GPU was found.
