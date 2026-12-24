---
status: hidden
title: "How does a Kubernetes rolling update work? What are maxSurge and maxUnavailable, and how do you roll back with `kubectl rollout undo`?"
level: mid
access: pro
order: 560
subtopic: kubernetes
tags: [kubernetes, deployment, rolling-update, rollback]
posts: [kubernetes-cho-backend-dev-phan-2, chien-luoc-deploy-rolling-blue-green-canary]
related: [zero-downtime-rolling-update-graceful-shutdown, kubernetes-readiness-liveness-probes, blue-green-vs-canary-deployment]
quiz:
  question: "A Deployment has 4 pods, `maxSurge: 1`, `maxUnavailable: 0`. The new image is broken and its pod never becomes ready. What happens?"
  options:
    - "All 4 old pods get replaced and the service goes fully down"
    - "The rollout stalls: 4 old pods keep serving, 1 new pod stays unready"
    - "Kubernetes rolls back to the previous version after 10 minutes"
    - "The new pod still gets traffic because it is Running"
  answer: 1
  why: "With `maxUnavailable: 0`, an old pod is removed only once a new one is ready, so the rollout stands still. Kubernetes doesn't auto-rollback; after `progressDeadlineSeconds` it only reports failure, and a person or pipeline runs `rollout undo`."
  wrong:
    - "`maxUnavailable: 0` removes no old pod until a new one is ready, so all 4 keep running."
    - "After `progressDeadlineSeconds` (10 minutes by default) the Deployment only reports a failed rollout; it does not roll back."
    - "A Service sends traffic only to Ready pods; a Running pod that has not passed readiness is not in the endpoints."
---

## Short answer

A Deployment replaces pods **in waves**: create a new pod, wait until **ready**, then delete an old one. **maxSurge** is how many extra pods are allowed, **maxUnavailable** how many may be missing. If it breaks, `kubectl rollout undo` returns to the old **ReplicaSet**.

```mermaid
flowchart TD
  A["Change image"] --> B["New ReplicaSet +1 pod"]
  B --> C{"New pod ready?"}
  C -->|"yes"| D["Delete 1 old pod, repeat"]
  C -->|"no"| E["Rollout stalls<br/>old pods keep running"]
  E --> F["rollout undo"]
```

**3 points to say:**

1. Readiness decides whether the rollout moves on.
2. `maxUnavailable: 0` keeps full capacity.
3. Kubernetes doesn't roll back by itself.

## 1. How do you set maxSurge and maxUnavailable?

Like a guard shift change: the old guard leaves only after the new one has arrived and taken over. Both default to **25%**.

| Setting | Meaning | Good for |
| --- | --- | --- |
| `maxSurge: 1, maxUnavailable: 0` | always full, slower | APIs needing full capacity |
| `25%` / `25%` (default) | fast, briefly short of pods | many pods |
| `maxSurge: 0, maxUnavailable: 1` | no extra resources | a full cluster |

## 2. How do you roll back?

Every pod template change is a **revision**; old ReplicaSets are kept (10 by default).

```bash
kubectl rollout status deploy/order --timeout=5m   # the pipeline waits here
kubectl rollout history deploy/order
kubectl rollout undo deploy/order                  # back to the previous revision
kubectl rollout undo deploy/order --to-revision=3
```

## 3. Is a rollback enough?

It only reverts the **image and pod config**. A database migration that already ran stays, so the schema must work with both old and new versions. With GitOps, revert in Git, because a manual `undo` gets synced over.

## Follow-up questions

- **How long until a rollout is reported failed?** `progressDeadlineSeconds`, 600 s by default.
- **Need to replace all pods at once?** `strategy: Recreate`, accepting downtime.
- **Trap:** "Pods are `Running`, so the rollout is fine." Running isn't ready; with a wrong readiness check the rollout carries on with broken pods.
