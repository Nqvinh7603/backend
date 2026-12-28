---
title: "Problem solving like a senior: definitions, causal diagrams, 5 Whys and a checklist"
description: "Your boss suggests Elasticsearch for a slow report, and a summary table turns out to be enough. How to find the real problem before discussing technology, three directions for solving it, and when to stop asking why."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [problem-solving, root-cause-analysis, critical-thinking, five-whys, causal-diagram]
---

> **Problem solving and trade-offs** series: **1. Problem solving** · [2. Analysing trade-offs](/en/posts/phan-tich-trade-off-nhu-senior)

:::summary
A problem is the gap between what someone sees and what they expect, so first ask who that person is and what number they expect. There are three ways to close it: change the system, change how it feels, or adjust the expectation, and the first is usually the most expensive. After an incident, keep asking "why" until you reach something you can fix in the system.
:::

::::sheet
### What a problem is
A problem is the **gap** between the reality a **stakeholder** perceives and the reality they expect. So there are three ways to close it, not one.

```mermaid
flowchart TD
  G["Gap: perceived vs expected"] --> A["Change reality (often the most expensive)"]
  G --> B["Change the perception"]
  G --> C["Adjust the expectation"]
```

### The rush-hour elevator case
Two elevators are overloaded every morning. Break it down with a **causal diagram**, then price each leaf: spreading **demand** is far cheaper than adding **capacity**.

| Direction | Cost | Time |
| --- | --- | --- |
| Add an elevator (capacity) | Very high | Months to years |
| Stagger clock-in times (demand) | Almost zero | A week |
| Mirrors, TV in the lobby (perception) | Low | A day |

### The seven-step process
Start with a **problem statement**: one sentence, with a stakeholder and a number, like "p99 is 4 s at 9–10 a.m., target < 800 ms". Finish by checking against data.

- Define → break down (MECE) → drop minor branches (80/20)
- Analyse and plan → execute, measure, build a PoC
- Verify before/after numbers; wrong hypothesis, break down again
- Present top-down: ADR, postmortem

### 5 Whys down to a fixable root
Keep asking "why" until you reach something **fixable at the system level**. Example: a customer charged twice:

```mermaid
flowchart TD
  A["Two payment records"] --> B["Client retried after a 10 s timeout"]
  B --> C["Payment gateway took 12 s"]
  C --> D["No idempotency key, no unique constraint"]
  D --> E["Root: assumed clients never retry"]
```

### Distributed design checklist
Review a design with queues or several services using five questions:

- **Order**: is ordering guaranteed?
- **Duplication**: what if it runs twice?
- **Relationship, direction**: who owns the data, who calls whom?
- **Consistency**: sync or async, how much lag is OK?

### Remember
- Three levers: change reality, perception or expectation.
- A problem statement always has a stakeholder and a number.
- Measure from the user's side before optimizing.
- Incidents: limit damage now, fix the root later.
### Interview points
- System overloaded at 9 a.m.? → Measure first; spread demand before adding capacity.
- Boss says "add Redis"? → Treat it as an option; ask the goal, measure.
- What does a causal diagram add to 5 Whys? → Every branch when causes are many.
### Common mistakes
- The first sentence in the meeting names a technology, not a problem.
- Stopping 5 Whys at "human error" instead of the system gap.
- Tuning backend queries when the real time is spent in the frontend.
::::

Your boss stops by: "The revenue report is so slow, can you look into using Elasticsearch?" It is easy to say yes, because it sounds like a clear task. Two weeks later you have another cluster to look after, and the report may still be slow.

Someone who has been through this comes back with a different answer. They measure, and the monthly report takes 45 seconds. They ask the accountants, and data that is an hour old is fine. So a summary table, refreshed every hour, brings the report under 5 seconds without adding any system.

## Write it down before discussing technology

The difference is these few lines, written in ten minutes:

```text
Stakeholders: accountants (daily), the CFO (month end).
Reality:      the monthly report takes 45 s during the last 3 days of the month.
Expectation:  under 5 s; data up to 1 hour old is acceptable (to confirm).
Scope:        the revenue report only.
Constraints:  no new systems this quarter; data lives in PostgreSQL.
Assumptions:  the query is slow (not yet measured), not the Excel export.
Real question: "use Elasticsearch" is an option; the goal is "monthly report under 5 s".
```

The last two lines are worth the most. "The query is slow" is still a guess, so the next job is to measure. And Elasticsearch goes back to where it belongs, as one option among several.

When somebody opens with the name of a technology, you don't have to argue. Ask "which number do we want to change, and for whom", and the conversation finds its own way back. Make AI do the same: have it write this part and list what hasn't been checked before it may propose anything. The exception is when the system is on fire. Roll back first, ask later.

## The two elevators

A building has two elevators, packed every morning, and the staff are annoyed. Adding another takes a year and a lot of money. Some places spread the start of work between 8:00 and 9:30, which costs almost nothing. Others put mirrors and a TV in the lobby. The elevators are exactly as slow as before, yet complaints drop, because people have something to look at.

```mermaid
flowchart LR
  P["Perceived reality"] -- "gap = the problem" --> E["Expected reality"]
  S1["Change reality"] -.-> P
  S2["Change perception"] -.-> P
  S3["Adjust expectations"] -.-> E
```

Software has the same three directions. Adding machines is the first. Moving a batch to another hour, putting work in a queue, or limiting request rates is spreading the start of work. Showing the page outline before the data arrives, or returning `202` with a job status, is the mirror in the lobby.

I usually try spreading the load first, then work on how it feels, and add machines last, once measurements show the other two aren't enough. Remember that perception can be measured too. If the API answers in 800 ms but the screen stays blank for 3 seconds, users who say "slow" are right, and nobody will notice another round of query tuning.

## Asking why, and knowing where to stop

After an incident, 5 Whys means asking "why" again and again to get from the symptom to the root. The number 5 doesn't matter; where you stop does. Stop at "A forgot to check" and next time B will forget. Ask once more, "why could that reach production", and you find things you can fix: a missing test, a missing unique constraint, no alert.

This follows a single line. When a failure needs two or three conditions at once, draw a causal diagram on paper. You will see all the branches, and it is often enough to cut the cheapest one.

## Five words for checking a design with a queue

Systems with several services break in a few familiar ways, so before approving one I ask about order, repeats, data ownership, call direction and lag. What if the cancel message arrives before the create message? What if a worker runs a second time? Do two services write to the same table? Does A call B, which calls A again? What do you see if you read from a replica right after writing?

These questions take a few minutes in a review. The full list is in the notes at the top of this post, ready to paste into your team's PR template.

## Exercises

### Exercise 1: Three emails in one night

A reminder job sent a customer three identical emails in one night. Keep asking "why" until you reach something you can fix in the system.

::::deep[Solution for Exercise 1]
- Why three times? There are three pods and every pod runs the job.
- Why does every pod run it? `@Scheduled` runs on every instance, and last week the system scaled itself from 1 to 3 pods.
- Why did nobody see it coming? The test environment has only 1 pod.
- Why doesn't the job guard against duplicates? When it was written, everyone quietly assumed a single instance, and nobody wrote that down.

The root is an assumption that was never recorded. Fix it in two layers: a lock so that only one pod runs the job each time (ShedLock), and a sent mark per `reminder_id` with a unique constraint, so an accidental second run does no harm. Then add "what if this runs on several instances" to the review list.
::::

### Exercise 2: The app is slow at 9 a.m.

Users complain that the app is slow from about 8:45 to 9:30 every morning. AI suggests doubling the number of pods. Give at least one option for each direction from the elevator story, and say when adding pods is right.

::::deep[Solution for Exercise 2]
More capacity: index the heaviest query, add pods or enlarge the connection pool.

Spread the load: move the 9:00 batch to another hour, vary cache lifetimes slightly so entries don't all expire together, limit clients that call in bursts.

Perception: show the page outline first and load the important part first.

Measure, then choose. If pod CPU is at 90% and queries are fast, adding pods is right. If the database is the bottleneck, more pods only make it worse. And if a 9:00 batch causes most of the load, moving it solves the problem at almost no cost.
::::

## Useful phrases for interviews

- "Before I propose anything, can I check whose problem this is and how we measure it today?"
- "Let me restate the problem in one sentence, with a number, so we agree on what 'done' means."
- "There are three ways to close this gap: change the system, change how it's perceived, or adjust the expectation."
- "This looks like a demand problem rather than a capacity problem, so I'd start by spreading the load."
- "I'm making an assumption here that clients don't retry; if that's wrong, the design changes."
- "Let's separate mitigation from the root cause: roll back now, investigate once it's stable."
- "Going one level deeper: why did the system allow that mistake without anyone noticing?"
- "My recommendation first, then the reasoning: we should move the batch job, because it accounts for most of the load at nine."
- "Before adding Redis, I'd like to measure where the time actually goes."
