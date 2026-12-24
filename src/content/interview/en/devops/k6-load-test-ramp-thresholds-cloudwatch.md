---
status: hidden
title: "Writing a k6 load test for an API on AWS: VUs, ramping up, a p95 threshold, and what to watch in CloudWatch while it runs?"
level: mid
access: pro
order: 1370
subtopic: aws-ops
tags: [k6, load-test, aws, cloudwatch]
posts: [performance-test-load-stress-soak]
related: [load-stress-soak-test-types, aws-cloudwatch-logs-metrics-alarms, throughput-bottleneck-investigation]
quiz:
  question: "A load test on an EC2 t3.medium (credit mode `standard`): p95 is fine for 15 minutes, then grows 5x at the same load while CPU shows ~20%. Which metric first?"
  options:
    - "EC2 `NetworkIn`, because the network is always the first bottleneck"
    - "`CPUCreditBalance`: out of credits in standard mode, the CPU is throttled to its baseline"
    - "`DiskReadOps`, because the JVM reads more from disk over time"
    - "The S3 object count, because k6 stores its results in S3"
  answer: 1
  why: "T instances run on CPU credits; in standard mode, once they run out the CPU is capped at baseline (20% per vCPU on a t3.medium), so it slows at the same load. T3 defaults to unlimited: no throttling, but extra charges."
  wrong:
    - "The network is not always the first bottleneck. With steady load `NetworkIn` stays flat and cannot explain the 15-minute mark."
    - "A JVM does not read more from disk just because it runs longer. The clue here is CPU stuck near the 20% baseline."
    - "k6 does not store results in S3 by itself, and the S3 object count has no effect on API latency."
---

## Short answer

A **VU** (virtual user) is a loop calling your API. k6 uses **stages** to **ramp up load** and **thresholds** that **fail** the run when p95 or errors go over. While it runs, watch **CloudWatch**: load balancer, instances, database.

```mermaid
flowchart TD
  K["k6: stages, thresholds"] --> L["ALB: TargetResponseTime, 5XX"]
  L --> E["EC2: CPU, CPUCreditBalance"]
  E --> R["RDS: CPU, DatabaseConnections"]
  R --> V["Compare with thresholds: pass or fail"]
```

**3 points to say:**

1. Ramp up, hold, ramp down.
2. p95 and error thresholds fail the test.
3. Watch ALB, EC2 and RDS together.

## 1. What does a k6 script look like?

Like testing a restaurant: guests arrive slowly, the room fills, stays full for a while, and you time how long dishes take.

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';
export const options = {
  stages: [ { duration: '2m', target: 100 }, { duration: '10m', target: 100 }, { duration: '1m', target: 0 } ],
  thresholds: { http_req_duration: ['p(95)<300'], http_req_failed: ['rate<0.01'] },
};
export default function () {
  check(http.get('https://staging.example.com/api/products'), { 'status 200': (r) => r.status === 200 });
  sleep(1);   // user think time
}
```

Run `k6 run load.js`; a crossed threshold makes it exit non-zero, so CI marks it failed.

## 2. What do you watch in CloudWatch?

| Layer | Metric | Signal |
|---|---|---|
| ALB | `TargetResponseTime`, `HTTPCode_Target_5XX_Count` | does it match k6's p95 |
| EC2 | `CPUUtilization`, `CPUCreditBalance` (t3) | CPU at 90%, credits gone |
| RDS | `CPUUtilization`, `DatabaseConnections` | connections hit the pool limit |

EC2 memory is not there by default; add the CloudWatch agent or app metrics (Micrometer).

## 3. Where do you run it?

- A **staging environment like production** (same instance type, same DB config); never fire at production unannounced.
- Run k6 on a different machine from the app, and watch its CPU too.
- Test types and how to set goals: [load, stress, soak](https://steelreed.com/en/interview/testing/load-stress-soak-test-types/).

## Follow-up questions

- **Why `sleep(1)`?** It mimics a real user pausing; without it 100 VUs send far more requests than 100 people.
- **Need an exact request rate?** Use the `constant-arrival-rate` executor instead of VU stages.
- **Trap:** a 15-minute test on a t3 looks fine, then production runs all day and runs out of credits (slow in standard mode, extra charges in unlimited).
