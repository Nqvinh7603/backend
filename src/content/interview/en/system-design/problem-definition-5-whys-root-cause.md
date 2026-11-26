---
title: "How do you define a problem and find its root cause (5 Whys, causal diagram)?"
level: junior
access: free
order: 40
tags: [problem-solving, root-cause]
posts: [giai-quyet-van-de-va-trade-off]
related: [slow-service-optimization-order, trade-off-analysis-like-senior]
---

## Short answer

A problem is the gap between the reality a stakeholder perceives and the reality they expect, so first establish whose problem it is, what is happening now, what is wanted and how it is measured. Then ask "why" repeatedly (5 Whys) to go from symptom to root cause. When an effect has several causes, use a causal diagram (a cause tree) so no branch is missed.

## Deep dive

Example: "the order API is slow".

1. Why slow? p99 rose from 200 ms to 3 s at 9 a.m.
2. Why? Threads wait on the connection pool.
3. Why is the pool exhausted? Reporting queries share the database and hold connections for a long time.
4. Why do they share it? There is no read replica for reports.
5. Why? Reports were added later and nobody reviewed the load.

The root cause is the process and the lack of workload separation, not "we need bigger servers". 5 Whys also works on requirements: "add an Excel export button" → why? → accounting reconciles at month end → the real goal may be solved by an automated report.

The weakness of 5 Whys is that it follows a single line. A causal diagram makes each node an effect and each edge a contributing cause: p99 rising may come from pool exhaustion **and** GC pauses **and** a slow dependency. Each branch needs evidence (metrics, traces, logs), not guesses.

During a live incident, split into two phases: mitigate immediately (rollback, turn off a feature flag, scale temporarily, block bad traffic), then do a calm root cause analysis and a blameless postmortem.

## Tips & follow-ups

- Every "why" must rest on evidence; stop when you reach something you can fix and prevent from recurring.
- Good signal: distinguish symptom, direct cause and root cause.
- Follow-up: "Do you run 5 Whys during an incident?" No: mitigate first, analyse later.
- **Common misconception:** you must ask exactly five times. The number is a hint; sometimes three is enough, sometimes you need several branches.
