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

A problem is **the gap between what stakeholders experience and what they expect**, so first establish: **whose problem, what's happening now, what's wanted, how it's measured**. Then ask **"why" repeatedly** (5 Whys) to go from symptom to root cause. When an outcome has several causes, use a **causal diagram** (cause tree) so no branch is missed.

## 1. What does 5 Whys look like?

Example, "the order API is slow":

1. Why slow? p99 went from 200 ms to 3 s at 9 a.m.
2. Why? Threads wait on the connection pool.
3. Why is the pool exhausted? Reporting queries share the DB and hold connections for a long time.
4. Why do they share it? There's no read replica for reporting.
5. Why? Reporting was added later and nobody reviewed the load.

The root cause lies in **process and workload separation**, not in "we need a bigger server".

## 2. Can 5 Whys work on requirements?

- Yes: "add an Excel export button" → why? → accounting needs month-end reconciliation.
- The real goal might be solved by **an automated report**.

## 3. When do you need a causal diagram?

- 5 Whys follows **a single straight line**.
- A causal diagram: each node is an outcome, edges are contributing causes. p99 rising can be pool exhaustion **and** GC pauses **and** a slow dependency.
- Each branch needs **evidence** (metrics, traces, logs), not guesses.

## 4. What if an incident is ongoing?

- Two phases: **limit the damage now** (roll back, switch off a flag, scale temporarily, block bad traffic).
- Only then a calm **root cause analysis** and a blameless postmortem.

## Summary

- Define the problem: whose, current state, desired state, measure.
- 5 Whys from symptom to root, each step backed by evidence.
- Several causes → draw a cause tree.
- Incidents: mitigate first, analyse later.

## Follow-up questions

- **When do you stop asking "why"?** When you reach something you can fix and prevent from recurring.
- **What kinds of causes are there?** Symptom, direct cause, root cause.
- **Trap:** "You must ask exactly 5 times." The number is a hint; sometimes 3 is enough, sometimes you need several branches.

::::deep[The four problem-definition questions applied to the example]
- **Whose?** Shoppers at 9 a.m., and the ops team getting paged.
- **Now?** Order p99 is 3 s in the 9:00–9:30 window.
- **Wanted?** p99 < 300 ms through the whole peak.
- **Measured by?** The `POST /orders` latency histogram and `hikaricp_connections_pending`.

With these four answers, "the API is slow" becomes a verifiable problem: after moving reporting to a replica, those two metrics tell you whether you're done.
::::
