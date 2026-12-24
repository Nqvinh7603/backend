---
title: "If you built that project again, what would you change?"
level: senior
access: pro
order: 280
subtopic: project-stories
tags: [trade-off, retrospective, behavioral]
posts: [phan-tich-trade-off-nhu-senior, du-an-miniwallet-vi-dien-tu]
related: [pet-project-end-to-end-wallet, trade-off-analysis-like-senior, blameless-postmortem-action-items]
quiz:
  question: "Asked \"what would you change if you did it again\", which answer is senior-level?"
  options:
    - "Nothing, every decision was right"
    - "Rewrite it all in the newest technology"
    - "The old team was weak, so I'd change how they worked"
    - "One concrete decision, why it made sense then, what you know now"
  answer: 3
  why: "A senior judges a decision in its original context and names the new information that changes the choice. \"Nothing\" shows no self-critique; blaming the old team shows you're hard to work with."
  wrong:
    - "Every project has a decision worth revisiting. It sounds like you lack self-critique or never looked back."
    - "Chasing new technology names no concrete problem to fix, and a full rewrite is rarely worth it."
    - "The interviewer hears blame and someone hard to work with. The question is about your own decisions."
---

## Short answer

Pick **one or two concrete decisions**: **why it made sense then**, **what you know now**, **what you'd do instead and what it costs**. Talk about decisions, not people.

```mermaid
flowchart TD
  D["The old decision"] --> C["The context back then"]
  C --> N["What you learned since"]
  N --> X["What you'd do instead, at what cost"]
```

**3 points to say:**

1. Respect the context the decision was made in.
2. New facts are what change the choice.
3. The new approach has a cost too.

## 1. What to pick

- A decision **with measurable consequences**: slow, hard to change, costly to run.
- Not "rewrite it in the new framework": that's taste, not a lesson.
- Mention a decision you'd **keep**; it shows balance.

## 2. Sample answer with MiniWallet

"There are two things I'd change. One: I split payment and notification over Kafka quite early. I wanted to learn event-driven design, but for one person, running Kafka made tests slow and debugging hard; now I'd use an outbox inside one app first and split when needed. Two: I added metrics last, so finding bottlenecks meant guessing. I'd keep PostgreSQL and the wallet row locks."

## Follow-up questions

- **Why didn't you do that then?** Say honestly what information was missing; don't defend yourself.
- **Which decision do you still defend?** Name one and the evidence that it was right.
- **Trap:** blaming the old team or answering "I wouldn't change anything".
