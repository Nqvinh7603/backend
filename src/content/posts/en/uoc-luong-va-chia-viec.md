---
title: "Estimating and breaking down work: ranges, PERT, spikes and negotiating scope"
description: "Why software estimates miss, breaking a feature into vertical slices and a walking skeleton, estimating with ranges instead of single numbers, three-point/PERT, reference-class estimation, story points vs days, spikes for unknowns, buffers, communicating estimates and negotiating scope, with a worked breakdown of a VNPay integration."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [estimation, planning, pert, story-points, scope-negotiation]
---

"How long will it take?" is the question seniors get asked most, and answering with a single number is the fastest way to lose credibility. This post is a process for estimating *work*, from breaking it down to communicating the number and negotiating scope, with a worked example: "add VNPay payment to the booking service" (for system capacity estimates, see [back-of-the-envelope estimation](/en/posts/uoc-luong-back-of-the-envelope)).

:::summary
- An estimate is a **forecast with uncertainty**, not a promise. Always give a range with a confidence level: "6–9 days, 80% done by day 9".
- Break work into **vertical slices** (each runs from API to DB), starting with a **walking skeleton**; split any task over 3 days.
- Three-point/PERT: E = (O + 4M + P) / 6, spread ≈ (P − O) / 6. For many tasks, add the Es and add spreads as a square root, but only if the risks are independent.
- Don't estimate unknowns; **timebox a spike** that turns them into knowns.
- Ideal days are not calendar days: apply a focus factor and add time waiting for reviews and third parties.
- Trap #1: haggling over the number instead of the scope. When the date is fixed, cut scope, don't "try harder".

**Picture it:** an estimate is a weather forecast: "70% chance of rain tomorrow afternoon" is more useful than "rain at 15:00 tomorrow", and the forecast is updated every day.
:::

**At a glance:**

```mermaid
flowchart LR
  R[Requirement] --> S[Split into vertical slices]
  S --> U{Unknowns left?}
  U -->|yes| K[Timeboxed spike]
  K --> S
  U -->|no| T["Three-point: O, M, P"]
  T --> E["Range + confidence"]
  E --> C[Communicate number and risks]
  C --> N{Past the deadline?}
  N -->|yes| P[Cut scope]
  N -->|no| W[Build and track]
  W -->|drift| E
```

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

## 1. Why estimates miss

**Key idea:** estimates rarely miss because developers can't do arithmetic. They miss because the work isn't split small enough, "invisible" work is forgotten, and people are naturally optimistic.

| Cause | Symptom | Fix |
| --- | --- | --- |
| Planning fallacy (picturing the smooth scenario) | "Two days of coding and it's done" | Also estimate P (pessimistic), compare with history |
| Invisible work | Forgetting review, tests, migration, deploy, docs | A "definition of done" checklist |
| Not split | One task: "payment integration: 5 days" | Split until each task is ≤ 2–3 days |
| Anchoring | The manager says "a week, right?" before you've done the maths | Estimate before hearing anyone else's number |
| Confusing effort with duration | 5 ideal days = 5 calendar days | Apply a focus factor (typically 50–70%, an estimate) |

The cone of uncertainty (Boehm, popularised by McConnell): at the idea stage, the error can range from 0.25× to 4×. The range only narrows when you actively reduce uncertainty (clarify requirements, spike, build a skeleton).

:::pitfall[Estimating only the coding]
Developers often estimate typing time and call it the total, forgetting tests, review, migration, configuration, deploy and monitoring. Use the definition of done as a checklist.
:::

## 2. Breaking down work: vertical slices and the walking skeleton

**Key idea:** split vertically, each slice a behaviour that runs through every layer. Splitting by layer (all the DB, then the service, then the API) means you only learn at the end whether the layers fit.

- **Walking skeleton** (Alistair Cockburn): the smallest version that runs end to end through all the real components and can be deployed. It pulls integration risk to the start of the project.
- **Vertical slice:** "create a payment URL" (API + signing + saving the attempt) is a slice; "write all the entities" is not.
- **Size:** each task 0.5–3 days; anything bigger is hiding subtasks.
- **Three kinds of work:** known (estimate it), unknown (spike it), external dependency (track it separately).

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
Splitting by layer makes it easy to hand out parallel work (one person on the DB, one on the API), but value only appears when every layer is done and integration bugs surface last. Vertical slices sometimes put two people in the same file, but each slice proves real progress and you can stop after any slice and still ship.
:::

## 3. Ranges instead of a single number

**Key idea:** "8 days" sounds certain but hides the risk; "6–11 days, 80% done by day 10" tells the listener how to plan.

A **three-point estimate** for each task:

- **O** (optimistic): everything goes smoothly.
- **M** (most likely): what you think will happen.
- **P** (pessimistic): reasonable risks happen, not disasters.

PERT (from 1950s project management) combines them as **E = (O + 4M + P) / 6**, with spread **σ ≈ (P − O) / 6**. Software durations are right-skewed (late means very late, early means a little early), so E is usually larger than M.

For many tasks: the total E is the sum of the Es; the total σ is √(Σσ²) **if the tasks are independent**. In practice risks are correlated (the same wrong document), so this understates the risk. "E + 1σ" is roughly the 84% level if the total is near normal: a starting point, not the truth.

:::til[E larger than M is normal]
O = 1, M = 2, P = 6 gives E = (1 + 8 + 6) / 6 = 2.5 days: the pessimistic tail pulls the mean up. Reporting M as "the expected number" means always under-reporting.
:::

## 4. Reference class: look at history, not inside

**Key idea:** besides inside-out (split the work, add it up), ask outside-in: how long did *similar* work actually take? That's reference class forecasting (founded on Kahneman and Tversky's work, applied to large projects by Flyvbjerg).

When the two views disagree a lot, your breakdown is missing tasks.

::::deep[A 30-minute reference class for your team]
1. Pick the reference class: "integrating a third-party API with callbacks", not "integrating VNPay".
2. Pull 3–5 past tasks from Jira/Git: the original estimate and the date it reached production.
3. Compute actual / estimate. If the team usually overruns by 1.5×, multiply new estimates by 1.5 until you've shown that has changed.
4. Record the ratio on the team wiki and update it after each project (section 8).
::::

## 5. Story points or days

**Key idea:** story points measure relative size so the team can plan by velocity; days are the language of people outside the team. Use points inside, talk in day ranges with stakeholders.

- **Points** suit a stable team with regular sprints: quick to estimate by comparison, less anchored on who is fast or slow.
- **Day ranges** suit one-off work and new teams.

::::deep[Story points vs days, side by side]
| | Story points | Days (as a range) |
| --- | --- | --- |
| Measures | Relative size: effort, complexity, risk | Time for one focused person |
| Fits when | Stable team, regular sprints, forecasting by velocity | Stakeholders ask for dates, new team, one-off work |
| Pros | Less anchored on fast/slow people, quick to estimate by comparison | Everyone understands it, maps directly to the calendar |
| Cons | Turned into a KPI, velocity compared across teams (meaningless) | Easily heard as a commitment, focus factor forgotten |
::::

Ron Jeffries, often associated with story points, has said he regrets it if he helped invent them, because points get used to measure productivity. Any tool works as long as it produces a **range** and is **calibrated against actuals**.

:::pitfall[Using velocity to compare two teams]
Each team's points are their own ruler: 40 points a sprint isn't "faster" than another team's 20. Once velocity becomes a target, points inflate and lose their forecasting value.
:::

## 6. Unknowns, spikes and buffers

**Key idea:** for unknowns, run a timeboxed **spike** (a fixed-length investigation whose output is knowledge, not production code). Pool known risks into one shared buffer at the end instead of padding every task.

- **Spike:** "1 day: run the sandbox, sign and verify one transaction, read the IPN spec". When the timebox ends, stop, report and re-estimate. Output: notes, an [ADR](/en/posts/adr-va-quality-requirement) or a throwaway prototype.
- **Per-task padding** gets eaten by Parkinson's law (work expands to fill the time available). A **shared buffer** (critical-chain style) is visible and spent deliberately.
- **Risk register:** probability, impact (days), early warning sign, mitigation. Do high-impact risks you can tackle early first.

## 7. Communicating the number and negotiating scope

**Key idea:** a good estimate has a range, assumptions, risks and an update date. When it doesn't fit the deadline, offer choices about scope or people; don't quietly shrink the number.

An estimate template:

> **Estimate:** 4–6 weeks for one dev, 80% done by week 5. **Assumptions:** VNPay issues the production account before week 4; domestic cards only. **Biggest risk:** the IPN arriving after the seat hold has expired. **Next update:** after the spike, this Friday.

When the date is fixed, offer a **menu** rather than a "no":

| Option | Cost |
| --- | --- |
| Cut scope: ship the main flow, automate reconciliation later (manual reconciliation meanwhile) | A few weeks of operational effort |
| Add people to independent slices | Onboarding cost; Brooks's law: adding people to a late project usually makes it later |
| Keep the scope, move the date | Affects the marketing plan |

:::tradeoff[Cut scope or cut quality]
Cutting scope is reversible: the cut part ships later. Cutting quality (no tests, no idempotency) builds debt that you repay in incidents, especially with payments. Seniors cut scope first and say explicitly which quality parts are not negotiable.
:::

## 8. Tracking and re-estimating

**Key idea:** an estimate is updated when new information arrives. Reporting a slip early is professional; reporting it on the last day is the problem.

- Count **slices running on staging**, not "% of code written": a task that is "90% done" often has half its effort left.
- A burn-up chart (a total-scope line and a done line) also shows scope growth.
- When a slice is off by more than 50%, re-estimate what's left and report it straight away, with the menu from section 7.
- After the project, record actual/estimate in the team's reference class (section 4).

## 9. Worked example: adding VNPay payment to the booking service

**Key idea:** split the flow from [integrating a VNPay-style payment gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay) into vertical slices, estimate three points, separate external dependencies and convert to calendar time: about 5 weeks for one dev.

Assumptions: the booking service already holds seats with an expiry; redirect payment with domestic cards only; one dev who knows Spring Boot. Figures are ideal days, illustrative estimates.

| # | Task (slice) | O | M | P | E | Main risk |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | Spike: sandbox, HMAC-SHA512 signing, read IPN spec (timebox) | 1 | 1 | 1 | 1.00 | Missing docs |
| 1 | `payment_attempt` table, state machine, migration | 1 | 1.5 | 3 | 1.67 | Wrong state design |
| 2 | Create-payment-URL API (signing, amount ×100, `vnp_TxnRef`) | 0.5 | 1 | 2 | 1.08 | Wrong parameter order when signing |
| 3 | IPN handler: verify signature, idempotent, response codes | 1 | 2 | 4 | 2.17 | Duplicate and concurrent calls |
| 4 | Return URL: display only, never trusted | 0.5 | 0.5 | 1 | 0.58 | Low |
| 5 | IPN after the seat hold expired: refund/manual handling | 1 | 2 | 5 | 2.33 | Business process unclear |
| 6 | Reconciliation job (query pending transactions) | 1 | 2 | 4 | 2.17 | Gateway rate limits |
| 7 | Metrics, alerts, secrets, per-environment config | 0.5 | 1 | 2 | 1.08 | Low |
| 8 | End-to-end tests on the sandbox, QA | 1 | 2 | 4 | 2.17 | Flaky sandbox |
| 9 | Deploy behind a feature flag, canary | 0.5 | 1 | 2 | 1.08 | Low |
| | **Total** | **8** | **14** | **28** | **15.33** | |

- Total M = 14 but total E = 15.3 ideal days; σ ≈ 1.2 if independent, so the ~84% level ≈ 16.6. Tasks 3, 5 and 6 share the risk "we misread the IPN spec", so the real range is wider.
- Focus factor 65% (an estimate): 15.3 / 0.65 ≈ 23.6 and 16.6 / 0.65 ≈ 25.5 working days. Report: **4–6 weeks, ~80% done within 5 weeks**.
- External dependencies, not added to ideal days: VNPay approving the production account; the business deciding the refund policy (task 5).
- Order: spike → skeleton (tasks 1 + 2 + a minimal IPN on staging) → 3, 5 (high risk early) → 6, 7, 8 → 9. If something must go: replace task 6 with daily manual reconciliation for now.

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

::::deep[PERT for the VNPay table, row by row]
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

## Exercises

### Exercise 1: Estimate "export bookings to CSV"

Requirement: an admin picks a date range and receives a CSV file of up to 200,000 rows by email when it's ready. Split it into vertical slices, estimate three points, compute total E and write the estimate message.

::::deep[Solution to exercise 1]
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
::::

### Exercise 2: Rewrite a bad estimate answer

The PM asks: "Can the VNPay integration make the release on the 15th (3 weeks away)?" The dev answers: "Probably, I'll try." Rewrite the answer using the table in section 9.

::::deep[Solution to exercise 2]
"Not with the full scope: my estimate is 4–6 weeks, and most of the risk is in late IPNs and reconciliation. There are three options for the 15th:

1. Ship the main flow (create URL, idempotent IPN, return URL) behind a feature flag for some users; reconcile manually every day, with the automated reconciliation job and refund flow done 2–3 weeks later. That fits in 3 weeks if VNPay issues the production account before the 10th.
2. Keep the full scope and release on the 15th of next month.
3. Add a dev for the reconciliation job; saves a few days but costs 2–3 days of onboarding.

I recommend option 1. Not negotiable: IPN signature verification and idempotency. I'll update the numbers on Friday after the spike."

What changed: a range instead of "probably", options instead of "I'll try", external dependencies named, the core not cut, an update date.
::::

## Remember

- Explain why a single number is the wrong answer, and how to give a range with a confidence level.
- Split a feature into a walking skeleton and vertical slices of 0.5–3 days.
- Compute PERT and know why √(Σσ²) understates risk when tasks are correlated.
- Know when to use story points, when to use days, and when you need a spike.
- When the deadline doesn't fit, offer a menu of scope options instead of "I'll try".

## Interview questions

### Mid

:::interview[How do you estimate a new feature?]{level=mid}
**I split it into small vertical slices, give each a three-point estimate, turn unknowns into spikes, then report a range with assumptions and risks.**

Each task is 0.5–3 days, checked against the definition of done so tests, review and deploy aren't missed. I compare with similar past work, convert ideal days to calendar time with a focus factor and list external dependencies separately.
:::

:::interview[How do story points differ from days, and which do you use?]{level=mid}
**Story points measure relative size so the team can forecast by velocity; days measure time and are the stakeholders' language. I use points within a stable team and give day ranges outside it.**

Points help when sprints are regular and nobody compares velocity across teams. For one-off work or a new team, day ranges are more practical. Either way they must be calibrated against actuals.
:::

:::interview[How do you estimate a task with too many unknowns?]{level=mid}
**I don't estimate it; I estimate a timeboxed spike that turns the unknowns into knowns, then re-estimate.**

The spike has a clear question ("can we sign and verify one sandbox transaction?") and its output is knowledge: notes, an ADR, a throwaway prototype. When the timebox ends, I stop and report.
:::

### Senior

:::interview[The PM wants a firm number for the deadline. How do you answer?]{level=senior}
**I give a range with a confidence level ("80% done by date X"), the assumptions and the biggest risk, and a date for the next update. If the date must be fixed, I propose which part of the scope we can commit to by then.**

The only firm number is one with flexible scope. I separate "definitely ships" from "if time allows" and track by slices running on staging so I can report a slip early.
:::

:::interview[What are the limits of three-point (PERT) estimates when adding many tasks?]{level=senior}
**Adding spreads as √(Σσ²) assumes independent tasks, so it understates risk when several tasks depend on the same cause.**

For example, three IPN-related tasks all slip if we misread the spec. I handle that by putting the shared risk in the risk register, spiking it first and keeping one shared buffer at the end instead of trusting the computed σ.
:::

:::interview[Tell me about a time your estimate was badly off. What did you do?]{level=senior}
**A STAR-style sample answer (replace it with your own story): report early, re-estimate what's left, offer scope options, and fix the process so it doesn't repeat.**

- **Situation:** the team estimated a payment gateway integration at 2 weeks; at the end of week 1 we were 30% done.
- **Task:** as the technical lead, I had to decide what to tell the PM.
- **Action:** I re-split the remaining work into vertical slices and found two forgotten pieces (late IPN handling, reconciliation). I immediately reported a new range of 3–4 weeks and proposed shipping the main flow behind a feature flag with manual reconciliation for now.
- **Result:** we released on the date with reduced scope; the rest landed 2 weeks later. The team added a "late callbacks, reconciliation" checklist to every integration task and started recording actual/estimate.
:::

:::interview[How does a team get better at estimating over time?]{level=senior}
**Measure and calibrate: record the estimate and the actual for each task, compute overrun ratios per kind of work, and use them as the reference class next time.**

On top of that: the definition of done as a checklist, splitting to 3 days, estimating independently before discussing (to avoid anchoring, as in planning poker), and a retro for any task off by more than 50%.
:::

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

---

*Self-compiled notes from official documentation and hands-on practice.*
