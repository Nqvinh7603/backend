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

By default Helm reports **done once the API server accepts the YAML**, before pods run. **`--wait`** waits for pods to be ready; **`--atomic`** **rolls back** after **`--timeout`**. **Hooks** run Jobs at set points, such as a migration.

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

## 1. In CI

No `--wait` is like reporting "delivered" the moment you hand the parcel to the courier.

```bash
helm upgrade --install api ./chart \
  -f values-prod.yaml --set image.tag="$GIT_SHA" \
  --atomic --timeout 5m
```

## 2. A migration hook

```yaml
metadata:
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
```

The migration Job runs before the Deployment switches image, and before the chart's new ConfigMaps and Secrets too: the Job reads the old config unless those are hooks as well. A rollback does not undo the database, so migrations must be backward compatible: add a column first, drop it later.

## Follow-up questions

- **What about Helm 4?** `--atomic` is renamed `--rollback-on-failure`; it works the same way.
- **A first install fails with `--atomic`?** There is no previous revision, so Helm uninstalls the release.
- **Release stuck in `pending-upgrade`?** The last run was interrupted; `helm rollback` to a good revision, then run again.
- **Trap:** "With `--atomic`, everything rolls back." Migrated data and messages already sent do not come back.
