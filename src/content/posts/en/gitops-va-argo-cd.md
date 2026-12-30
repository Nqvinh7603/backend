---
title: "GitOps and Argo CD in 10 minutes"
description: "On Friday night someone raises memory with kubectl edit, on Monday morning the pipeline deploys over it and the pods die again. How Argo CD fixes this, what a deploy and a rollback look like, and three places where beginners get stuck."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [gitops, argo-cd, kubernetes, ci-cd]
---

:::summary
With GitOps, everything that runs on the cluster is written down in a Git repo, and Argo CD sits inside the cluster, keeps pulling that repo and corrects the cluster to match. CI only builds the image and changes a tag in the repo, so it needs no key to the cluster. To go back to the previous version you revert a commit, but Git can't take the database back for you.
:::

On Friday night, pods are dying because they run out of memory. The person on call types `kubectl edit`, raises the memory, and everything runs again. On Monday morning someone deploys a small change. The pipeline applies the old YAML file from Git, the memory goes back to the old number, and the pods are `OOMKilled` again.

## Argo CD pulls the Git repo and corrects the cluster

**With GitOps, a Git repo says what the cluster should run. Argo CD sits inside the cluster, pulls the repo every few minutes and corrects any difference.**

| | CI runs `kubectl apply` | GitOps with Argo CD |
| --- | --- | --- |
| Kubeconfig | CI has to hold it | CI doesn't need it |
| Applying the config | Once | Compared again and again |
| Manual `kubectl` changes | CI doesn't know | With `selfHeal` on, put back to Git within seconds |

On that Friday night, the person on call would have had to change the memory in the repo. In return, the change is still there on Monday and everyone can see who changed what.

## Deploy steps from git push to Argo CD

**CI only builds the image and changes one line, the tag, in the config repo. Replacing the pods is Argo CD's job.**

```mermaid
flowchart TD
  A["App repo: push code"] --> CI["CI: test, build image SHA"]
  CI --> C["Config repo: change tag"]
  C --> AR["Argo CD in the cluster"]
  AR -->|"compare Git and cluster, fix drift"| K["Cluster"]
```

1. You push code. CI runs the tests, builds an image and tags it with the git SHA.
2. CI changes the tag in the config repo, a separate repo with Helm values or Kustomize files. Staging merges by itself; production opens a pull request for someone to approve.
3. Argo CD sees the new commit and replaces the pods.

Argo CD knows which repo to watch from an object called `Application`:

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

Now delete the kubeconfig from CI. To me that is the biggest benefit, because CI runs many actions written by strangers. If CI is compromised, there is no kubeconfig to take.

## Roll back with git revert when automatic sync is on

**To roll back, revert the commit that changed the tag in the config repo. Git can bring the old image back, but not the database.**

With automatic sync on, `argocd app rollback` is blocked because it would achieve nothing: the next comparison makes the cluster match Git again.

- Every migration has to leave the previous image able to run. Dropping a column waits for a later deploy, or the old image fails as soon as it starts.
- Run migrations in a Job with a `PreSync` hook, so they finish before the new pods come up.

## The risk of prune: true, and keeping secrets out of Git

**`prune: true` deletes from the cluster anything no longer in Git. Remove one file by mistake, and a few minutes later that service is gone.**

- Protect the `main` branch, and have CI print the YAML that changes right in the pull request.
- Mark things that must never be deleted automatically, such as the database's disk, with the annotation `argocd.argoproj.io/sync-options: Prune=false`.
- Don't write passwords into the repo. Use External Secrets, so that Git only holds the secret's name and the real value comes from Vault or AWS Secrets Manager.

## When you don't need Argo CD yet

**With one or two services in one environment, `kubectl apply` in CI is still enough. Argo CD is one more thing to upgrade and watch.**

Argo CD only deploys to Kubernetes. It starts to pay off when there are many services and several environments, and nobody can say right away which version production is running. The pipeline in front of it is in [the CI/CD post](https://steelreed.com/en/posts/ci-cd-pipeline-cho-backend/).

## Exercises

### Exercise 1: selfHeal overwrites a limit set with kubectl

A production pod is short of memory. You run `kubectl set resources` to raise the limit, and seconds later it is back to the old number and the pod is `OOMKilled` again. The AI suggests "turn off selfHeal, it's easier". What do you do?

::::deep[Solution to Exercise 1]
Keep `selfHeal` on. If you turn it off, the next deploy overwrites your manual change, as in the story at the top.

Change the limit in the config repo, open an urgent pull request and merge it. Argo CD applies it in about 1 to 3 minutes, and if you need it sooner, press Sync.

If even that is too slow, pause automatic sync for this one `Application`, make the change by hand, then put it into Git and turn sync back on right away. Write it down in the postmortem, because turning it back on is the step people forget.
::::

## Useful phrases for interviews

- "Git is the single source of truth; the cluster converges to it."
- "Pull-based deploys keep cluster credentials out of CI."
- "Argo CD detected the drift and self-heal reverted the manual edit."
- "Our rollback is a git revert, so it's reviewed and audited like any change."
- "CI only bumps the image tag in the config repo; it never talks to the cluster."
- "Migrations run in a PreSync hook Job, not in every pod at startup."
