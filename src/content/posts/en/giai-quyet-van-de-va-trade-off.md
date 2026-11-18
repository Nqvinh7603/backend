---
title: "Problem solving like a senior: definitions, causal diagrams, 5 Whys and a checklist"
description: "A problem is the gap between a stakeholder's perceived and expected reality; the elevator case study with a causal diagram, a seven-step process, a critical-thinking checklist, 5 Whys, Seven-So-What, 80/20, and an order, duplication, relationship, direction, consistency checklist for distributed systems."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [problem-solving, root-cause-analysis, critical-thinking, five-whys, causal-diagram]
---

> **Problem solving and trade-offs** series: **1. Problem solving** · [2. Analysing trade-offs](/en/posts/phan-tich-trade-off-nhu-senior)

A junior engineer gets a ticket and makes it work. A senior engineer gets a *situation* ("customers say the system is slow", "our cloud bill doubled", "the other team wants to split out a microservice") and has to work out what the real problem is, whose problem it is, and how far it's worth solving. System design interviews grade this first, too: do you clarify the problem before you start drawing boxes?

This is part 1 of the series, about problem solving: what a problem is, the elevator case study with a causal diagram, a seven-step process, a toolbox (5 Whys, Seven-So-What, 80/20 and friends) and a short checklist for backend engineers. Part 2, [Analysing trade-offs like a senior](/en/posts/phan-tich-trade-off-nhu-senior), picks up where this leaves off: choosing between the solutions you find. No prerequisites.

## 1. What is a problem?

The definition used throughout: **a problem is the gap between the reality a stakeholder perceives and the reality they expect.**

Three words in that sentence do the heavy lifting:

- **Stakeholder**: a problem always belongs to *someone*. For the same system, the on-call team's problem is "alerts all night"; the CFO's problem is "the AWS invoice".
- **Perceives**: not objective reality. Users may call the app "slow" because a blank spinner turns for three seconds, while the API itself takes 800 ms.
- **Expect**: expectations may or may not be reasonable. "The report must be real time" sometimes means "ready by 9 a.m. every day".

The definition gives you **three ways to close the gap**, not one:

1. **Move reality towards the expectation**: make the system faster, cheaper, more stable. Engineers think of this first, and it's usually the most expensive.
2. **Change how reality is perceived**: progress bars, partial results, a "we're working on it" email, cached data labelled "updated 2 minutes ago".
3. **Adjust the expectation**: negotiate the SLA, pin down how many seconds "real time" means, explain why exporting two million rows has to run in the background.

```mermaid
flowchart LR
  P[Perceived reality] -- gap = problem --> E[Expected reality]
  S1[1 · Change reality] -.-> P
  S2[2 · Change perception] -.-> P
  S3[3 · Adjust expectation] -.-> E
```

Options 2 and 3 aren't about fooling users. They're often the cheapest and the most correct, because many gaps are about information rather than performance.

## 2. Case study: the elevators at rush hour

An office building has a lot of employees but only two elevators. At the morning peak the elevators are overloaded, many people clock in late, and they complain to building management.

### 2.1 Whose problem is it?

Before thinking about solutions, list the stakeholders: employees (who ride the elevators), building management (who receive the complaints), the owner (who pays if more elevators are installed), and maybe the tenant companies (who set the clock-in time).

The course illustrates this with a cartoon of a cot mobile: the parents (the buyers) see beautiful animals from the side, while the baby (the user) lying underneath sees only... their bottoms. **The person who pays (the client) and the person who uses (the user) are often different people**, with different expectations.

:::pitfall[The people who pay and the people who use expect different things]{level=mid}
In B2B software the client is whoever signs the contract (a director, procurement) and the users are the employees who use it every day. Clients want reports and control; users want fast flows with few steps. A feature that pleases the client (five extra mandatory fields so the reports look good) can make users hate the product. Before solving anything, ask: whose problem is this, who measures success, who pays, and who lives with the consequences? If you can't answer, you're solving a problem nobody has defined yet.
:::

### 2.2 A causal diagram

Instead of jumping straight to "install another elevator", break the symptom down into causes with a causal diagram. Read it top-down: each node is the result of its children (combined with AND or OR):

```mermaid
flowchart TD
  F[Employees are frustrated] --> W[They wait too long]
  F --> N[Nothing to do while waiting]
  W --> T[Elevators serve slowly]
  W --> M[Too many people at once]
  T --> T1[Elevators are slow]
  T --> T2[Too few elevators]
  T1 --> S1[Upgrade elevators]
  T2 --> S2[Add elevators]
  M --> S3[Widen the clock-in window]
  N --> S4[Mirrors, TV news in the lobby]
```

"Frustrated" happens when people *wait too long* **and** *have nothing to do*. "Wait too long" is caused by *elevators serving slowly* **and** *too many people at the same time*. "Serving slowly" means *the elevators are slow* **or** *there are too few of them*.

The four leaves give four directions with very different costs:

| Direction | Acts on | Cost | Time |
| --- | --- | --- | --- |
| Upgrade the elevators | Capacity | Very high | Months |
| Add elevators | Capacity | Very high, sometimes impossible | Months to years |
| Widen clock-in to 8:00–9:30 | Demand | Close to zero | A week |
| Mirrors, TV in the lobby | Perception | Low | A day |

The lesson: **the cheapest fixes usually come from acting on demand or perception, not capacity.** And it maps straight onto software:

- *Adding an elevator* = scaling out, buying a bigger machine.
- *Widening the clock-in window* = rate limiting, queues for load levelling, staggering batch jobs, jittering cache TTLs so keys don't expire together.
- *Mirrors in the lobby* = progress indicators, skeleton UIs, returning `202 Accepted` with a job status, optimistic UI.

:::tradeoff[Add capacity, reduce demand or change perception]{level=senior}
When a system is overloaded at peak, there are three families of fixes:
- **Add capacity** (more pods, more replicas, bigger machines): easy to explain and works immediately, but costs money continuously and only moves the limit instead of removing it.
- **Reduce or spread demand** (rate limits, queues, staggered batches, caching, TTL jitter): cheap and often far more effective against spiky load, at the cost of higher latency or a limited experience for some requests.
- **Change perception** (progress, `202 Accepted` + polling, showing slightly old data with a timestamp): nearly free, but useless if users genuinely need the result now.
Choose by asking: is the load high all day or only for a few minutes? Do users need the result immediately, or just to know it's being handled? The answer is usually a mix: spread demand first, change perception for what's left, and add capacity only once you've measured and the other two aren't enough.
:::

## 3. A problem-solving process

The seven steps below build on the classic five-step McKinsey-style process and add two final steps that engineers tend to skip:

1. **Define the problem**: one sentence, with a stakeholder and a number. "Search API p99 is 4 s between 9 and 10 a.m.; the target is under 800 ms" beats "search is slow".
2. **Break it into issues**: use a tree like the causal diagram above. Branches should be MECE (mutually exclusive, collectively exhaustive).
3. **Eliminate non-key issues**: apply 80/20 and keep only the branches likely to matter most.
4. **Analyse the issues and plan the work**: for each remaining branch, what's the hypothesis, what data would confirm or refute it, who does it, how long.
5. **Do the work**: measure, experiment, build a PoC.
6. **Validate with data**: before and after numbers, not "it feels faster".
7. **Present and share**: write it up so others understand (an ADR, a postmortem, a top-down message).

```mermaid
flowchart LR
  A[1 · Define] --> B[2 · Break down]
  B --> C[3 · Drop minor issues]
  C --> D[4 · Analyse, plan]
  D --> E[5 · Do the work]
  E --> F[6 · Validate with data]
  F --> G[7 · Present]
  F -- hypothesis wrong --> B
```

### 3.1 A critical-thinking checklist for step 1

A good problem statement answers:

- **Goals**: what does success look like, and how is it measured?
- **Scope**: what's in, what's out?
- **Constraints**: budget, deadline, mandatory technology, regulation.
- **Assumptions**: what are we treating as true without having checked it?
- **Stakeholders** and **timeline**.
- **The real question**: what does the person asking to "add Redis" actually want? Usually something like "the home page loads in under a second".
- **Past efforts**: who tried what, and why didn't it work?
- **New lenses**: look at it from the user's side, the operator's side, the cost side.
- **Root causes**: are we looking at a symptom or a cause?

The course uses an Input → Processor → Output picture with dashed arrows: **hidden inputs** (config, the system clock, the JVM time zone, whatever is sitting in a cache) and **hidden outputs** (logs, emitted events, emails, side effects on other systems). Many "can't reproduce" bugs live in hidden inputs; many incidents that spread live in hidden outputs.

### 3.2 Three common traps

**Jumping to solutions too quickly.** The brain has two modes (in Kahneman's terms, System 1 is fast and reactive, System 2 is slow and deliberate). The course compares them to boxing versus chess, or to football: escaping the press has to be fast and instinctive, but once you're in space you need the calm to pick the killer pass. Engineers need both: an incident at 2 a.m. calls for reflexes (roll back first, ask later), a redesign calls for slow thinking.

:::pitfall[Jumping to a solution before understanding the problem]{level=mid}
The tell: the first sentence in the meeting is the name of a technology ("let's use Kafka", "add Redis", "split it into microservices"). The result: you optimise something that isn't the bottleneck, add a new system to operate, and the real problem is still there. The fix: require a one-sentence problem statement with a number and a stakeholder before discussing solutions; during incidents, keep "mitigate now" (fast reflexes, like a rollback) separate from "fix the root cause" (slow, data-driven).
:::

**Solving the wrong problem.** Example: two weeks of query tuning take p99 from 400 ms to 120 ms, and users still complain, because the real time goes into 6 MB of JavaScript.

:::pitfall[A technically excellent fix for the wrong problem]{level=mid}
A solution can be technically excellent and still close no gap for any stakeholder. Examples: tuning backend queries when most of the wait is in the frontend; caching an endpoint that hardly anyone calls; scaling the database when the real culprit is a batch job running at 9 a.m. The fix: measure from the user's point of view first (RUM, end-to-end traces), find out where the time actually goes, and write down the number that means "done" in the problem statement.
:::

**Refusing to expand the problem.** Everyone has a "box" of things they know. If you only look for answers inside it (the team knows Java, so every problem is solved with another Java service), you miss simpler answers outside it: an index, a CDN setting, a change to the business process, or simply not doing it.

## 4. The toolbox

| Tool | Used for | Sample question |
| --- | --- | --- |
| 5 Whys | Finding the root cause or the real goal | Ask "why?" until you reach something fixable at the system level |
| Cartesian doubt | Questioning assumptions | "Is this definitely true? Where's the evidence?" |
| Socratic questions | Expanding knowledge, correcting assumptions | "If that's true, what else must be true?" |
| 80/20 (Pareto) | Dropping non-key issues | "Which 20% of causes produce 80% of the waiting?" |
| Seven-So-What | Evaluating a solution's consequences | "We do that. So what? And then what?" repeated a few times |

### 4.1 5 Whys on a backend incident

A customer was charged twice.

1. Why? There are two payment records for the same order.
2. Why two records? The client resent the request after a 10-second timeout.
3. Why did the first request time out? The payment gateway took 12 seconds while it was degraded.
4. Why did the second request create a new payment? The API has no idempotency key and the payment table has no unique constraint per order.
5. Why not? The original design assumed "clients never retry".

The root cause is a **wrong assumption** at design time, not "the gateway was slow". The fix: an Idempotency-Key plus a unique constraint (see [Idempotency in distributed systems](/en/posts/idempotency-trong-he-thong-phan-tan)), and an updated design checklist so every write API has to answer "what happens on retry?".

:::pitfall[5 Whys that stop at "human error"]{level=senior}
If your chain of whys ends with "because developer A forgot to check", you haven't reached the root. Keep asking: why did the system let someone forget without anyone noticing? Missing tests, a missing DB constraint, a missing review checklist item, a missing alert? A good root cause is something you can fix at the system or process level, so that the next person can't make the same mistake. Also, incidents usually have several causal branches; a single straight line of whys easily misses one, so combine it with a causal diagram.
:::

### 4.2 Seven-So-What on a proposed solution

Proposal: "Add a Redis cache to the product detail API."

- So what? Reads get faster and the database gets lighter.
- So what? Data can be stale until the TTL expires. Is a wrong price for a few minutes acceptable?
- So what? If not, we must invalidate on update and handle the races between reads and writes (see [Cache-aside and invalidation](/en/posts/cache-aside-va-invalidation)).
- So what? One more system to operate and monitor, plus a plan for when Redis dies (see [Cache incidents](/en/posts/su-co-cache-avalanche-breakdown-penetration)).
- So what? When Redis dies, all the load lands on the database at peak time...

After a few rounds you have a list of consequences to put in the "harmful effects" column when you score options with the ideality formula (see [part 2](/en/posts/phan-tich-trade-off-nhu-senior)).

### 4.3 Other frameworks and a few habits

- **Systems engineering**, **PDSA** (Plan–Do–Study–Act, a continuous-improvement loop), **TRIZ** (the theory of inventive problem solving; [part 2](/en/posts/phan-tich-trade-off-nhu-senior) borrows some of its ideas). No framework replaces practice.
- **Top-down communication** (the pyramid principle): conclusion first, reasons and data after. Listeners get the message straight away; the speaker is forced to understand the problem exactly and cut the noise.
- **First-principles thinking**: reason up from basic facts (how many IOPS an SSD can do, how long a network round trip takes) instead of copying "company X does it this way".
- Stay curious and observant: many good solutions come from noticing how other systems (elevators included) solve the same shape of problem.

:::til[The two "Einstein" quotes in the slides are almost certainly not Einstein's]
"If I had an hour to solve a problem, I'd spend 55 minutes thinking about the problem and 5 minutes on the solution" and "Insanity is doing the same thing over and over and expecting different results" are routinely attributed to Einstein, but there's no reliable source for either in his writings or letters. The ideas still hold. The side lesson for critical thinking: check the source before you quote it, even on a slide about critical thinking.
:::

## 5. A checklist for backend engineers

The course closes the problem-solving part with a short "keep an eye on" checklist. The five technical items are especially useful when reviewing a distributed design:

| Item | Question | Example bug |
| --- | --- | --- |
| **Order** | Is ordering guaranteed? Within what scope does it need to be? | `OrderCancelled` reaches the consumer before `OrderCreated` because they're on different partitions |
| **Duplication** | What if a message, request or job runs twice? | A retry creates two payments; Kafka's at-least-once delivery processes a message twice |
| **Relationship** | How does the data relate, who owns it, what happens to one side when the other is deleted? | A user is deleted while bookings still point at them; two services write the same table |
| **Direction** | Who calls whom, which way do dependencies point? Any cycles? | Service A calls B, which calls back into A for data, creating a timeout loop |
| **Consistency** | Sync or async? How long may data be out of date? | Reading from a replica right after writing to the primary, so users don't see their own change |

And three mental items:

- **Misconception**: misunderstanding a concept (e.g. believing `@Transactional` also covers sending a Kafka message).
- **Assumption**: assumptions nobody checks ("clients never retry", "server time is Vietnam time").
- **Expectation**: expectations nobody says out loud ("real time", "never lose data").

Tip: paste the five questions into your design doc template or PR description to catch design bugs at the cheapest stage.

## Exercises

### Exercise 1: A causal diagram for "the API is slow at 9 a.m."

*Task (paraphrased):* Support reports that users complain "the app is slow" between about 8:45 and 9:30 every morning. Draw a causal diagram like the elevator case and propose at least one fix each for capacity, demand and perception.

*Suggested solution:*

```mermaid
flowchart TD
  U[Users find the app slow] --> L[Long waits]
  U --> I[No idea what the app is doing]
  L --> C[Server processes slowly]
  L --> D[Many requests at once]
  C --> C1[Missing indexes, heavy queries]
  C --> C2[Few pods, small connection pool]
  D --> D1[Everyone logs in at the same time]
  D --> D2[Reporting batch runs at 9:00]
  I --> I1[Blank spinner, no progress]
```

- Capacity: add indexes after reading `EXPLAIN ANALYZE`, schedule autoscaling before 8:45, grow the connection pool if you measure threads waiting for it.
- Demand: move the reporting batch to 2 a.m. (often the biggest and cheapest win), cache the home dashboard for 60 seconds, rate-limit the export endpoint.
- Perception: skeleton UI, load the top of the page first, make exports return `202 Accepted` with a status.

Validate: compare p95/p99 by hour before and after, one change at a time.

### Exercise 2: Write a problem statement

*Task (paraphrased):* Your manager says "the revenue report is too slow, see if we can use Elasticsearch". Write a problem statement using the checklist in section 3.1 before discussing technology.

*Suggested solution:*

- Stakeholders: accountants (users, daily), the CFO (client, month end).
- Reality and expectation: the monthly report takes 45 seconds; the target is under 5 seconds during the last three days of the month; data up to one hour old is acceptable (to be confirmed).
- Scope: the revenue report only. Constraints: no new infrastructure this quarter; data lives in PostgreSQL 16.
- Assumption to check: the slowness is the query (not yet measured), not the Excel export step.
- The real question: "use Elasticsearch" is an option; the goal is "monthly report under 5 seconds". Cheap direction first: a daily summary table (a materialized view or a summary table refreshed hourly), which the "up to one hour old" expectation allows.

### Exercise 3: 5 Whys for an incident

*Task (paraphrased):* A reminder-email job sent the same customers three copies in one night. Run 5 Whys down to a root cause you can fix at the system level.

*Suggested solution:* Why three emails? All three pods ran the job. Why? `@Scheduled` runs on every instance, and last week the HPA scaled from 1 to 3 pods. Why did nobody notice? The test environment has one pod. Why doesn't the job protect itself against duplicates? The design assumed "there's only one instance". Root cause: the assumption about instance count was never written down or checked. Fix: a distributed lock for the job (ShedLock on a DB table) **and** a "sent" marker per `(reminder_id)` with a unique constraint so any repeated run is harmless; add "what if this runs on N instances?" to the review checklist (the Duplication item). See also [Cron jobs](/en/posts/cron-job).

## Interview questions

### Junior

:::interview[How do you define a "problem" before solving it?]{level=junior}
A problem is the gap between the reality a stakeholder perceives and the reality they expect. So before solving it I need to know whose problem it is, what the current reality measures, and what the expectation is. The definition also shows there are three ways to close the gap: change reality, change perception, or adjust the expectation.
:::

:::interview[What is 5 Whys and when do you use it?]{level=junior}
It's asking "why?" repeatedly (around five times, not a strict number) to get from a symptom to a root cause, or from a surface request to the real goal. I use it in postmortems, when analysing bugs, and when a request arrives as a solution ("add Redis") to find the goal behind it ("home page under one second"). Stop at a cause that can be fixed at the system level, not at "human error".
:::

### Mid

:::interview[The system is overloaded every morning at 9. How do you approach it?]{level=mid}
First measure: which endpoints, where the time goes (database, pool, CPU, external services), and whether any job runs at the same time. Then consider three families of fixes: reduce or spread demand (move batches, cache, rate-limit, queue), change perception (progress, `202 Accepted`), add capacity (indexes, scheduled autoscaling). I'd usually do the cheap ones first, one change at a time, comparing numbers before and after. It's the elevator problem: widening the clock-in window is far cheaper than installing another elevator.
:::

:::interview[What does a causal diagram add to 5 Whys?]{level=mid}
5 Whys follows a single line, so it easily misses things when one effect has several causes at once. A causal diagram is a tree: each node is the result of its children, joined with AND or OR, so you can see every branch and where it can be cut. For example, "users are frustrated" = long waits AND nothing to do while waiting; cutting either branch is enough to reduce frustration. The leaves become a list of candidate solutions whose costs you can compare.
:::

:::interview[Your manager asks you to "add Redis to the system". How do you respond?]{level=mid}
Treat it as an option, not the problem. Ask questions to find the real goal: what's slow, how it's measured, what the target is, how stale the data may be. Then measure to find the bottleneck (a missing index? N+1 queries? an external service?). If caching really is a good option, I still list the consequences (invalidation, operating Redis, what happens when it's down). I'd answer top-down: "I propose X to reach goal Y; Redis is one option, but first we need to measure Z."
:::

:::interview[When reviewing a design that uses a message queue, what do you check?]{level=mid}
I go through order, duplication, relationship, direction and consistency. Order: is it needed, and within what scope (per key or partition)? Duplication: delivery is at-least-once, so consumers must be idempotent. Relationship: who owns the data, and does the event carry enough of it? Direction: who depends on whom, and are there cycles? Consistency: which parts are async, how much lag is acceptable, and is publishing inside the transaction (outbox)? Plus retries, a dead-letter queue and lag monitoring.
:::

### Senior

:::interview[How do you present a technical proposal to a non-technical audience?]{level=senior}
Top-down, following the pyramid principle: the first sentence is the conclusion or recommendation, then two or three main reasons with numbers, and finally cost and risk. For example: "I propose moving the reporting batch to 2 a.m. Why: it uses 60% of the IOPS at 9 a.m., exactly when users complain. Cost: reports are up to 7 hours older, and accounting has agreed." To talk like that you have to understand the problem precisely and cut the noise, so it's a test for yourself too.
:::

:::interview[During an incident, how do you move fast without "jumping to solutions"?]{level=senior}
Separate two phases. Mitigation is the job for reflexes: roll back the latest deploy, switch off a feature flag, shift traffic, scale temporarily; these actions are cheap and reversible. Fixing the root cause is the job for slow thinking, once the system is stable: gather data, draw a causal diagram, run 5 Whys, then write a blameless postmortem. The trap is doing it the other way round: hunting for the root cause while users are still failing, or stopping at the temporary patch and never doing the slow part.
:::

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

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
