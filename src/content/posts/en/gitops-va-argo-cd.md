---
title: "GitOps and Argo CD in 10 minutes"
description: "What GitOps is, why pull-based deploys (Argo CD in the cluster reading Git) are safer than push-based ones (CI running kubectl), the Spring Boot deploy flow from git SHA to production, rollback with git revert, and the usual stumbling points: secrets, migrations, manual edits wiped by self-heal."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [gitops, argo-cd, kubernetes, ci-cd]
---

:::summary
```mermaid
flowchart TD
  A["App repo: push code"] --> CI["CI: test, build image SHA"]
  CI --> C["Config repo: change tag"]
  C --> AR["Argo CD in the cluster"]
  AR -->|"compare Git and cluster, fix drift"| K["Cluster"]
```

- **GitOps**: the cluster's desired state lives in Git; Git is the source of truth.
- **Argo CD** runs in the cluster, keeps pulling Git and fixing the cluster to match.
- CI only builds the image and changes the tag in a config repo; CI needs **no** cluster access.
- Rollback is `git revert`; manual `kubectl` edits are wiped by self-heal.
- Secrets never go into Git as-is; migrations run as a Job hook.

**Read on if:** your pipeline holds an admin kubeconfig to run `kubectl apply`.
:::

## 1. The problem

Friday night someone runs `kubectl edit` to raise a pod's memory as a hotfix. On Monday the pipeline redeploys the old YAML and the pod is OOMKilled again. Nobody knows what the cluster runs, because the truth lives in 3 places: Git, CI and the on-call engineer's head.

## 2. Key idea

**Push**: CI builds and then runs `kubectl apply` itself, so CI holds the cluster keys and forgets once it's done. **Pull** (GitOps) works like an air conditioner: you set the temperature in Git, and **Argo CD** in the cluster keeps measuring and adjusting until it matches. A manual edit is "drift" and gets put back to what Git says.

| | Push (CI runs `kubectl`) | Pull (Argo CD) |
| --- | --- | --- |
| Cluster keys | inside CI | only the in-cluster agent |
| Manual edits | nobody notices | drift detected, reverted |
| Rollback | rerun an old job | `git revert` |
| Deploy history | CI logs | commit history |

### 2.1 What does the deploy flow look like?

1. Push code: CI tests, builds the image, tags it with the **git SHA**.
2. CI updates the tag in a **config repo** (Helm values or Kustomize); staging auto-merges, production opens a PR.
3. Merge the PR: Argo CD sees the new commit and rolls out. If it breaks, revert the PR.

### 2.2 When is it worth it?

| Use when | Don't use when |
| --- | --- |
| many services, environments or clusters | 1–2 services, one environment |
| you need to know exactly what runs, for audits | the team is new to Kubernetes |
| you don't want CI holding cluster admin | you don't run Kubernetes (ECS, VMs) |

### 2.3 What catches people out?

- **`argocd app rollback` is refused**: it doesn't work while automated sync is on, because Argo CD would sync straight back to Git. Revert the commit instead.
- **A revert doesn't undo a migration**: Git rolls back manifests, not the database. Keep migrations backward compatible so the previous image still runs.
- **A wrong commit deletes things fast**: with `prune: true` and self-heal, removing a file from Git removes it from the cluster within minutes. Protect `main`, review the rendered diff, and annotate what must never be pruned.

## 3. Sample config

An Argo CD `Application`: which folder of which repo, synced into which namespace.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata: { name: order-prod, namespace: argocd }
spec:
  project: default
  source:
    repoURL: https://github.com/shop/deploy-config
    path: order/overlays/prod          # Kustomize overlay for prod
    targetRevision: main
  destination:
    server: https://kubernetes.default.svc
    namespace: shop
  syncPolicy:
    automated:
      prune: true                      # delete objects removed from Git
      selfHeal: true                   # manual edits get reverted to Git
```

Other languages: irrelevant here; a Java, Go or Node.js app is just an image tag in the config repo.

## 4. Working with AI

**Give the AI:** writing the `Application`, per-environment Kustomize overlays, and the CI step that bumps the tag.

**Check yourself:**

- [ ] CI no longer has a kubeconfig or cluster admin token.
- [ ] The config repo holds no raw Secrets (use External Secrets, Sealed Secrets).
- [ ] Production changes go through an approved PR, never a direct push to `main`.
- [ ] Migrations run as a Job with a `PreSync` hook, not at app startup in every pod.

## 5. Exercises

### Exercise 1: a hotfix that vanishes

A production pod is short on memory. You run `kubectl set resources` to raise the limit; seconds later the pod is back on the old limit and OOMKilled. The AI suggests "just turn off selfHeal". What do you do?

::::deep[Solution to Exercise 1]
- Don't turn off selfHeal: it's exactly what keeps the cluster matching Git.
- Change the limit in the config repo, open an urgent PR, merge; Argo CD rolls out in 1–3 minutes.
- If you need it even faster, pause auto-sync for that one Application, fix by hand, then put the change in Git and re-enable at once; note it in the postmortem.
::::

## Summary

- Git is the source of truth; Argo CD pulls it and fixes the cluster to match.
- CI builds an image tagged with the git SHA, then only bumps the tag in the config repo.
- CI holds no cluster credentials.
- Roll back with `git revert`; manual edits get wiped by self-heal.
- Secrets and migrations need their own approach, never raw in Git.

Further reading: [CI/CD for Spring Boot backends](/en/posts/ci-cd-pipeline-cho-backend).

## Useful phrases for interviews

- "Git is the single source of truth; the cluster converges to it."
- "Pull-based deploys keep cluster credentials out of CI."
- "Argo CD detected the drift and self-heal reverted the manual edit."
- "Our rollback is a git revert, so it's reviewed and audited like any change."
- "CI only bumps the image tag in the config repo; it never talks to the cluster."
- "Migrations run in a PreSync hook Job, not in every pod at startup."

---

Self-compiled notes from official documentation and hands-on practice.
