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

Argo Rollouts replaces a Deployment with a Rollout that gives the new version more traffic step by step. Between steps it runs a Prometheus query, and bad numbers make it abort on its own.

| Piece | Role |
|---|---|
| Rollout | a Deployment plus canary steps |
| `setWeight`, `pause` | shift % of traffic, wait |
| AnalysisTemplate | query and success threshold |
| Traffic router | Gateway API, Istio, ALB split real % |
| abort | back to stable |

**3 points to say:**

1. Every canary step is checked.
2. Roll back on metrics, not on someone's eyes.
3. A traffic router gives exact percentages.

## 1. AnalysisTemplate aborts the canary above the error threshold

The Rollout is at `setWeight: 10`, and only a passing analysis moves it to 50%.

```yaml
strategy:
  canary:
    steps:
      - setWeight: 10
      - analysis: { templates: [{ templateName: error-rate }] }
      - setWeight: 50
      - pause: { duration: 10m }
```

It measures the 5xx rate once a minute against a 1% threshold. `failureLimit: 2` tolerates two bad readings; the third, about 2 minutes after the first, fails the analysis. The Rollout aborts: traffic returns to stable and the canary scales to 0.

```yaml
kind: AnalysisTemplate
spec:
  metrics:
    - name: error-rate
      interval: 1m
      count: 5
      failureLimit: 2
      successCondition: result[0] < 0.01
      provider:
        prometheus:
          query: |
            (sum(rate(http_server_requests_seconds_count{app="api",track="canary",status=~"5.."}[2m])) or vector(0))
            / sum(rate(http_server_requests_seconds_count{app="api",track="canary"}[2m]))
```

Without `count` the measurement never ends and the canary is stuck at 10%. `or vector(0)` makes the query return 0 when there are no 5xx errors yet.

## 2. Splitting traffic by router or by pod count

Without a traffic router the Rollout splits by pods: 1 of 10 pods is 10%, and with 3 pods you can't get there. Both versions run at once against one database, so migrations must be backward compatible.

## 3. Canary analysis for a low-traffic service

At 5 requests a minute the `[2m]` window holds 10 requests, and one error is already 10%. Widen the window and lengthen the step.

## Follow-up questions

- **Blue-green vs canary?** See [Blue-green and canary](https://steelreed.com/en/interview/devops/blue-green-vs-canary-deployment/).
- **After an abort?** The Rollout is `Degraded` and its spec still points at the bad version. Revert the tag in Git or ship a fix; `retry` only runs the same version again.
- **Trap:** A query that includes the old pods. A canary failing 4% on 10% of traffic comes out as 0.4% overall and passes. Filter by the canary's label.
