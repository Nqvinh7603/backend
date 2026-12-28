---
title: "What if `helm upgrade` fails halfway? How do you use `--atomic`, `--wait`, hooks and `helm rollback`?"
level: mid
access: pro
order: 1130
subtopic: gitops-helm
tags: [helm, kubernetes, ci-cd, rollback]
posts: [kubernetes-cho-backend-dev-phan-2, ci-cd-pipeline-cho-backend]
related: [helm-charts-values-per-env, helm-vs-kustomize, db-migration-during-rolling-deploy]
quiz:
  question: "Release `api` is at revision 12. You run `helm upgrade --install api ./chart --atomic --timeout 5m`. New pods don't pass readiness within 5 minutes. Result?"
  options:
    - "The release is marked failed and you fix it by hand"
    - "Helm deletes the whole release"
    - "Helm rolls back to the previous revision on its own"
    - "Helm ignores it and reports success"
  answer: 2
  why: "`--atomic` also turns on `--wait`: it waits for resources to be ready and rolls back to the previous revision after the timeout. Without it, Helm reports success as soon as the YAML is sent, even if pods crash."
  wrong:
    - "That is what happens with `--wait` alone; with `--atomic` Helm rolls back instead of leaving the release failed."
    - "`--atomic` deletes a release only when a first install fails; here revision 12 exists to go back to."
    - "`--atomic` implies `--wait`, so Helm waits for ready pods and treats the timeout as a failure."
---

## Short answer

By default Helm reports success once the API server accepts the YAML, before any pod runs. `--wait` makes it wait for ready pods, and `--atomic` rolls back when `--timeout` passes. Hooks run Jobs such as a migration.

| Command, flag | What it does |
|---|---|
| `helm upgrade --install` | install if missing, else upgrade |
| `--wait --timeout 5m` | wait for ready pods |
| `--atomic` | roll back on failure |
| `helm history api` | list revisions |
| `helm rollback api 12` | go back to revision 12 |

**3 points to say:**

1. Without waiting, the pipeline is green while pods crash.
2. `--atomic` lets CI roll back by itself.
3. Hook migrations must stay backward compatible.

## 1. Catching failed deploys with `--wait` and `--atomic`

Without `--wait`, `helm upgrade` sends the YAML and exits with code 0. CI sees success while the new pods may be crashing over a missing environment variable. The command in CI should be:

```bash
helm upgrade --install api ./chart \
  -f values-prod.yaml --set image.tag="$GIT_SHA" \
  --atomic --timeout 5m
```

Say the release is at revision 12, so this upgrade is 13. If pods don't pass readiness within 5 minutes, Helm goes back to the content of 12, records it as revision 14, and the command returns an error so the pipeline turns red. With `--wait` alone the pipeline is red too, but the release stays failed until someone deals with it.

## 2. Running migrations with a `pre-upgrade` hook

```yaml
metadata:
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
```

This Job runs even before the chart's new ConfigMaps and Secrets are applied, so it reads the old config unless those are hooks as well. `pre-upgrade` also doesn't fire on the very first install; add `pre-install` if you need it there.

If the new pods then fail, Helm reverts the Deployment but the database keeps the new schema. So a migration has to leave the old code working: add a column in this release, drop the old one in a later release.

## Follow-up questions

- **What about Helm 4?** `--atomic` is renamed `--rollback-on-failure`; it works the same way.
- **A first install fails with `--atomic`?** There is no previous revision, so Helm uninstalls the release.
- **Release stuck in `pending-upgrade`?** The last run was interrupted; `helm rollback` to a good revision, then run again.
- **Trap:** Treating `--atomic` as a transaction over the whole system. Migrated data and messages already sent don't come back.
