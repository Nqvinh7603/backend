---
title: "A PM wants a firm deadline, or your estimate turned out badly wrong. How do you handle it?"
level: senior
access: pro
order: 90
tags: [estimation, stakeholder, trade-off]
posts: [uoc-luong-va-chia-viec]
related: [estimating-feature-work, handling-technical-disagreement]
---

## Short answer

I don't give a firm number without a basis, but I don't refuse either: I give a range with a confidence level, state the assumptions, and offer levers (cut scope, add people in the right place, move the date). If the date is fixed, scope has to flex. When an estimate goes wrong, I flag it as soon as I see the slip, with the cause and options, and then turn it into a lesson that improves the team's estimates.

## Deep dive

### Communicating trade-offs to the PM
- "With the current scope, I'm 85% confident we'll finish in 5–7 weeks."
- "If 1 March is non-negotiable, I suggest the first release has card payments only; e-wallets come next."
- Present a table: option, scope, date, risk, and let the PM choose. The PM decides; my job is to make the trade-offs transparent.

### When the estimate was badly wrong (sample STAR)
- **Situation**: "Inventory sync was estimated at 2 weeks; after week one we were 20% done."
- **Task**: "Raise it early and get the project back on track."
- **Action**: "I told the PM that same day rather than waiting for the sprint review: the cause was the partner API's unstable pagination. I offered two options: full scope with 2 more weeks, or nightly sync first and real-time later. The team chose option two."
- **Result**: "Nightly sync shipped on time. Afterwards the team made a spike mandatory for every external integration."

### Helping the team estimate better over time
- Compare estimates with actuals in retros and find which kinds of work slip.
- Forecast with historical data (cycle time, throughput) rather than gut feel alone.
- Split work smaller: smaller items, smaller errors.
- Keep a list of commonly forgotten "hidden work" (migrations, reconciliation, security sign-off).

## Tips & follow-ups

- Follow-up: "What if the PM pushes you to commit to a shorter date?" → write down the risks, propose scope cuts; never quietly cut tests.
- Senior signal: own your part in the story that went wrong; don't blame others.
- **Common misconception:** adding people finishes sooner. Adding people late often makes it later (Brooks's law) because of onboarding and coordination costs.
