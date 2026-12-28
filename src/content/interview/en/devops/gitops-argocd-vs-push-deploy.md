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

With GitOps, the desired state of the cluster lives in Git. Argo CD runs inside the cluster, keeps pulling Git to compare, and fixes the cluster to match. With push, CI holds the cluster credentials and never learns about manual edits.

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

## 1. How Argo CD self-heal corrects drift

Git says `replicas: 3` and someone runs `kubectl scale` to 10. The API server accepts the command and pods start to appear. Argo CD sees that the cluster no longer matches Git (drift), and with self-heal on it goes back to 3. It never writes back to Git, so to keep 10, change it there.

With a pipeline that runs `kubectl apply`, that 10 stays until the next deploy and nobody is told.

## 2. Deploying a new image with GitOps

1. CI builds the image and tags it with the git SHA.
2. CI updates the tag in a separate config repo, through a PR for production. Argo CD Image Updater can do the tag update instead.
3. The PR is merged, Argo CD sees the new commit and rolls out.

CI only needs write access to the config repo and never holds the production kubeconfig. If a deploy goes bad, `git revert` that commit. For one or two services, push still works fine; Argo CD pays off with many services or clusters.

## 3. Secrets, migrations and notifications when moving to GitOps

- Secrets don't go into Git as they are: use External Secrets or Sealed Secrets.
- Database migrations run as a Job with a `PreSync` hook.
- The CI job ends before the rollout does, so set up Argo CD notifications to learn how the deploy went.

## Follow-up questions

- **Argo CD or Flux?** Same idea. Argo CD comes with a web UI; Flux is lighter and mostly used from the CLI.
- **What about an HPA?** Drop `replicas` from the manifest in Git (or use `ignoreDifferences`), or Argo CD and the HPA fight over the pod count.
- **Trap:** Hotfixing with `kubectl` during an incident and planning to commit later. Self-heal reverts it within seconds by default.
