---
title: "How do you estimate a new feature, especially one with a lot of unknowns?"
level: mid
access: pro
order: 80
tags: [estimation, planning]
posts: [uoc-luong-va-chia-viec]
related: [deadline-pressure-estimate-communication, onboarding-new-developer]
---

## Short answer

I split the feature into small vertical slices (each delivers value, a few days of work), give a three-point estimate per slice, pull unknowns out into time-boxed spikes, and report a range with assumptions and risks rather than a single number. When a task has too many unknowns, I don't estimate it yet; I estimate a spike first to turn unknowns into knowns.

## Deep dive

### Process
1. Clarify scope: acceptance criteria and what's explicitly out.
2. Slice vertically: "minimal create-order API" → "add payment" → "add notifications". Avoid slicing by layer (DB, service, UI) because no slice is shippable.
3. Three-point estimate: optimistic, most likely, pessimistic. PERT: `(O + 4M + P) / 6`.
4. Add hidden work: review, tests, migrations, deploy, docs, on-call.
5. Report a range: "6–9 days, assuming the partner API is stable; the biggest risk is reconciliation."

### Spikes
A spike has a concrete question and a timebox (1–2 days): "Does library X support PDF signing per standard Y?". The output is an answer and a new estimate, not production code.

### Story points or person-days
Story points measure relative size and the team forecasts with velocity; days are what stakeholders understand. I use points inside the team to compare work, and convert to a range of days for outside conversations based on actual velocity.

### Limits of PERT when summing many tasks
Summing "most likely" estimates gives an overly optimistic total because duration distributions are right-skewed: late tasks are very late, early ones only slightly early. Tasks also aren't independent (they share the same API). Report at a percentile (e.g. 85%), or use historical data (cycle time, Monte Carlo simulation).

## Tips & follow-ups

- Sample phrasing: "I can't give a reliable number for the bank integration yet. Give me a two-day spike and I'll come back with a tighter range."
- Senior signal: an estimate is a statement about uncertainty and should be updated as you learn.
- **Common misconception:** add 30% padding to be safe. Blind padding doesn't say where the risk is; naming the risks explicitly is better.
