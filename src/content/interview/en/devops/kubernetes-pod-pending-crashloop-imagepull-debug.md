---
title: "A pod stuck in `Pending`, `ImagePullBackOff` or `CrashLoopBackOff`: what does each mean and which commands do you use?"
level: junior
access: pro
order: 610
subtopic: k8s-ops
tags: [kubernetes, kubectl, troubleshooting]
posts: [kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, jvm-container-crashloop-oomkilled-debug, kubernetes-readiness-liveness-probes]
quiz:
  question: "A pod shows `CrashLoopBackOff`. `kubectl logs` is empty because the container just restarted. Which command shows the logs of the previous crash?"
  options:
    - "`kubectl logs <pod> --previous`"
    - "`kubectl get pod -o wide`"
    - "`kubectl delete pod` to recreate it"
    - "`kubectl top pod`"
  answer: 0
  why: "`--previous` fetches the logs of the container before the restart, where the stack trace is. `kubectl describe` adds the exit code and reason, such as OOMKilled."
  wrong:
    - "This only adds the pod's IP and node to the listing; it prints no logs."
    - "The new pod crashes for the same reason, and the logs of the previous crash are gone with the old pod."
    - "This only shows current CPU and memory use, not why the container died."
---

## Short answer

The status tells you **which step** failed: not scheduled yet (**Pending**), image can't be pulled (**ImagePullBackOff**), starts then dies repeatedly (**CrashLoopBackOff**). The first command is always **`kubectl describe pod`**, reading the **Events**.

| Status | Usual cause | Look at |
|---|---|---|
| Pending | not enough CPU/RAM, PVC not ready, taints | Events: `FailedScheduling` |
| ImagePullBackOff | wrong name or tag, no registry access | Events: `Failed to pull` |
| CrashLoopBackOff | app fails at startup, missing config | `logs --previous`, exit code |
| OOMKilled | over the memory limit | Last State, exit 137 |

**3 points to say:**

1. `describe` and Events first.
2. For crashes, read the previous logs.
3. Read the exit code.

## 1. In what order do you debug?

Like a doctor: ask about symptoms (status), read the medical record (describe), then run tests (logs).

```bash
kubectl get pod -n shop
kubectl describe pod api-7d9f -n shop      # Events at the bottom
kubectl logs api-7d9f -n shop --previous   # logs before the restart
kubectl get events -n shop --sort-by=.lastTimestamp
```

## 2. How do you fix each one?

- **Pending**: lower `requests`, add nodes, check PVCs and taints.
- **ImagePullBackOff**: check the tag exists in the registry; add `imagePullSecrets` for a private registry.
- **CrashLoopBackOff**: missing env vars, can't reach the database, or a liveness probe killing the app before it finishes starting.

## Follow-up questions

- **Exit codes 137, 1, 143?** 137: killed (often OOM), 1: the app exited with an error, 143: received SIGTERM.
- **A Java pod OOMKilled?** See [A Java pod OOMKilled](https://steelreed.com/en/interview/devops/jvm-container-crashloop-oomkilled-debug/).
- **Trap:** deleting the pod so it "runs again": the Deployment creates an identical pod with the identical error, and the previous logs are gone.
