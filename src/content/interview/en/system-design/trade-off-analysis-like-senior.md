---
title: "What is a trade-off, and how do you analyse trade-offs like a senior engineer?"
level: mid
access: pro
order: 140
subtopic: approach
tier: extended
tags: [trade-off, decision-making]
posts: [phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [defend-design-trade-offs-in-interview, handling-technical-disagreement, blameless-postmortem-action-items]
quiz:
  question: "Two options both meet the requirements: one uses familiar PostgreSQL, the other combines 3 new technologies. How does a senior usually choose?"
  options:
    - "Pick the new tech, since it will surely scale better later"
    - "Pick the most feature-rich option to cover every case"
    - "Do not choose, just say each option has pros and cons"
    - "Pick the simplest good-enough option, with an ADR and review triggers"
  answer: 3
  why: "When both meet the requirements, the simpler one is cheaper to run and easier to reverse. Saying each has pros and cons without deciding dodges the decision; it is not trade-off analysis."
  wrong:
    - "Nothing surely scales better. Three new technologies are three things to learn and operate, while today's needs are already met."
    - "Features you do not need yet still cost operations and complexity from day one."
    - "Listing pros and cons is half the job. A senior commits to one option and says why."
---

## Short answer

A trade-off means gaining in one place and losing in another: a cache makes reads faster, but the data may be stale. To analyse one, compare the options with numbers, then commit to one.

```mermaid
flowchart TD
  G["Goals, constraints"] --> O["2–3 options"]
  O --> C["Compare on weighted<br/>criteria, numbers"]
  C --> P["Pick simplest<br/>good-enough option"]
  P --> A["Write ADR,<br/>revisit signals"]
```

**3 points to say:**

1. Compare 2–3 options on weighted criteria.
2. Pick the simplest that meets the requirements, write an ADR.
3. Set signals to revisit.

## 1. Comparing three ways to speed up a product page

Say the product page must respond in under 200 ms and prices can't be more than a minute old. Write those two conditions down first. There are three options: add an index, put Redis in front with a 60-second TTL, or build a separate read table. The remaining steps:

1. Choose criteria and weights: correct data, latency, running cost, team familiarity, how easy it is to reverse.
2. Try each option and fill in measured numbers.
3. Commit to one and write an ADR, a short record of the decision and the reasons.
4. Note the signal to revisit, for example p95 above 200 ms for a whole week.

If the index alone gets you under 200 ms, Redis can wait.

## 2. "Boring technology": prefer what the team already runs

Common failures in PostgreSQL, Redis and Kafka are documented and the team knows how to handle them. Every new technology is one more thing to learn, monitor and upgrade. When two options both meet the requirements, the simpler one is cheaper to run and easier to reverse.

## 3. CQRS separates the write path from the read path

A table with many indexes reads fast but writes slowly, because every write updates each index. CQRS keeps the write table lean and builds another one for reads, so you get both. In return, the read table can lag behind and the team has a sync process to run.

## Follow-up questions

- **What tells an interviewer you're senior?** You can state what reversing the decision costs and what would change your mind.
- **Describe a trade-off you resolved?** Prepare a real example with before and after numbers.
- **Trap:** If you list pros and cons and stop, nobody knows what you would pick. Commit to one option and say what you're giving up.
