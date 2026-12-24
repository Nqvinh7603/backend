---
title: "How does Argo CD manage dozens of apps? What are App of Apps, ApplicationSet and sync waves?"
level: senior
access: pro
order: 1150
subtopic: gitops-helm
tags: [gitops, argo-cd, kubernetes]
posts: [gitops-va-argo-cd]
related: [gitops-argocd-vs-push-deploy, argo-rollouts-canary-analysis, helm-vs-kustomize]
quiz:
  question: "Argo CD deploys a Secret (External Secrets), a migration Job and a Deployment together. The Deployment keeps failing because the Secret isn't there yet. Fix?"
  options:
    - "Add `sleep 60` to the container's start command"
    - "Annotate with `argocd.argoproj.io/sync-wave`: Secret -1, Job 0, Deployment 1"
    - "Turn off auto-sync and deploy by hand in order"
    - "Put everything in one YAML file"
  answer: 1
  why: "Sync waves give Argo CD an order: a lower wave must be applied and healthy before the next starts. Migrations can also use a PreSync hook."
  wrong:
    - "A fixed 60-second wait is a guess: a slower Secret still fails, a faster one wastes a minute on every start."
    - "It works, but the order then lives in someone's head instead of Git, and you lose auto-sync."
    - "Argo CD does not order by file; merged or not, the Secret from External Secrets can still arrive after the Deployment."
---

## Short answer

**App of Apps**: one root Application points at a folder of child Applications. **ApplicationSet** generates Applications from a template (per folder, per cluster). **Sync waves** set the order within one sync.

| Tool | Solves |
|---|---|
| App of Apps | bootstrap a whole cluster from one root app |
| ApplicationSet | one template for N environments, clusters |
| Sync wave | Secrets, CRDs first, apps after |
| PreSync hook | migrations before the app changes |
| AppProject | limit each team's repos and namespaces |

**3 points to say:**

1. A root app manages child apps.
2. ApplicationSet avoids copied YAML.
3. Waves and hooks give order.

## 1. An ApplicationSet per folder

Like a contract template: write it once, fill in each client's name.

```yaml
kind: ApplicationSet
metadata: { name: services }
spec:
  generators:
    - git:
        repoURL: https://git.example.com/platform/deploy.git
        revision: main
        directories: [{ path: apps/prod/* }]
  template:
    metadata: { name: '{{path.basename}}-prod' }
    spec:
      project: prod
      source: { repoURL: https://git.example.com/platform/deploy.git, targetRevision: main, path: '{{path}}' }
      destination: { server: https://kubernetes.default.svc, namespace: '{{path.basename}}' }
      syncPolicy: { automated: { prune: true, selfHeal: true } }
```

## 2. Risks at scale

- One AppProject per team: nobody deploys into another team's namespace by mistake.
- A wave only proceeds when the previous one is healthy: health checks must be right or the sync stalls. Child apps are the opposite: since Argo CD 1.8 the `Application` kind has no health check by default, so waves between child apps do not wait for each other until you add it back.
- PRs to the config repo need review like code, because merging is deploying.

## Follow-up questions

- **App of Apps or ApplicationSet?** App of Apps for a set of different apps; ApplicationSet for one app copied to many places.
- **GitOps basics?** See [GitOps: Argo CD vs a push pipeline](https://steelreed.com/en/interview/devops/gitops-argocd-vs-push-deploy/).
- **Trap:** the generator reads a wrong path after a folder rename: the ApplicationSet sees no apps and deletes every child app. Guard with `syncPolicy.applicationsSync: create-update` (never delete Applications) or `preserveResourcesOnDeletion: true` (keep the workloads).
