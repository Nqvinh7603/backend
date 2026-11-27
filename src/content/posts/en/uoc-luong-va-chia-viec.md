---
title: "Estimating and breaking down work when AI writes the first draft: ranges, PERT, spikes and scope negotiation"
description: "Why software estimates miss, and why AI writing code faster doesn't make the project faster by the same amount: vertical slices and the walking skeleton, ranges instead of a single number, PERT, reference classes, story points or days, spikes, buffers and scope negotiation, with a VNPay integration example."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [estimation, planning, pert, story-points, scope-negotiation]
---

:::summary
```mermaid
flowchart LR
  R[Requirement] --> S[Split into vertical slices]
  S --> U{Unknowns left?}
  U -->|yes| K[Timeboxed spike]
  K --> S
  U -->|no| E["O, M, P → range + confidence"]
  E --> N{Past the deadline?}
  N -->|yes| P[Offer a scope menu]
```

- An estimate is a **forecast with uncertainty**: give a range with confidence, "6–9 days, 80% done by day 9".
- Split into **vertical slices**, starting with a **walking skeleton**; split any task over 3 days.
- PERT: E = (O + 4M + P) / 6; don't estimate unknowns, **timebox a spike**.
- AI shortens the typing, not waiting for review, third parties or clarifying requirements; a feeling of "faster" must be measured.
- Trap #1: haggling over the number instead of the scope; when the date is fixed, cut scope.

**Read on if:** you once said "3 days" after an AI built the draft in a morning, and then it took four weeks.
:::

::::sheet
### Why estimates slip
An estimate is a **forecast with uncertainty**, not a promise. It rarely slips because devs can't count; it slips because work isn't split small enough and people are optimistic.

| Cause | Fix |
| --- | --- |
| Imagining the smooth path | Also estimate P, compare to history |
| Forgetting tests, review, deploy | A definition-of-done checklist |
| One "5-day" lump | Split until each ≤ 2–3 days |
| 5 effort days = 5 calendar days | Apply a 50–70% focus factor |

### Vertical slices and a walking skeleton
Split into **vertical slices**: each task works from API to DB. Start with a **walking skeleton**: the smallest end-to-end version that can be deployed.

```mermaid
flowchart TD
  F["Feature"] --> A["Walking skeleton"]
  A --> B["Main flow"]
  B --> C["Error branches"]
  C --> D["Operations: alerts, runbook"]
```

### Ranges and PERT
Give a **range with a confidence level**: "6–9 days, 80% done by day 9". Estimate each task with three points O, M, P.

```text
E = (O + 4M + P) / 6
σ ≈ (P − O) / 6
O=1, M=2, P=6 → E = 2.5 > M
Total σ = √(Σσ²), only if independent
```

### Unknowns and buffers
Don't estimate unknowns: **timebox a spike**, a fixed-length investigation whose output is knowledge. Pool known risks into one shared buffer.

- 1-day spike: run the sandbox, sign one transaction
- Timebox over: stop, report, re-estimate
- Per-task padding gets eaten by Parkinson's law
- Story points inside the team, days for stakeholders

### Negotiating scope
If it won't fit the deadline, offer a **menu** of scope or resourcing options; don't shrink the number or promise to "try harder".

| Option | Trade-off |
| --- | --- |
| Cut scope, do it later | Reversible |
| Add people | Brooks's law: often later still |
| Move the date | Affects other plans |
| Cut quality | Debt piles up, paid in incidents |

### Remember
- Tasks of 0.5–3 days; bigger ones hide subtasks.
- Count slices running on staging, not "% of code written".
- Off by over 50%: re-estimate and report right away.
- Record actual vs estimate in your reference class.
### Interview points
- PM wants a firm number? → Range, assumptions, risks, next update date.
- Too many unknowns? → Timeboxed spike first, then estimate.
- PERT's limit when summing? → Risks correlate; √(Σσ²) understates them.
### Common mistakes
- Haggling over the number instead of the scope.
- Estimating only the typing of code.
- Using velocity to compare two teams.
::::

## 1. The real problem

An agent builds the skeleton of a VNPay integration in one morning: payment URL, HMAC signing, an IPN controller. The dev tells the PM "3 days and it's done". Four weeks later it's still not in production: IPNs arriving after the seat hold expired, a reconciliation job, a production account waiting on VNPay's approval.

## 2. Why estimates miss

**Key idea:** estimates rarely miss because of bad maths; they miss because work isn't split small enough, "invisible" work is forgotten, and people are optimistic. AI makes the visible part (code) cheaper, which makes the rest even easier to forget.

```mermaid
flowchart LR
  Y["Clarify requirements"] --> C["Write code<br/>(AI shortens this)"]
  C --> T["Test, fix the edges"]
  T --> V["Review"]
  V --> W["Wait on third parties"]
  W --> D["Deploy, monitor"]
```

| Cause | Fix | With AI |
| --- | --- | --- |
| Planning fallacy: picturing it smooth | also estimate P, compare with history | a working draft makes it feel "nearly done" |
| Forgetting review, tests, migration, deploy | a definition of done checklist | AI doesn't shorten waiting for review or third parties |
| One task: "payment integration: 5 days" | split until each task is ≤ 2–3 days | AI helps list subtasks, a person reviews |
| Anchoring on the manager's number | estimate first | a one-morning AI demo is an anchor too |
| 5 ideal days = 5 calendar days | apply a focus factor (typically 50–70%) | unchanged |

Perceived speed isn't reliable: in METR's 2025 study, 16 experienced developers were 19% slower with AI while believing they were 20% faster. METR calls that result outdated, but the lesson stands: **measure with your team's numbers**.

It isn't unique to software: bridges and railways overrun for the same reasons.

## 3. Mental model

**Key idea:** an estimate exists so the listener can plan: pick tools that produce a **range** and are **calibrated against actuals**, then update as new information arrives.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Three-point, PERT | work is split small and understood | many unknowns remain: spike first |
| Timeboxed spike | unknown spec, sandbox, library | you've done similar work three times |
| Reference class | 3–5 similar past tasks exist | a new team with no data |
| Story points | inside a stable team, planning by velocity | talking to stakeholders; comparing two teams |
| Days (as a range) | stakeholders ask for dates, one-off work | quoting a bare single number |
| Lowering M because AI writes it | boilerplate slices measured to be faster | integration work, edge cases, waiting on others |
| One shared buffer at the end | known risks, pooled | padding each task (Parkinson's law eats it) |
| Adding people | independent slices, weeks still left | a project already late near its deadline (Brooks's law) |

## 4. In practice

**Key idea:** split into slices, estimate three points, convert to calendar time, then report in one message with a range, assumptions, risks and an update date.

```text
Each slice: O (smooth), M (most likely), P (reasonable risks happen)
E = (O + 4M + P) / 6        σ ≈ (P − O) / 6
O=1, M=2, P=6 → E = 2.5 > M  (reporting M always under-reports)
Total: E = ΣE, σ = √(Σσ²) only holds if the tasks are independent
Calendar days ≈ ideal days / focus factor (50–70%)

The message:
Estimate: 4–6 weeks for one dev, 80% done by week 5.
Assumptions: VNPay issues the production account before week 4; domestic cards only.
Biggest risk: the IPN arriving after the seat hold has expired.
Next update: after the spike, this Friday.
```

When it doesn't fit the deadline, offer a **menu**: cut scope, add people, move the date; don't quietly shrink the number, don't cut quality. Estimating system capacity is in [back-of-the-envelope](/en/posts/uoc-luong-back-of-the-envelope).

::::deep[Why estimates miss: the cone of uncertainty and the symptoms]
"When will it be done?" is the question seniors hear most, and answering with a single number is the fastest way to lose credibility.

:::pitfall[Estimating only the coding]
Forgetting tests, review, migration, configuration, deploy and monitoring; use the definition of done as a checklist.
:::

- The cone of uncertainty (Boehm, popularised by McConnell): at the idea stage, the error can range from 0.25× to 4×. The range only narrows when you actively reduce uncertainty: clarify requirements, spike, build a skeleton.
- Typical planning-fallacy symptom: "Two days of coding and it's done". Anchoring: the manager says "a week, right?" before you've done the maths.
- Confusing effort with duration; the 50–70% focus factor is an estimate.

**Picture it:** "70% chance of rain tomorrow afternoon" is more useful than "rain at 15:00 tomorrow", and the forecast is updated every day.
::::

::::deep[Breaking down work: vertical slices and the walking skeleton]
Each slice is a behaviour that runs through every layer; splitting by layer means you only learn at the end whether the layers fit.

| Concept | Meaning |
| --- | --- |
| Walking skeleton | The smallest version that runs end to end and can be deployed; pulls integration risk to the start |
| Vertical slice | "Create a payment URL" (API + signing + saving the attempt); not "write all the entities" |
| Size | 0.5–3 days; anything bigger is hiding subtasks |
| Three kinds of work | Known (estimate it), unknown (spike it), external dependency (track it separately) |

```mermaid
flowchart TB
  F[Feature] --> A["Slice 1: walking skeleton"]
  F --> B["Slice 2: main flow"]
  F --> C["Slice 3: error paths"]
  F --> D["Slice 4: operations"]
  A --> A1["Stub API + DB + deploy to staging"]
  B --> B1["One full behaviour end to end"]
  C --> C1["Timeouts, retries, bad data"]
  D --> D1["Alerts, reconciliation, runbook"]
```

:::tradeoff[Split by layer or by vertical slice]
Splitting by layer is easy to parallelise but integration bugs surface last. Vertical slices prove real progress, and you can stop after any slice and still ship.
:::

- The walking skeleton is Alistair Cockburn's term; it runs through all the real components.
- Splitting by layer: one person on the DB, one on the API; value only appears when every layer is done.
- Vertical slices sometimes put two people in the same file.
::::

::::deep[Ranges and PERT]
"8 days" hides the risk; "6–11 days, 80% done by day 10" helps the listener plan.

| Point | Meaning |
| --- | --- |
| **O** (optimistic) | Everything goes smoothly |
| **M** (most likely) | What you think will happen |
| **P** (pessimistic) | Reasonable risks happen, not disasters |

PERT: **E = (O + 4M + P) / 6**, **σ ≈ (P − O) / 6**. For many tasks: total E = ΣE, total σ = √(Σσ²) **if independent**; risks are often correlated, so this σ understates reality.

:::til[E larger than M is normal]
O = 1, M = 2, P = 6 gives E = (1 + 8 + 6) / 6 = 2.5 days; reporting M as "the expected number" means always under-reporting.
:::

- PERT comes from 1950s project management.
- Software durations are right-skewed (late means very late, early means a little early), so E is usually larger than M.
- Correlated risks, for example the same wrong document.
- "E + 1σ" is roughly the 84% level if the total is near normal: a starting point, not the truth.
::::

::::deep[Reference class: look at history, not inside]
Also ask how long *similar* work actually took; a big gap from your breakdown means it's missing tasks.

Reference class forecasting: founded on Kahneman and Tversky's work, applied to large projects by Flyvbjerg. A 30-minute version for your team:

1. Pick the reference class: "integrating a third-party API with callbacks", not "integrating VNPay".
2. Pull 3–5 past tasks from Jira/Git: the original estimate and the date it reached production.
3. Compute actual / estimate. If the team usually overruns by 1.5×, multiply new estimates by 1.5 until you've shown that has changed.
4. Record the ratio on the team wiki and update it after each project (see tracking).

When the team starts using AI agents, keep separate "before" and "after" reference classes, and only change the factor once a few tasks have been measured.
::::

::::deep[Story points or days]
Use points inside the team to plan by velocity; talk in day ranges with stakeholders. Any tool works as long as it produces a **range** and is **calibrated against actuals**.

:::pitfall[Using velocity to compare two teams]
40 points a sprint isn't "faster" than another team's 20; once velocity becomes a target, points inflate.
:::

| | Story points | Days (as a range) |
| --- | --- | --- |
| Measures | Relative size: effort, complexity, risk | Time for one focused person |
| Fits when | Stable team, regular sprints, forecasting by velocity | Stakeholders ask for dates, new team, one-off work |
| Pros | Less anchored on fast/slow people, quick to estimate by comparison | Everyone understands it, maps directly to the calendar |
| Cons | Turned into a KPI, velocity compared across teams (meaningless) | Easily heard as a commitment, focus factor forgotten |

Ron Jeffries, often associated with story points, wrote in 2019: "I may have invented story points, and if I did, I'm sorry now", because points get used to measure productivity. Each team's points are their own ruler, and once they become a target they lose their forecasting value.
::::

::::deep[Unknowns, spikes and buffers]
For unknowns, run a timeboxed **spike**; pool known risks into one shared buffer at the end.

| Tool | How |
| --- | --- |
| Spike | "1 day: run the sandbox, sign and verify one transaction, read the IPN spec"; when time is up, stop and re-estimate |
| Shared buffer | Per-task padding gets eaten by Parkinson's law; a shared buffer is visible |
| Risk register | Probability, impact (days), early warning sign, mitigation |

- A spike is a fixed-length investigation whose output is knowledge, not production code: notes, an ADR or a throwaway prototype. A prototype an AI builds during a spike is still throwaway, not "80% done".
- Parkinson's law: work expands to fill the time available. The shared buffer is critical-chain style and spent deliberately.
- Do high-impact risks you can tackle early first.
::::

::::deep[Communicating the number and negotiating scope]
| Option | Cost |
| --- | --- |
| Cut scope: ship the main flow, automate reconciliation later | A few weeks of manual reconciliation |
| Add people to independent slices | Onboarding; Brooks's law: usually later |
| Keep the scope, move the date | Affects the marketing plan |

:::tradeoff[Cut scope or cut quality]
Cutting scope is reversible; cutting quality (no tests, no idempotency) is repaid in incidents. Cut scope first and say which parts are not negotiable.
:::

- Brooks's law: adding people to a late project usually makes it later, because of onboarding cost.
- When the date is fixed, offer a menu rather than a "no". Cutting quality is especially dangerous with payments.
::::

::::deep[Tracking and re-estimating]
Reporting a slip early is professional; reporting it on the last day is the problem.

- Count **slices running on staging**, not "% of code": "90% done" often has half its effort left.
- A burn-up chart also shows scope growth. It has a total-scope line and a done line.
- Off by more than 50%: re-estimate and report straight away, with the menu.
- After the project, record actual/estimate in the reference class. An estimate is updated when new information arrives.
::::

::::deep[Worked example: adding VNPay payment to the booking service]
Split the flow from [integrating a VNPay-style payment gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay) into vertical slices, estimate three points, convert to calendar time: about 5 weeks for one dev.

Assumptions: seats are already held with an expiry, domestic cards only, one dev who knows Spring Boot; figures are ideal days.

| # | Task (slice) | O | M | P | E |
| --- | --- | --- | --- | --- | --- |
| 0 | Spike: sandbox, HMAC-SHA512 signing, read IPN spec (timebox) | 1 | 1 | 1 | 1.00 |
| 1 | `payment_attempt` table, state machine, migration | 1 | 1.5 | 3 | 1.67 |
| 2 | Create-payment-URL API (signing, amount ×100, `vnp_TxnRef`) | 0.5 | 1 | 2 | 1.08 |
| 3 | IPN handler: verify signature, idempotent, response codes | 1 | 2 | 4 | 2.17 |
| 4 | Return URL: display only, never trusted | 0.5 | 0.5 | 1 | 0.58 |
| 5 | IPN after the seat hold expired: refund/manual handling | 1 | 2 | 5 | 2.33 |
| 6 | Reconciliation job (query pending transactions) | 1 | 2 | 4 | 2.17 |
| 7 | Metrics, alerts, secrets, per-environment config | 0.5 | 1 | 2 | 1.08 |
| 8 | End-to-end tests on the sandbox, QA | 1 | 2 | 4 | 2.17 |
| 9 | Deploy behind a feature flag, canary | 0.5 | 1 | 2 | 1.08 |
| | **Total** | **8** | **14** | **28** | **15.33** |

- Total E = 15.3 ideal days, ~84% level ≈ 16.6; at 65% focus that's ≈ 23.6–25.5 working days. Report: **4–6 weeks, ~80% done within 5 weeks**.
- External dependencies, not added in: VNPay approving the production account; deciding the refund policy (task 5).
- Do the risky tasks (3, 5) early; if something must go, replace task 6 with daily manual reconciliation.
- An agent writes task 2 and the skeleton of 1 and 3 quickly; tasks 0, 5, 8 and the external dependencies barely change. That's why the "3 days" in section 1 was wrong.

```mermaid
flowchart LR
  S0[Spike 1 day] --> W["Skeleton: attempt + URL + minimal IPN"]
  W --> I[Idempotent IPN]
  W --> L[Late IPN and refunds]
  I --> R[Reconciliation]
  L --> R
  R --> Q[E2E on sandbox]
  Q --> D[Feature flag + canary]
  X[/"Dependency: production account"/] -.-> D
```

Main risk per task: 0: Missing docs; 1: Wrong state design; 2: Wrong parameter order when signing; 3: Duplicate and concurrent calls; 4: Low; 5: Business process unclear; 6: Gateway rate limits; 7: Low; 8: Flaky sandbox; 9: Low.

Total M = 14 but total E = 15.3; σ ≈ 1.2 if independent. Tasks 3, 5 and 6 share the risk "we misread the IPN spec", so the real range is wider. The 65% focus factor is an estimate: 15.3 / 0.65 ≈ 23.6 and 16.6 / 0.65 ≈ 25.5. Full order: spike → skeleton (tasks 1 + 2 + a minimal IPN on staging) → 3, 5 → 6, 7, 8 → 9.

E = (O + 4M + P) / 6, σ = (P − O) / 6.

| # | E | σ | σ² |
| --- | --- | --- | --- |
| 0 | (1 + 4 + 1)/6 = 1.00 | 0 | 0 |
| 1 | (1 + 6 + 3)/6 = 1.67 | 0.33 | 0.111 |
| 2 | (0.5 + 4 + 2)/6 = 1.08 | 0.25 | 0.063 |
| 3 | (1 + 8 + 4)/6 = 2.17 | 0.50 | 0.250 |
| 4 | (0.5 + 2 + 1)/6 = 0.58 | 0.08 | 0.007 |
| 5 | (1 + 8 + 5)/6 = 2.33 | 0.67 | 0.444 |
| 6 | (1 + 8 + 4)/6 = 2.17 | 0.50 | 0.250 |
| 7 | (0.5 + 4 + 2)/6 = 1.08 | 0.25 | 0.063 |
| 8 | (1 + 8 + 4)/6 = 2.17 | 0.50 | 0.250 |
| 9 | (0.5 + 4 + 2)/6 = 1.08 | 0.25 | 0.063 |

Σσ² ≈ 1.50 → total σ ≈ 1.22. Total E = 15.33. E + 1σ ≈ 16.6; E + 2σ ≈ 17.8 ideal days.

If tasks 3, 5 and 6 are fully correlated (they slip together), their σ add directly: 0.5 + 0.67 + 0.5 = 1.67, instead of √(0.25 + 0.444 + 0.25) ≈ 0.97. The total σ becomes ≈ √(1.50 − 0.944 + 1.67²) ≈ √3.34 ≈ 1.83. The 84% level rises to ≈ 17.2 ideal days, about 26.4 working days at a 65% focus factor. That's why "up to 6 weeks" is a reasonable upper bound.

The spike has O = M = P because it's a timebox: it can't slip in time, only in outcome (it may conclude "we need another spike").
::::

::::deep[Hands-on: estimate a CSV export and rewrite a bad answer]
**Exercise 1:** an admin picks a date range and receives a CSV file of up to 200,000 rows by email when it's ready. Split it into vertical slices, estimate three points, compute total E and write the estimate message.

200,000 rows shouldn't be exported synchronously inside a request, so this needs an [asynchronous job](/en/posts/rest-api-async-job-va-idempotency-key).

| # | Slice | O | M | P | E |
| --- | --- | --- | --- | --- | --- |
| 1 | Skeleton: create-job API + `export_job` table + job writing 10 rows to a file | 0.5 | 1 | 2 | 1.08 |
| 2 | Streaming query over the date range (not all in RAM), keyset pagination | 0.5 | 1 | 3 | 1.25 |
| 3 | Store the file (object storage) + expiring link | 0.5 | 1 | 2 | 1.08 |
| 4 | Email on completion, error handling and retries | 0.5 | 0.5 | 1.5 | 0.67 |
| 5 | Admin authorisation, audit log, date-range limit | 0.5 | 0.5 | 1 | 0.58 |
| 6 | Test with 200,000 rows, review, deploy | 0.5 | 1 | 2 | 1.08 |

Total O = 3, M = 5, P = 11.5, E ≈ 5.75 ideal days. σ ≈ √(0.063 + 0.174 + 0.063 + 0.028 + 0.007 + 0.063) ≈ 0.63. At 65% focus: ~8.8 working days, 84% bound ≈ 9.8.

Message: "About 2 weeks for one dev, 80% done within 10 working days. Assumptions: object storage and an email service already exist. Risk: slow queries on the large table; we'll know after slice 2 on Wednesday."

**Exercise 2:** the PM asks: "Can the VNPay integration make the release on the 15th (3 weeks away)?" The dev answers: "Probably, I'll try." Rewrite the answer using the VNPay table.

"Not with the full scope: my estimate is 4–6 weeks, and most of the risk is in late IPNs and reconciliation. There are three options for the 15th:

1. Ship the main flow (create URL, idempotent IPN, return URL) behind a feature flag for some users; reconcile manually every day, with the automated reconciliation job and refund flow done 2–3 weeks later. That fits in 3 weeks if VNPay issues the production account before the 10th.
2. Keep the full scope and release on the 15th of next month.
3. Add a dev for the reconciliation job; saves a few days but costs 2–3 days of onboarding.

I recommend option 1. Not negotiable: IPN signature verification and idempotency. I'll update the numbers on Friday after the spike."

What changed: a range instead of "probably", options instead of "I'll try", external dependencies named, the core not cut, an update date.
::::

::::deep[References]
Checked November 2026:

- [METR (10 July 2025): Measuring the Impact of Early-2025 AI on Experienced Open-Source Developer Productivity](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/): 16 developers, 246 tasks, 19% slower with AI allowed, self-reported 20% faster; METR notes the result is now out of date.
- [METR (24 February 2026): uplift update](https://metr.org/blog/2026-02-24-uplift-update/): the new data gives an unreliable signal because of selection effects; METR is changing the study design.
- [Ron Jeffries, Story Points Revisited (23 May 2019)](https://ronjeffries.com/articles/019-01ff/story-points/Index.html): "I may have invented story points, and if I did, I'm sorry now."
::::

## 5. Working with AI

**Key idea:** AI is good at listing and calculating, bad at knowing how long your team actually takes; it proposes, you calibrate with history.

**Hand to the AI:** splitting a feature into vertical slices against the definition of done, listing "invisible" work (migrations, alerts, runbooks, reconciliation), computing PERT and σ, spotting assumptions hidden in the requirement, drafting questions for the spike.

**Check in an estimate table the AI gives you:**

- [ ] Every slice covers tests, review, migration, config, deploy and monitoring.
- [ ] No slice is over 3 days; unknowns are timeboxed spikes, not numbers.
- [ ] E uses the formula (E ≥ M when right-skewed); total M isn't reported as the expected figure.
- [ ] Tasks sharing a risk are flagged; their σ isn't added as a square root.
- [ ] Ideal days are converted to calendar days with a focus factor; external dependencies are separate.
- [ ] Any "faster thanks to AI" factor comes from the team's own measurements and applies only to boilerplate slices.

**Sample prompt:**

```text
Feature: an admin exports up to 200,000 bookings to CSV by date range and gets a link by email.
Split it into vertical slices of 0.5–3 days, starting with a walking skeleton.
For each slice: O, M, P (ideal days), PERT E, σ, the main risk.
List separately: unknowns that need a spike, external dependencies, slices that share a risk.
Don't assume AI makes us faster; I'll calibrate with the team's own numbers.
```

## 6. Exercises for the AI era

**Key idea:** practise reading an estimate table, choosing how to calibrate and reading progress, not adding numbers.

### Exercise 1: Review an AI-written estimate

The AI returns the six-slice CSV export table (totals O = 3, M = 5, P = 11.5) and concludes: "Total E = ΣM = 5 days; σ = √(Σσ²) ≈ 0.63; tell the PM: done in 5 working days, 95% certain." Find the mistakes and rewrite the conclusion.

::::deep[Solution to Exercise 1]
1. **E isn't ΣM:** E = ΣE ≈ 5.75 ideal days; using M always under-reports when durations are right-skewed.
2. **Ideal days aren't working days:** at 65% focus, 5.75 becomes ~8.8 working days.
3. **"95%" has no basis:** E + 1σ is only about 84% if the total is near normal, and √(Σσ²) already assumes the slices are independent; slice 2 (the query) and slice 6 (testing 200,000 rows) share the risk "slow query".
4. **No assumptions and no update date.**

The right conclusion: "About 2 weeks for one dev, 80% done within 10 working days. Assumptions: object storage and an email service already exist. Risk: slow queries on the large table; we'll know after slice 2 on Wednesday."
::::

### Exercise 2: Choose how to calibrate once the team uses agents

After an agent builds a prototype in one day, there are two proposals: (A) cut every estimate by 50% because "AI makes us twice as fast"; (B) keep the old reference-class factor, lower M only for boilerplate slices, record actual/estimate separately for "with agent" work, and revisit after 2 sprints. Choose, explain, and say what would change the choice.

::::deep[Solution to Exercise 2]
Choose (B). AI shortens the typing; waiting for review and third parties, clarifying requirements and fixing edge cases barely change, so a blanket cut is wrong for integration slices. Perceived speed isn't reliable: developers in METR's 2025 study believed they were 20% faster while measuring 19% slower. A one-day prototype is an anchor, not data.

What would change it: after 2 sprints, if the actual/estimate ratio for "with agent" work settles clearly lower, integration slices included, update the factor for that whole reference class.
::::

### Exercise 3: Read a week-3 burn-up chart

Original estimate: 40 slices, 5 weeks. End of week 3: 30 slices done on staging, but total scope is now 52 slices. The dev reports "on track, 75% done". The PM asks if it'll make it. Diagnose, what to do today, and the root fix.

::::deep[Solution to Exercise 3]
**Diagnosis:** 30/40 sounds like 75%, but scope has grown (scope creep) to 52, so it's really 30/52 ≈ 58%. At 10 slices a week, the remaining 22 need about 2.2 weeks, finishing at the end of week 5–6, not week 5.

**Today:** tell the PM with these numbers and a menu: drop the 12 new slices (or whatever isn't needed for the release), move the date by about a week, or accept the risk. Scope has grown 30%; reporting it in week 3 is still far cheaper than reporting it on the last day.

**Root fix:** every added slice goes through whoever decides scope and shows up on the burn-up chart; report progress as slices on staging against the **current** total scope, not the original estimate.
::::

## Remember

- [ ] Never report a single number; give a range with a confidence level.
- [ ] Split a feature into a walking skeleton and vertical slices of 0.5–3 days.
- [ ] Compute PERT, and know that √(Σσ²) underestimates risk when tasks are correlated.
- [ ] Know when to use story points, when days, and when a spike.
- [ ] Convert ideal days to calendar days with a focus factor.
- [ ] When the deadline doesn't fit, offer a scope menu instead of "I'll try".
- [ ] For an AI-made estimate table: check invisible work, E and σ, the focus factor; any "thanks to AI" factor must come from measurements.

## Useful phrases for interviews

- "An estimate is a forecast, not a commitment, so I always give a range."
- "I'd say six to nine days, with about 80% confidence of finishing by day nine."
- "Let's timebox a one-day spike before we commit to a number for the IPN work."
- "We started with a walking skeleton deployed to staging in the first week."
- "Each vertical slice is something we can demo end to end."
- "We keep one shared buffer at the end instead of padding every task."
- "If the date is fixed, let's talk about what we can descope."
- "Velocity is for our own planning, not for comparing teams."
- "With a focus factor of about 65%, fifteen ideal days is roughly five weeks."
- "I'd rather flag the slip now than surprise you on the release day."
