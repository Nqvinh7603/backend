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

A VU is a virtual user calling your API in a loop. `stages` ramp the load up, and `thresholds` fail the run when p95 or the error rate goes over. While it runs, watch CloudWatch for the ALB, EC2 and RDS.

```mermaid
flowchart TD
  K["k6: stages, thresholds"] --> L["ALB: TargetResponseTime, 5XX"]
  L --> E["EC2: CPU, CPUCreditBalance"]
  E --> R["RDS: CPU, DatabaseConnections"]
  R --> V["Compare with thresholds: pass or fail"]
```

**3 points to say:**

1. Ramp up, hold, ramp down.
2. Crossing the p95 threshold fails the test.
3. Watch ALB, EC2 and RDS together.

## 1. Writing a k6 script with `stages` and `thresholds`

This script climbs from 0 to 100 VUs in two minutes, holds for ten, then comes down in one. Climbing slowly shows you the load at which p95 starts to get worse.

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

The limits are p95 under 300 ms and errors under 1%. Cross either one and `k6 run load.js` exits non-zero, so CI goes red.

## 2. Finding the bottleneck with CloudWatch metrics

k6 only knows the API is slow. To see where, put these three layers side by side:

| Layer | Metric | Signal |
|---|---|---|
| ALB | `TargetResponseTime`, `HTTPCode_Target_5XX_Count` | does it match k6's p95 |
| EC2 | `CPUUtilization`, `CPUCreditBalance` (t3) | CPU at 90%, credits gone |
| RDS | `CPUUtilization`, `DatabaseConnections` | connections hit the pool limit |

A t3 in `standard` mode is held at its baseline once credits run out, so CPU reads 20% while the API crawls. EC2 memory isn't there by default; install the CloudWatch agent or read it from Micrometer.

## 3. Run k6 on a separate machine

k6 uses CPU too, and on the app's machine the two would distort each other's numbers. Run it elsewhere and watch that machine's CPU. Aim it at a staging environment with production's instance type and DB config. For picking a test type, see [load, stress, soak](https://steelreed.com/en/interview/testing/load-stress-soak-test-types/).

## Follow-up questions

- **Why `sleep(1)`?** It stands in for a real user pausing. If the API answers in 50 ms and you drop the sleep, each VU makes 20 calls a second.
- **Need an exact request rate?** Use the `constant-arrival-rate` executor instead of VU stages.
- **Trap:** Trusting a 15-minute test on a t3. Production runs all day and can use up the credits: `standard` slows down, `unlimited` costs extra.
