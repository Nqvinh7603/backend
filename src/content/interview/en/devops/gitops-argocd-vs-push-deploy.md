---
status: hidden
title: "What is GitOps? How does Argo CD (pull) differ from a pipeline running `kubectl apply` (push)?"
level: mid
access: pro
order: 1140
subtopic: gitops-helm
tags: [gitops, argo-cd, kubernetes, ci-cd]
posts: [gitops-va-argo-cd, ci-cd-pipeline-cho-backend]
related: [github-actions-spring-boot-pipeline, helm-charts-values-per-env, kubernetes-rolling-update-rollback]
quiz:
  question: "A cluster uses Argo CD with self-heal. Someone runs `kubectl scale` from 3 to 10 replicas. What happens?"
  options:
    - "Argo CD brings replicas back to the value in Git"
    - "It stays at 10 because the latest change always wins"
    - "Argo CD commits 10 to Git to match the cluster"
    - "`kubectl scale` is blocked and can never run"
  answer: 0
  why: "With GitOps, Git is the source of truth; Argo CD sees the drift and syncs back to Git. Lasting changes go through Git; it never writes manual changes back to Git."
  wrong:
    - "With self-heal, Git is the source of truth; a manual change on the cluster is drift and gets corrected."
    - "Argo CD only reads Git to fix the cluster; it never writes manual changes back to Git."
    - "Argo CD does not block the API server: the command runs, there are 10 pods for a moment, then it goes back to 3."
---

## Short answer

**GitOps**: the cluster's state lives in **Git**; an agent inside the cluster (**Argo CD**) keeps **pulling** Git and fixing the cluster to match. With push, CI holds cluster admin rights and **never sees** manual edits.

```mermaid
flowchart TD
  CI["CI: build image SHA"] --> G["Commit new tag<br/>to config repo"]
  G --> A["Argo CD in cluster<br/>compares Git and cluster"]
  A -->|"drift"| K["Sync cluster"]
  K --> A
```

**3 points to say:**

1. Git is the source of truth.
2. CI needs no cluster access.
3. Rollback is `git revert`.

## 1. How do pull and push differ?

Like an air conditioner: you set 25 degrees and it keeps measuring and adjusting, rather than someone switching a fan on once and walking away.

| | Push (CI runs `kubectl`) | Pull (Argo CD) |
| --- | --- | --- |
| Cluster credentials | inside CI | only the in-cluster agent |
| Manual edits | nobody notices | drift detected, reverted |
| Rollback | rerun an old job | `git revert` |
| Fits | 1–2 simple services | many services, many clusters |

## 2. What does a typical deploy flow look like?

1. CI builds the image, tagged with the git SHA.
2. CI (or Argo CD Image Updater) updates the tag in a separate **config repo**, opening a PR for production.
3. After merge, Argo CD sees the new commit and rolls out.

## 3. What do you need to watch out for?

- Secrets never go into Git as-is: use External Secrets or Sealed Secrets.
- Database migrations still need a place to run: a Job with a `PreSync` hook.
- Telling people a deploy finished: Argo CD notifications, since there's no CI job log any more.

## Follow-up questions

- **Argo CD or Flux?** Argo CD has a web UI; Flux is lighter and CLI-only. Same idea.
- **Canary with GitOps?** Add Argo Rollouts.
- **What about an HPA?** Drop `replicas` from the manifest in Git (or use `ignoreDifferences`), or Argo CD and the HPA fight over the pod count.
- **Trap:** "Hotfix with `kubectl` and sort it out later." Self-heal reverts it almost at once (seconds by default); it does not wait for the 3-minute Git poll.
