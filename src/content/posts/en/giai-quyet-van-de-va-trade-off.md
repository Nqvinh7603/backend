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
### What a problem is and three ways to solve it
A problem is the gap between what a **stakeholder** sees today and what they expect. There are three ways to close it.

```mermaid
flowchart TD
  G["Gap: perceived vs expected"] --> A["Change reality (often the most expensive)"]
  G --> B["Change the perception"]
  G --> C["Adjust the expectation"]
```

### Analysing overloaded elevators with a causal diagram
Two elevators are overloaded every morning. A **causal diagram** helps compare the options, and spreading demand is far cheaper than adding capacity.

| Direction | Cost | Time |
| --- | --- | --- |
| Add an elevator (capacity) | Very high | Months to years |
| Stagger clock-in times (demand) | Almost zero | A week |
| Mirrors, TV in the lobby (perception) | Low | A day |

### Seven steps for solving a problem
Start with a **problem statement**, one sentence with a stakeholder and a number, such as "staff wait 4 s (p99) at 9 a.m., target under 800 ms".

- Define the problem, break it down fully (MECE), drop minor branches (80/20).
- Analyse, plan, build a PoC, execute and measure.
- Compare before and after; if the hypothesis was wrong, break it down again.
- Present the conclusion first (ADR, postmortem).

### 5 Whys to find a root cause you can fix
Keep asking "why" until you reach something you can fix in the system, as in this double charge.

```mermaid
flowchart TD
  A["Two payment records"] --> B["Client retried after a 10 s timeout"]
  B --> C["Payment gateway took 12 s"]
  C --> D["No idempotency key, no unique constraint"]
  D --> E["Root: assumed clients never retry"]
```

### Review checklist for distributed designs
Ask about these five points when a design has queues or several services.

- Order: what if messages arrive out of order?
- Duplication: what if one is processed twice?
- Relationship and direction: who owns the data, who calls whom?
- Consistency: sync or async, and how much lag is acceptable?

### Remember
- The three ways are changing reality, perception or the expectation.
- A problem statement always has a stakeholder and a number.
- Measure from the user's side before optimizing.
- In an incident, limit the damage first, then find the root cause.
### Interview points
- What if the system is overloaded at 9 a.m.? → Measure, try spreading the load, then add capacity.
- What if your boss says "add Redis"? → Treat it as an option, ask for the goal and measure.
- What does a causal diagram add to 5 Whys? → It shows every branch when there are several causes.
### Common mistakes
- Opening the meeting with a technology before stating the problem.
- Stopping 5 Whys at "human error" before finding the gap in the system.
- Tuning queries when most of the time goes to the frontend.
::::

Your boss stops by: "The revenue report is so slow, can you look into using Elasticsearch?" It is easy to say yes, because it sounds like a clear task. Two weeks later you have another cluster to look after, and the report may still be slow.

Someone who has been through this comes back with a different answer. They measure, and the monthly report takes 45 seconds. They ask the accountants, and data that is an hour old is fine. So a summary table, refreshed every hour, brings the report under 5 seconds without adding any system.

## Write a problem statement before choosing technology

They got there by writing a problem statement, which takes about ten minutes:

```text
Stakeholders: accountants (daily), the CFO (month end).
Reality:      the monthly report takes 45 s during the last 3 days of the month.
Expectation:  under 5 s; data up to 1 hour old is acceptable (to confirm).
Scope:        the revenue report only.
Constraints:  no new systems this quarter; data lives in PostgreSQL.
Assumptions:  the query is slow (not yet measured), not the Excel export.
Real question: "use Elasticsearch" is an option; the goal is "monthly report under 5 s".
```

The last two lines matter most. "The query is slow" is still a guess, so the next job is to measure. And Elasticsearch is only one option among several.

When somebody opens with the name of a technology, you don't have to argue. Ask "which number do we want to change, and for whom", and the conversation returns to the real problem. Make AI do the same: have it write this part and list what hasn't been checked before it may propose anything. The exception is during an incident, when you roll back first and ask later.

## Three ways to solve it: system, perception or expectation

Take a building with two elevators that are packed every morning, to the annoyance of the staff. Adding another takes a year and a lot of money. Some places spread the start of work between 8:00 and 9:30, which costs almost nothing. Others put mirrors and a TV in the lobby. The elevators are exactly as slow as before, yet complaints drop, because people have something to look at.

```mermaid
flowchart LR
  P["Perceived reality"] -- "gap = the problem" --> E["Expected reality"]
  S1["Change reality"] -.-> P
  S2["Change perception"] -.-> P
  S3["Adjust expectations"] -.-> E
```

Software has the same three directions. Adding machines is the first. Moving a batch to another hour, putting work in a queue, or limiting request rates spreads the load, like staggering the start of work. Showing the page outline before the data arrives, or returning `202` with a job status, improves perception, like the mirrors in the lobby.

I usually try spreading the load first, then work on how it feels, and add machines last, once measurements show the other two aren't enough. Remember that perception can be measured too. If the API answers in 800 ms but the screen stays blank for 3 seconds, users who say "slow" are right, and nobody will notice another round of query tuning.

## Using 5 Whys to find the root cause of an incident

After an incident, 5 Whys means asking "why" again and again to get from the symptom to the root. The number 5 doesn't matter; where you stop does. Stop at "A forgot to check" and next time B will forget. Ask once more, "why could that reach production", and you find things you can fix: a missing test, a missing unique constraint, no alert.

This method follows a single line of causes. When a failure needs two or three conditions at once, draw a causal diagram on paper. You will see all the branches, and it is often enough to cut the cheapest one.

## Review checklist for designs with queues and several services

Systems with several services tend to fail in the same few ways, so before approving one I ask about order, repeats, data ownership, call direction and lag. What if the cancel message arrives before the create message? What if a worker runs a second time? Do two services write to the same table? Does A call B, which calls A again? What do you see if you read from a replica right after writing?

These questions take a few minutes in a review. A short version is in the notes at the top of this post, ready to paste into your team's PR template.

## Exercises

### Exercise 1: Apply 5 Whys to a job that sent three emails

A reminder job sent a customer three identical emails in one night. Keep asking "why" until you reach something you can fix in the system.

::::deep[Solution for Exercise 1]
- Why three times? There are three pods and every pod runs the job.
- Why does every pod run it? `@Scheduled` runs on every instance, and last week the system scaled itself from 1 to 3 pods.
- Why did nobody see it coming? The test environment has only 1 pod.
- Why doesn't the job guard against duplicates? When it was written, everyone quietly assumed a single instance, and nobody wrote that down.

The root is an assumption that was never recorded. Fix it in two layers: a lock so that only one pod runs the job each time (ShedLock), and a sent mark per `reminder_id` with a unique constraint, so an accidental second run does no harm. Then add "what if this runs on several instances" to the review list.
::::

### Exercise 2: Choose a fix for an app that is slow at 9 a.m.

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
