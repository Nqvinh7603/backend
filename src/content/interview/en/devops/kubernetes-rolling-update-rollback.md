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

A Deployment creates a new pod, waits until it is ready, then removes an old one. `maxSurge` is how many extra pods are allowed, `maxUnavailable` how many may be missing. If it breaks, run `kubectl rollout undo`.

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

## 1. Rolling update with `maxSurge` and `maxUnavailable`

With 4 v1 pods, set `maxSurge: 1, maxUnavailable: 0`. After the image changes, the new ReplicaSet starts the first v2 pod, making 5. Once it is ready one v1 pod is deleted, and this repeats to the end. Four pods are serving at all times, so I'd choose this for an API that needs full capacity, though it is slower.

Both settings default to 25%, which for 4 pods means 1 extra and 1 missing: faster, but at times only 3 are left. If the cluster has no room for an extra pod, use `maxSurge: 0, maxUnavailable: 1`.

## 2. Rolling back with `kubectl rollout undo`

A broken v2 image stops the rollout, and the 4 v1 pods keep serving. After `progressDeadlineSeconds` (600 seconds by default) the Deployment only reports a failed rollout. A person or the pipeline has to roll back:

```bash
kubectl rollout status deploy/order --timeout=5m   # the pipeline waits here
kubectl rollout history deploy/order
kubectl rollout undo deploy/order                  # back to the previous revision
kubectl rollout undo deploy/order --to-revision=3
```

This works because the old ReplicaSets are still around, 10 of them by default. Each pod template change creates a revision.

## 3. `rollout undo` does not revert migrations

`undo` restores only the pod template: image, environment variables, probes. A migration that already ran stays in the database, so the schema has to work with both the old and the new version.

With GitOps, revert in Git. If you type `undo` by hand, the next sync brings the broken version back.

## Follow-up questions

- **What if two versions must not run together?** Use `strategy: Recreate`: all old pods stop before the new ones start, and you accept the downtime.
- **Which version do users hit during a rollout?** Both, so the new API must stay compatible with clients of the old one.
- **Trap:** Seeing `Running` and relaxing is too early. If the readiness check is wrong, the rollout carries on and replaces every good pod with a broken one.
