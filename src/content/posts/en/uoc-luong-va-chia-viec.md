---
title: "Estimating and breaking down work: ranges, PERT, spikes and negotiating scope"
description: "Why software estimates miss, splitting work into vertical slices and a walking skeleton, ranges instead of single numbers, PERT, reference-class estimation, story points vs days, spikes, buffers and negotiating scope, with a VNPay integration example."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [estimation, planning, pert, story-points, scope-negotiation]
---

"How long will it take?" is the question seniors get asked most, and answering with a single number is the fastest way to lose credibility. This post goes from breaking work down to communicating the number, with the example "add VNPay payment to the booking service". For system capacity estimates, see [back-of-the-envelope estimation](/en/posts/uoc-luong-back-of-the-envelope).

:::summary
- An estimate is a **forecast with uncertainty**: give a range with confidence, "6–9 days, 80% done by day 9".
- Split into **vertical slices**, starting with a **walking skeleton**; split any task over 3 days.
- PERT: E = (O + 4M + P) / 6, σ ≈ (P − O) / 6; adding σ as a square root only holds if independent.
- Don't estimate unknowns; **timebox a spike**.
- Ideal days are not calendar days: apply a focus factor, add waiting for reviews and third parties.
- Trap #1: haggling over the number instead of the scope; when the date is fixed, cut scope.

**Picture it:** "70% chance of rain tomorrow afternoon" is more useful than "rain at 15:00 tomorrow", and the forecast is updated every day.
:::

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

**Key idea:** the work isn't split small enough, "invisible" work is forgotten, and people are naturally optimistic.

| Cause | Fix |
| --- | --- |
| Planning fallacy: picturing it smooth | Also estimate P, compare with history |
| Forgetting review, tests, migration, deploy | A "definition of done" checklist |
| One task: "payment integration: 5 days" | Split until each task is ≤ 2–3 days |
| Anchoring on the manager's number | Estimate first |
| 5 ideal days = 5 calendar days | Apply a focus factor (typically 50–70%) |

:::pitfall[Estimating only the coding]
Forgetting tests, review, migration, configuration, deploy and monitoring; use the definition of done as a checklist.
:::

::::deep[Cone of uncertainty and the symptoms]
- The cone of uncertainty (Boehm, popularised by McConnell): at the idea stage, the error can range from 0.25× to 4×. The range only narrows when you actively reduce uncertainty: clarify requirements, spike, build a skeleton.
- Typical planning-fallacy symptom: "Two days of coding and it's done". Anchoring: the manager says "a week, right?" before you've done the maths.
- Confusing effort with duration; the 50–70% focus factor is an estimate.
::::

## 2. Breaking down work: vertical slices and the walking skeleton

**Key idea:** each slice is a behaviour that runs through every layer; splitting by layer means you only learn at the end whether the layers fit.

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

::::deep[Origin and cost of vertical slices]
- The walking skeleton is Alistair Cockburn's term; it runs through all the real components.
- Splitting by layer: one person on the DB, one on the API; value only appears when every layer is done.
- Vertical slices sometimes put two people in the same file.
::::

## 3. Ranges instead of a single number

**Key idea:** "8 days" hides the risk; "6–11 days, 80% done by day 10" helps the listener plan.

| Point | Meaning |
| --- | --- |
| **O** (optimistic) | Everything goes smoothly |
| **M** (most likely) | What you think will happen |
| **P** (pessimistic) | Reasonable risks happen, not disasters |

PERT: **E = (O + 4M + P) / 6**, **σ ≈ (P − O) / 6**. For many tasks: total E = ΣE, total σ = √(Σσ²) **if independent**; risks are often correlated, so this σ understates reality.

:::til[E larger than M is normal]
O = 1, M = 2, P = 6 gives E = (1 + 8 + 6) / 6 = 2.5 days; reporting M as "the expected number" means always under-reporting.
:::

::::deep[PERT and right-skewed durations]
- PERT comes from 1950s project management.
- Software durations are right-skewed (late means very late, early means a little early), so E is usually larger than M.
- Correlated risks, for example the same wrong document.
- "E + 1σ" is roughly the 84% level if the total is near normal: a starting point, not the truth.
::::

## 4. Reference class: look at history, not inside

**Key idea:** also ask how long *similar* work actually took; a big gap from your breakdown means it's missing tasks.

::::deep[A 30-minute reference class for your team]
Reference class forecasting: founded on Kahneman and Tversky's work, applied to large projects by Flyvbjerg.

1. Pick the reference class: "integrating a third-party API with callbacks", not "integrating VNPay".
2. Pull 3–5 past tasks from Jira/Git: the original estimate and the date it reached production.
3. Compute actual / estimate. If the team usually overruns by 1.5×, multiply new estimates by 1.5 until you've shown that has changed.
4. Record the ratio on the team wiki and update it after each project (section 8).
::::

## 5. Story points or days

**Key idea:** use points inside the team to plan by velocity; talk in day ranges with stakeholders.

Any tool works as long as it produces a **range** and is **calibrated against actuals**.

:::pitfall[Using velocity to compare two teams]
40 points a sprint isn't "faster" than another team's 20; once velocity becomes a target, points inflate.
:::

::::deep[Story points vs days, side by side]
| | Story points | Days (as a range) |
| --- | --- | --- |
| Measures | Relative size: effort, complexity, risk | Time for one focused person |
| Fits when | Stable team, regular sprints, forecasting by velocity | Stakeholders ask for dates, new team, one-off work |
| Pros | Less anchored on fast/slow people, quick to estimate by comparison | Everyone understands it, maps directly to the calendar |
| Cons | Turned into a KPI, velocity compared across teams (meaningless) | Easily heard as a commitment, focus factor forgotten |

Ron Jeffries, often associated with story points, has said he regrets it if he helped invent them, because points get used to measure productivity. Each team's points are their own ruler, and once they become a target they lose their forecasting value.
::::

## 6. Unknowns, spikes and buffers

**Key idea:** for unknowns, run a timeboxed **spike**; pool known risks into one shared buffer at the end.

| Tool | How |
| --- | --- |
| Spike | "1 day: run the sandbox, sign and verify one transaction, read the IPN spec"; when time is up, stop and re-estimate |
| Shared buffer | Per-task padding gets eaten by Parkinson's law; a shared buffer is visible |
| Risk register | Probability, impact (days), early warning sign, mitigation |

::::deep[Spikes and buffers in detail]
- A spike is a fixed-length investigation whose output is knowledge, not production code: notes, an ADR or a throwaway prototype.
- Parkinson's law: work expands to fill the time available. The shared buffer is critical-chain style and spent deliberately.
- Do high-impact risks you can tackle early first.
::::

## 7. Communicating the number and negotiating scope

**Key idea:** give a range, assumptions, risks and an update date; when it doesn't fit the deadline, offer a menu, don't quietly shrink the number.

> **Estimate:** 4–6 weeks for one dev, 80% done by week 5. **Assumptions:** VNPay issues the production account before week 4; domestic cards only. **Biggest risk:** the IPN arriving after the seat hold has expired. **Next update:** after the spike, this Friday.

| Option | Cost |
| --- | --- |
| Cut scope: ship the main flow, automate reconciliation later | A few weeks of manual reconciliation |
| Add people to independent slices | Onboarding; Brooks's law: usually later |
| Keep the scope, move the date | Affects the marketing plan |

:::tradeoff[Cut scope or cut quality]
Cutting scope is reversible; cutting quality (no tests, no idempotency) is repaid in incidents. Cut scope first and say which parts are not negotiable.
:::

::::deep[Brooks's law and cutting quality]
- Brooks's law: adding people to a late project usually makes it later, because of onboarding cost.
- When the date is fixed, offer a menu rather than a "no". Cutting quality is especially dangerous with payments.
::::

## 8. Tracking and re-estimating

**Key idea:** reporting a slip early is professional; reporting it on the last day is the problem.

- Count **slices running on staging**, not "% of code": "90% done" often has half its effort left.
- A burn-up chart also shows scope growth.
- Off by more than 50%: re-estimate and report straight away, with the menu from section 7.
- After the project, record actual/estimate in the reference class (section 4).

::::deep[Burn-up chart]
A burn-up chart has a total-scope line and a done line. An estimate is updated when new information arrives.
::::

## 9. Worked example: adding VNPay payment to the booking service

**Key idea:** split the flow from [integrating a VNPay-style payment gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay) into vertical slices, estimate three points, convert to calendar time: about 5 weeks for one dev.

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

- [ ] Never give a single number; give a range with a confidence level.
- [ ] Split a feature into a walking skeleton and vertical slices of 0.5–3 days.
- [ ] Compute PERT; know √(Σσ²) understates risk when tasks are correlated.
- [ ] Know when to use story points, when to use days, when you need a spike.
- [ ] Convert ideal days to calendar days with a focus factor.
- [ ] When the deadline doesn't fit, offer a menu of scope options instead of "I'll try".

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

