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

A **trade-off**: better here means worse there, like a cache being fast but possibly stale. Seniors compare **with numbers** and pick **good enough, simplest**.

```mermaid
flowchart TD
  G["Goals, constraints"] --> O["2–3 options"]
  O --> C["Compare on weighted<br/>criteria, numbers"]
  C --> P["Pick simplest<br/>good-enough option"]
  P --> A["Write ADR,<br/>revisit signals"]
```


**3 points to say:**

1. Compare 2–3 options with weights.
2. Pick the simplest, write an ADR.
3. Set signals to revisit.

## 1. A compact analysis process?

Like choosing a flat to rent: compare price, distance and noise against your own needs; no flat is "best" for everyone.

1. Define **goals and constraints**.
2. List **2–3 options**.
3. Compare on criteria: correctness, latency, running cost, team familiarity, **reversibility**.
4. Choose and write an **ADR** (a short record of the decision and why).
5. Define **signals to revisit** it.

## 2. What is "boring technology"?

Choosing familiar tech (Postgres, Redis, Kafka) for **known risks** and people who can run it. If two options both meet the requirements, the simpler one is **cheaper to run** and easier to reverse.

## 3. Remove the conflict instead of compromising?

Where possible, redesign so the conflict disappears: fast writes and fast reads → **separate the write and read paths** (CQRS).

## Follow-up questions

- **A senior signal?** Stating the cost of reversing a decision and what would change your mind.
- **Describe a trade-off you resolved?** Prepare a real example with before/after numbers.
- **Trap:** "Listing pros and cons is trade-off analysis." You must conclude what you pick and what you sacrifice.
