---
title: "How do Helm and Kustomize differ? When do you pick which?"
level: mid
access: pro
order: 1120
subtopic: gitops-helm
tags: [helm, kustomize, kubernetes, gitops]
posts: [kubernetes-cho-backend-dev-phan-2, gitops-va-argo-cd]
related: [helm-charts-values-per-env, helm-upgrade-atomic-hooks, gitops-argocd-vs-push-deploy]
quiz:
  question: "A team has 2 internal services, wants plain YAML, and staging differs from prod only in replicas and image tag. Simplest choice?"
  options:
    - "Kustomize: one base, staging and prod overlays change only replicas and tag"
    - "A custom Helm chart with 40 values per service"
    - "Copy all YAML into 2 folders and edit by hand"
    - "Generate the YAML with Terraform"
  answer: 0
  why: "Kustomize patches plain YAML with overlays, no templates, built into `kubectl apply -k`. Helm fits when you package a chart for others to install, with versions and rollback."
  wrong:
    - "A 40-value template for a difference of replicas and tag is overkill, and a chart is no longer plain YAML."
    - "Two copies drift apart: every change must be made twice and one is easily missed."
    - "It adds a tool and a state file just to produce YAML, while `kubectl apply -k` is built in."
---

## Short answer

**Helm**: **templates** + `values.yaml`, packaged as a versioned chart you install, upgrade and roll back like a package. **Kustomize**: no templates; a plain YAML **base** + per-environment **overlays**, built into `kubectl apply -k`.

| | Helm | Kustomize |
|---|---|---|
| Approach | templates + values | base + patches |
| Packaging, versions | yes (chart, OCI registry) | no |
| Rollback | `helm rollback` | via Git, Argo CD |
| Third-party software | the norm (cert-manager, Prometheus) | rare |
| Readability | messy with many `if`s | real YAML |

**3 points to say:**

1. Helm packages, Kustomize patches.
2. Install third-party software with Helm.
3. You can combine both.

## 1. What does Kustomize look like?

Helm is a form with blanks to fill in; Kustomize is the original with a few sticky notes changing lines.

```yaml
# k8s/overlays/prod/kustomization.yaml
resources: [../../base]
images:
  - name: shop-api
    newTag: "3f9c2a1"
patches:
  - target: { kind: Deployment, name: shop-api }
    patch: |-
      - op: replace
        path: /spec/replicas
        value: 4
```

## 2. How do you choose?

- Internal services with few differences between environments: Kustomize.
- A chart other teams install, with many options: Helm.
- Argo CD reads both; many teams use Helm for third-party software and Kustomize for their own apps.

## Follow-up questions

- **Per-environment values in Helm?** See [Helm charts and per-environment values](https://steelreed.com/en/interview/devops/helm-charts-values-per-env/).
- **See the final YAML before applying?** `helm template` or `kubectl kustomize overlays/prod`.
- **Trap:** "Helm has templates, so it always wins." A chart for 2 services full of `{{ if }}` is one nobody dares to touch.
