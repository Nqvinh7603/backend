---
title: "Estimating and breaking down work when AI writes the first draft: ranges, PERT, spikes and scope negotiation"
description: "Why software estimates miss, and why AI writing code faster doesn't make the project faster by the same amount: vertical slices and the walking skeleton, ranges instead of a single number, PERT, reference classes, story points or days, spikes, buffers and scope negotiation, with a VNPay integration example."
date: 2026-11-18
area: work
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [estimation, planning, pert, story-points, scope-negotiation]
---

:::summary
```mermaid
flowchart LR
  R["Requirement"] --> S["Split into vertical slices"]
  S --> U{"Unknowns left?"}
  U -->|"yes"| K["Timeboxed spike"]
  K --> S
  U -->|"no"| P["PERT: O, M, P"]
  P --> B["Report a range + confidence"]
```

- An estimate is a **forecast with uncertainty**: report a range with a confidence level, "6–9 days, 80% done by day 9".
- Split into **vertical slices**, starting with a **walking skeleton**; anything over 3 days gets split again.
- **PERT**: E = (O + 4M + P) / 6; for unknowns, don't estimate, timebox a **spike**.
- AI shortens typing code, not waiting on review, third parties or clarifying requirements; "faster" must be measured.
- Common trap: haggling over the number instead of the **scope**; with a fixed deadline, cut scope.

**Read on if:** you once said "3 days" after an AI drafted the code in a morning, and then it took four weeks.
:::

::::sheet
### Causes of missed software estimates
Estimates usually miss because work isn't split small enough and people are too optimistic.

| Cause | Fix |
| --- | --- |
| Planning only for the smooth case | Also estimate P, compare with past work |
| Forgetting tests, review, deploy | A definition-of-done checklist |
| Leaving a 5-day task whole | Split until each task is ≤ 2–3 days |
| Treating 5 person-days as 5 calendar days | Divide by a 50–70% focus factor |

### Splitting work into vertical slices and a walking skeleton
Each **vertical slice** is a task that works from API to DB. The first one is a **walking skeleton**, the smallest end-to-end version you can deploy.

```mermaid
flowchart TD
  F["Feature"] --> A["Walking skeleton"]
  A --> B["Main flow"]
  B --> C["Error branches"]
  C --> D["Operations: alerts, runbook"]
```

### Calculating PERT and reporting a confidence range
**PERT** uses three numbers: O (smooth), M (most likely) and P (a risk happens). Report the result as a range, such as "6–9 days, 80% done by day 9".

```text
E = (O + 4M + P) / 6
σ ≈ (P − O) / 6
O=1, M=2, P=6 → E = 2.5 > M
Total σ = √(Σσ²), only if independent
```

### Spikes for unknowns and a buffer for risks
Before estimating an unknown, run a **spike**, a fixed-length investigation. Known risks go into one shared buffer.

- A 1-day spike could sign one sandbox transaction
- When time is up, stop, report and re-estimate
- Padded tasks tend to use up their padding
- Use story points inside the team and days with stakeholders

### Negotiating scope when you can't meet the deadline
Give the PM a few options to choose from instead of lowering the number.

| Option | Consequence |
| --- | --- |
| Cut scope | The cut part can still be done later |
| Add people | A late project often gets later (Brooks's law) |
| Move the date | Affects other plans |
| Cut quality | More technical debt and more incidents |

### Remember
- A task should take 0.5–3 days; split anything bigger.
- Measure progress by slices running on staging.
- If you're off by over 50%, re-estimate and report immediately.
- Record actual times to compare with similar work later.
### Interview points
- PM wants a firm number? → Give a range with assumptions, risks and the next update date.
- Too many unknowns? → Run a timeboxed spike first, then estimate.
- PERT's limit when summing? → If tasks share risks, √(Σσ²) is too low.
### Common mistakes
- Negotiating the number instead of the scope.
- Estimating only the time to write code.
- Using velocity to compare two teams.
::::

## 1. A VNPay integration estimated at 3 days that took four weeks

**A scaffold that runs after one morning says nothing about when the feature can reach production.**

An agent scaffolds the VNPay integration: URL creation, HMAC signing, an IPN controller. The developer tells the PM "3 days, done". Four weeks later it still isn't in production, because of IPNs arriving after holds expired, a reconciliation job, and a production account waiting for VNPay's approval.

## 2. Causes of missed software estimates

**Estimates miss because work isn't split small enough, work other than coding is forgotten, and the people estimating are too optimistic.**

| Cause | Cure | With AI |
| --- | --- | --- |
| Planning fallacy: assuming it goes smoothly | add P, compare with history | a running draft makes it feel "nearly done" |
| Forgetting review, tests, migrations, deploys | a definition-of-done checklist | AI doesn't shorten waiting on review or third parties |
| Oversized tasks ("payments integration: 5 days") | split until each task ≤ 2–3 days | AI lists subtasks, a human reviews |
| Treating 5 person-days as 5 calendar days | divide by a focus factor (usually 50–70%) | unchanged |

Measure with your team's numbers. In METR's 2025 study, 16 experienced developers were 19% slower with AI while believing they were 20% faster. METR considers that result dated.

### 2.1 When to use PERT, spikes, story points and buffers

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Three-point PERT | small, understood tasks | many unknowns: spike first |
| Timeboxed spike | unknown spec, sandbox, library | you've done this three times |
| Story points | inside a team, planning by velocity | talking to stakeholders; comparing teams |
| One shared buffer at the end | known risks | padding each task, because it expands to fill the padding (Parkinson's law) |

## 3. Calculating PERT and reporting a range to the PM

**Give the PM a range with assumptions and risks, calculated from each slice's E and converted to calendar days.**

```text
Per slice: O (smooth), M (most likely), P (a plausible risk happens)
E = (O + 4M + P) / 6        σ ≈ (P − O) / 6
O=1, M=2, P=6 → E = 2.5 > M  (reporting M always underestimates)
Total: E = ΣE; σ = √(Σσ²) only holds for independent tasks

Calendar days = person-days / focus factor
Total E 22 person-days, focus 65% → ~34 working days ≈ 7 weeks

The report: "About 6–8 weeks for 1 developer, 80% done by week 7.
Assumption: the VNPay production account is approved within 2 weeks.
Risk: late IPNs, clearer after Wednesday's spike. Next update Friday."
```

If the work doesn't fit the deadline, let the PM choose: cut scope, add people or move the date. Never quietly lower the number or cut quality.

::::deep[Vertical slices and walking skeletons]
Each slice is a behavior that runs through every layer ("create a payment URL": API + signing + storing the attempt), not "write all the entities". Slicing by layer means you only learn at the end whether the layers fit.

A **walking skeleton** is the smallest end-to-end, deployable version, so integration problems show up at the start. A slice should take 0.5–3 days; a bigger one usually has subtasks nobody has listed yet.

Track **slices running on staging**, not "% of code": "90% done" often means half the effort remains. A burn-up chart also draws the total-scope line, so scope growth is visible. If you're off by more than 50%, re-estimate and report at once, with options.
::::

## 4. Using AI to split work and checking its estimate

**Let the AI list and calculate, and check yourself that the work other than coding is there and the numbers are your team's.**

Give the AI: splitting a feature into vertical slices, listing work that is easy to forget (migrations, alerts, runbooks, reconciliation), computing PERT and σ, proposing questions for a spike. Then check:

- [ ] Every slice includes tests, review, migrations, config, deploy and monitoring.
- [ ] No slice over 3 days; unknowns are timeboxed spikes.
- [ ] It reports E, not the sum of M.
- [ ] Person-days are converted to calendar days; external dependencies are separate.
- [ ] Any "AI makes us faster" factor comes from your team's measurements.

## 5. Exercises

### Exercise 1: Find the mistakes in an AI's PERT estimate

The AI returns six slices for a CSV export feature (totals O = 3, M = 5, P = 11.5) and concludes: "Total E = ΣM = 5 days; σ ≈ 0.63; tell the PM: done in 5 working days, 95% certain." Find the mistakes and rewrite the conclusion.

::::deep[Solution to Exercise 1]
1. **E isn't ΣM**: E = ΣE ≈ 5.75 person-days.
2. **Person-days aren't working days**: at 65% focus, ~8.8 working days.
3. **"95%" has no basis**: √(Σσ²) assumes independent slices, while the query slice and the 200,000-row test slice share the "slow query" risk.
4. **No assumptions or update date.**

The right conclusion: "About 2 weeks for 1 developer, 80% done within 10 working days. Assumption: object storage and the email service already exist. Risk: slow queries on the big table, known after slice 2 on Wednesday."
::::

### Exercise 2: Recalculate progress after scope grows in week 3

The original estimate: 40 slices, 5 weeks. End of week 3: 30 slices done on staging, but total scope is now 52 slices. The developer reports "on track, 75% done". The PM asks if you'll make it.

::::deep[Solution to Exercise 2]
30/40 sounds like 75%, but scope grew to 52: really 30/52 ≈ 58%. At 10 slices/week, the remaining 22 need ~2.2 weeks, so the work finishes early in week 6, past the 5-week mark.

Today: give the PM these numbers with options (cut the 12 new slices, slip about a week, or accept the risk). Root fix: every added slice goes through whoever owns scope and shows on the burn-up; report progress against **current** total scope.
::::

## Summary

- Report a range with confidence, never a single number.
- A walking skeleton, then 0.5–3-day vertical slices.
- PERT: E ≥ M when skewed right; unknowns get a spike.
- Convert person-days to calendar days with a focus factor.
- If the work doesn't fit the deadline, give the PM scope options to choose from.

Read more: [Back-of-the-envelope estimation](/en/posts/uoc-luong-back-of-the-envelope).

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
