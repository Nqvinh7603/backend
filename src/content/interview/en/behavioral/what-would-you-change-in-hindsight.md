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

Pick one or two concrete decisions. Say why each made sense then, what you know now, and what doing it differently would gain and cost.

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

## 1. Pick one concrete decision, such as using Kafka

MiniWallet, a one-person project, split payment and notification over Kafka quite early, because its author wanted to learn event-driven design. The price showed up later: tests ran slowly and bugs were hard to debug.

A decision like that is worth telling because it left consequences you can point to. "I'd rewrite it in a newer framework" only says what you like.

## 2. State the downsides of the new approach too

A sample with MiniWallet:

> "There are two things I'd change. The first is Kafka: I wanted to learn event-driven design, but running it alone made tests slow and debugging hard. Now I'd start with an outbox inside one app, accept that the two parts deploy together, and split them when there's a need. The second is metrics: I added them last, so finding bottlenecks was guesswork. I'd keep PostgreSQL and the way I lock wallet rows."

Make sure "accept that the two parts deploy together" is in there. Without it, the next question will be what's bad about the new approach.

The last sentence, about PostgreSQL, shows you also went back over the decisions that still hold.

## Follow-up questions

- **Why didn't you do that then?** Say honestly what you didn't know or what you were putting first. There's no need to defend yourself.
- **Which decision do you still defend?** Name one with evidence, such as a concurrent-transfer test that still ends with the right balance.
- **Trap:** Blaming the old team. The interviewer pictures you describing them the same way one day. And "I wouldn't change anything" sounds like you never looked back.
