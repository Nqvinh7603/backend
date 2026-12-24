---
title: "How do you handle a design disagreement with a colleague? What does disagree and commit mean?"
level: senior
access: pro_only
order: 630
subtopic: people
tags: [disagreement, communication, trade-off]
posts: [code-review-bat-dong-va-review-mau, mentoring-cho-senior-engineer, phan-tich-trade-off-nhu-senior, giai-quyet-van-de-va-trade-off]
related: [code-review-what-to-look-for, giving-critical-feedback-engineer, deadline-pressure-estimate-communication, trade-off-analysis-like-senior]
quiz:
  question: "The team settled on an approach you argued against. What does disagree and commit mean you do?"
  options:
    - "Execute the decision fully; reopen it only with new data"
    - "Go along, but quietly keep your own approach as a backup"
    - "Keep objecting in every related PR"
    - "Agree silently from the start to avoid conflict"
  answer: 0
  why: "Object clearly before the decision, execute fully after it, and reopen only with new data. Staying silent drops the disagree part; arguing on after the decision drops the commit part."
  wrong:
    - "Keeping your own approach is not committing: effort is split and the team does not know what you are doing."
    - "Arguing again in each PR after the decision is disagree without commit, and it slows the whole team."
    - "Staying silent skips the disagree part: the team never hears the risk you saw before deciding."
---

## Short answer

Ask for **the other person's reasoning** first. **Taste** is the author's call; **principle** goes to criteria and data. Once decided, **disagree and commit**.

```mermaid
flowchart TD
  B["Design disagreement"] --> W["Ask for their reasoning"]
  W --> K{"Only a matter of taste?"}
  K -->|"Yes"| A["Author decides"]
  K -->|"No"| D["Criteria, data, talk directly"]
  D -->|"still stuck"| E["Decision owner decides"]
  E --> C["Disagree and commit"]
```

**3 points to say:**

1. Ask why before arguing.
2. Move to criteria and data.
3. Once decided, commit fully.

## 1. How do you start?

Like two people giving different directions: ask "which way are you going and why" first; maybe they know about roadworks you don't.

Ask: "What worries you that led to this approach?" Then classify:
- **Taste** (naming, how to split functions): the author decides.
- **Principle** (correctness, security, operating cost): keep discussing.

## 2. How do you discuss a principle?

- Agree on **criteria** first: latency, cost, build time, ease of changing later.
- Bring **data**: a quick measurement, a small prototype, a past incident.
- More than two rounds of comments: **talk directly** for 15 minutes.
- Still stuck: ask the decision owner (tech lead, architect), and record the decision and reasons.

## 3. What is disagree and commit?

**Object clearly before the decision**; once it's made, **commit fully**, no quietly doing it your way, no re-arguing in every PR. Reopen only with **new data**, e.g. measurements showing the risk has materialised.

## Follow-up questions

- **What if you were wrong?** Say plainly "I was wrong, your way is better"; it builds trust.
- **The other person is much more senior?** Still state your view with data; ask more than you assert.
- **Trap:** silently agreeing to keep the peace, or "agreeing" and then quietly keeping your own approach.
