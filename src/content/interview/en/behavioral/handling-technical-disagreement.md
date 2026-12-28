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

Ask for the other person's reasoning first. Taste is the author's call; for matters of principle, go to criteria and data.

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

## 1. Ask for their reasons before objecting

The task is to send an email after an order. Your colleague wants Kafka; you think a job table in PostgreSQL is enough. Before arguing, ask: "What worries you that led to Kafka?" They may know that three more teams will soon need the same event, and nobody told you.

If it turns out to be taste, such as naming or how to split a function, the author decides. Correctness, security and operating cost are worth more discussion.

## 2. Compare options with criteria and data

Settle the criteria first, for example latency, cost and build time. Then find data for each: a quick measurement, a small prototype, a past incident.

After two rounds of comments, talk directly for 15 minutes. If you're still stuck, ask whoever owns the decision, a tech lead or architect, and write down the decision with its reasons.

## 3. Disagree and commit after the decision

Disagree and commit means you object clearly before the decision, then give the shared choice your full effort. If the team picks Kafka, you write a proper consumer, keep no secret job table as a backup, and don't reargue it in every PR.

Reopen it only with new data, say when the hours spent looking after the Kafka cluster each month pass what the team agreed to accept.

## Follow-up questions

- **What if you were wrong?** Say plainly "I was wrong, your way is better"; it builds trust.
- **The other person is much more senior?** Still state your view with data; ask more than you assert.
- **Trap:** Keeping quiet for the sake of peace, then saying "I knew it" when it breaks. The team never heard the risk while it could still act.
