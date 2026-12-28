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

The status tells you which step failed: no node yet, image not pulled, or started and died. Begin with `kubectl describe pod` and read the Events.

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

## 1. Four kubectl commands to find why a pod fails

The STATUS column of the first command shows where the pod is stuck, and that decides what to read next.

```bash
kubectl get pod -n shop
kubectl describe pod api-7d9f -n shop      # Events at the bottom
kubectl logs api-7d9f -n shop --previous   # logs before the restart
kubectl get events -n shop --sort-by=.lastTimestamp
```

A pod that never ran (`Pending`, `ImagePullBackOff`) has no logs, so the answer is in the Events. A pod that ran and died needs `--previous`, because the current container has just restarted and its log is close to empty.

## 2. Fixing `Pending` and `ImagePullBackOff`

`Pending` with `FailedScheduling` means no node will take the pod. The event states the reason: if CPU or memory is short, lower `requests` or add nodes; otherwise check the PVC and taints.

For `ImagePullBackOff`, check that the tag exists in the registry. If the tag is right and the registry is private, the pod is missing `imagePullSecrets`.

## 3. Common causes of `CrashLoopBackOff`

`CrashLoopBackOff` means Kubernetes is waiting before the next restart, and the wait grows after each crash up to 5 minutes. The fault is in the app or its configuration. With Spring Boot it is often one of these:

- A missing environment variable.
- The database can't be reached.
- A liveness probe kills the app before it has finished starting.

## Follow-up questions

- **What are exit codes 137, 1 and 143?** 137 means killed, often by OOM; 1 means the app exited with an error; 143 means it received SIGTERM.
- **What if a Java pod is OOMKilled?** See [A Java pod OOMKilled](https://steelreed.com/en/interview/devops/jvm-container-crashloop-oomkilled-debug/).
- **Trap:** Delete the pod to get it running again and the Deployment builds an identical one with the identical error, while the logs of the last crash are gone.
