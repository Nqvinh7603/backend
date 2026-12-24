---
title: "Automated canary with Argo Rollouts: how do you shift traffic in steps and roll back on metrics?"
level: senior
access: pro
order: 1170
subtopic: gitops-helm
tags: [argo-rollouts, canary, kubernetes, prometheus, deployment]
posts: [gitops-va-argo-cd]
related: [blue-green-vs-canary-deployment, argocd-app-of-apps-sync-waves, promql-rate-irate-histogram-quantile]
quiz:
  question: "A canary Rollout goes 10% → 50% → 100% with an analysis of the 5xx rate from Prometheus, threshold 1%. At 10%, errors hit 4%. What happens?"
  options:
    - "It continues to 50% because only 10% of users are affected"
    - "It stops and waits for someone to read the logs"
    - "It deletes all old pods"
    - "The analysis fails and the Rollout aborts: traffic goes back to stable, canary to 0"
  answer: 3
  why: "An AnalysisRun runs the query on a schedule; crossing the threshold enough times fails it. The Rollout aborts and sends all traffic back to the stable version without anyone on call clicking."
  wrong:
    - "The next step only runs when the analysis passes. 4% is over the 1% threshold, so the Rollout does not go to 50%."
    - "Waiting for a person is what a `pause` step with no duration does. A failed analysis aborts the Rollout with nobody clicking."
    - "The old pods are the stable version and are kept to take all the traffic back. What scales to 0 is the canary."
---

## Short answer

**Argo Rollouts** replaces a Deployment with a **Rollout** that shifts traffic in **steps** (10% → 50% → 100%) and runs an **analysis** (a Prometheus query) between steps. Bad metrics mean **abort**: traffic returns to the old version.

| Piece | Role |
|---|---|
| Rollout | a Deployment plus canary steps |
| `setWeight`, `pause` | shift % of traffic, wait |
| AnalysisTemplate | query and success threshold |
| Traffic router | NGINX, Gateway API, Istio split real % |
| abort | back to stable |

**3 points to say:**

1. Every canary step is checked.
2. Roll back on metrics, not on someone's eyes.
3. A traffic router gives exact percentages.

## 1. Example

Like letting a few tables taste a new dish first; if they don't like it, it never reaches the whole restaurant.

```yaml
strategy:
  canary:
    steps:
      - setWeight: 10
      - analysis: { templates: [{ templateName: error-rate }] }
      - setWeight: 50
      - pause: { duration: 10m }
```

```yaml
kind: AnalysisTemplate
spec:
  metrics:
    - name: error-rate
      interval: 1m
      failureLimit: 2
      successCondition: result[0] < 0.01
      provider:
        prometheus:
          query: |
            sum(rate(http_server_requests_seconds_count{app="api",track="canary",status=~"5.."}[2m]))
            / sum(rate(http_server_requests_seconds_count{app="api",track="canary"}[2m]))
```

## 2. What does it need to work?

- Without a traffic router, % follows pod count (1 of 10 pods = 10%), which is rough.
- Enough traffic: at 5 requests a minute, one error is already 20%.
- Both versions run at once, so database migrations must be backward compatible.

## Follow-up questions

- **Blue-green vs canary?** See [Blue-green and canary](https://steelreed.com/en/interview/devops/blue-green-vs-canary-deployment/).
- **What is Flagger?** Same idea, usually paired with Flux.
- **After an abort?** The Rollout is `Degraded` and its spec still points at the bad version: revert the tag in Git or ship a fix; `retry` only runs the same version again.
- **Trap:** a query that counts errors across old and canary pods: the canary's errors on 10% of traffic get diluted below 1% and it passes. Filter by the canary's label.
