---
status: hidden
title: "What is Helm? How do charts and per-environment values work, and when isn't Helm worth it?"
level: mid
access: pro
order: 1110
subtopic: gitops-helm
tags: [kubernetes, helm, kustomize, deployment]
posts: [kubernetes-cho-backend-dev-phan-2, gitops-va-argo-cd]
related: [kubernetes-configmap-vs-secret, kubernetes-rolling-update-rollback, gitops-argocd-vs-push-deploy]
quiz:
  question: "Staging and production differ only in replicas, domain and CPU requests. What's the cleanest Helm setup?"
  options:
    - "Copy the chart into two folders and edit each per environment"
    - "Sprinkle `if env == prod` throughout the templates"
    - "One chart; `values-staging.yaml`, `values-prod.yaml` hold only the differences"
    - "Skip values and fix YAML on the cluster with `kubectl edit` after install"
  answer: 2
  why: "The chart holds what's shared, per-environment values files hold only the differences. Two copied charts drift apart; `kubectl edit` gets overwritten by the next deploy."
  wrong:
    - "Two copies drift apart: every fix has to be remembered in the other one too."
    - "Templates full of `if` are hard to read, and a new environment means editing templates again. Differences belong in values."
    - "Manual edits on the cluster are not in Git and get overwritten by the next `helm upgrade`."
---

## Short answer

Helm is a package manager for Kubernetes. A chart holds YAML templates, values fill in the blanks, and each install becomes a release you can roll back. For just a few simple services, Kustomize is enough.

```mermaid
flowchart TD
  C["Chart: templates/"] --> R["helm upgrade --install"]
  V["values.yaml<br/>+ values-prod.yaml"] --> R
  R --> K["YAML sent to cluster"]
  K --> H["Release revision 7<br/>can helm rollback"]
```

**3 points to say:**

1. One chart, one values file per environment.
2. Releases have history and roll back.
3. Complex templates get hard to read.

## 1. One replica on staging, four in production

Both environments share the Deployment, Service and Ingress; only the replica count, domain and CPU request differ. The shared part lives in the templates, defaults live in `values.yaml`, and `values-prod.yaml` holds just the few lines that change. Later files override earlier ones:

```bash
helm upgrade --install order ./chart \
  -f values.yaml -f values-prod.yaml \
  --set image.tag=3f9c2ab                 # tag = git SHA
helm rollback order 6                     # back to revision 6
```

Copy the chart into two folders and sooner or later someone fixes one and forgets the other. Put `if env == prod` in the templates and every new environment means editing them again.

## 2. Kustomize for a handful of internal services

Kustomize leaves the base YAML untouched and patches it per environment, and it is built into `kubectl apply -k`. For your own team's services that differ by a few numbers, start here, because every file you open is real YAML. Once other teams have to install the chart with many options, Helm is worth its harder-to-read templates.

## 3. Three manifests don't need a chart yet

With one environment and two or three manifests, `kubectl apply -f` does the job, and Helm would only be another layer to debug. Other people's software, such as cert-manager or Prometheus, is still best installed with Helm, since someone already maintains the chart.

## Follow-up questions

- **How do you preview the YAML Helm will send?** `helm template`, or the `helm diff` plugin to compare with what is running.
- **Can secrets go in values?** Don't commit them in plain text; use External Secrets, or encrypt them with SOPS.
- **Trap:** Expecting `helm rollback` to take the database back too. It only reverts Kubernetes objects, so the old code will run on the new schema.
