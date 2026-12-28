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

On Friday night, pods are dying because they run out of memory. The person on call types `kubectl edit`, raises the memory, everything runs again, and they go to bed. On Monday morning someone deploys a small change. The pipeline applies the old YAML file from Git, the memory goes back to the old number, and the pods are `OOMKilled` again.

Nobody did anything wrong. It's just that to know what the cluster is running, you had to ask in three places: Git, the CI log, and the memory of whoever was on call that night.

## Let the cluster ask Git

The common way is that CI builds and then runs `kubectl apply` itself. CI has to hold a key to the cluster, and once it has applied the files it forgets about them. If someone changes something afterwards, it doesn't know.

GitOps turns the direction around. A Git repo says what the cluster should look like. Argo CD runs inside the cluster and pulls the repo every few minutes to compare. Where they differ, it corrects the cluster. With `selfHeal` on, manual changes made with `kubectl` are put back to what Git says as well, within seconds.

On that Friday night, the `kubectl edit` wouldn't have lasted. The person on call would have had to change the memory in the repo. In the middle of the night that is a little annoying, but on Monday morning the change is still there, and everyone can see who changed what.

## The path of one deploy

```mermaid
flowchart TD
  A["App repo: push code"] --> CI["CI: test, build image SHA"]
  CI --> C["Config repo: change tag"]
  C --> AR["Argo CD in the cluster"]
  AR -->|"compare Git and cluster, fix drift"| K["Cluster"]
```

You push code. CI runs the tests, builds an image and tags it with the git SHA. Then it changes exactly one line, the tag, in the config repo, a separate repo with Helm values or Kustomize files. For staging it merges by itself; for production it opens a pull request for someone to approve. After the merge, Argo CD sees a new commit and replaces the pods.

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

At this point CI no longer needs a kubeconfig, so delete it. To me that is the most valuable part, because CI runs all sorts of actions written by strangers, and a leak there no longer takes the cluster with it.

## Rollback is refused

The new version is broken, you type `argocd app rollback` as a tutorial told you, and Argo CD won't do it. With automatic sync on, the command makes no sense: after it puts the cluster back, the next comparison pulls it up to match Git again. Revert the commit that changed the tag in the config repo. That is your rollback, and it gets reviewed like any other change.

Git can bring the old image back, but not the database. If the new version has already dropped a column, the old image fails as soon as it starts. So every migration has to leave the previous image able to run, and dropping the column waits for a later deploy. Run migrations in a Job with a `PreSync` hook, so they finish before the new pods come up.

## Delete a file, lose a service

`prune: true` means that anything no longer in Git is deleted from the cluster too. Remove one file by mistake while tidying the repo, and a few minutes later that service is gone. Protect the `main` branch, have CI print the YAML that changes right in the pull request, and mark things that must never be deleted automatically, such as the database's disk, with the annotation `argocd.argoproj.io/sync-options: Prune=false`.

Passwords need their own route as well, since everything else is in Git. Use External Secrets, so that Git only holds the secret's name and the real value comes from Vault or AWS Secrets Manager.

## When you don't need it yet

With one or two services in one environment, `kubectl apply` in CI is still enough, and Argo CD is one more thing to upgrade and watch. If you don't run Kubernetes, you need it even less. It starts to pay off when there are many services and several environments, and nobody can say right away which version production is running. The pipeline in front of it is in [the CI/CD post](https://steelreed.com/en/posts/ci-cd-pipeline-cho-backend/).

## Exercises

### Exercise 1: The quick fix disappears

A production pod is short of memory. You run `kubectl set resources` to raise the limit, and seconds later it is back to the old number and the pod is `OOMKilled` again. The AI suggests "turn off selfHeal, it's easier". What do you do?

::::deep[Solution to Exercise 1]
Leave `selfHeal` alone. Turning it off takes you straight back to the story at the top.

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
