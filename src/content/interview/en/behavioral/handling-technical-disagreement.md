---
title: "How do you handle a design disagreement with a colleague? What does disagree and commit mean?"
level: senior
access: pro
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
---

## Short answer

First ask for **the other person's reasoning**, then separate **taste** from **principle**: taste is the author's call; when it touches a principle (correctness, security, operating cost), move to **criteria and data**, and if still stuck, ask whoever owns the decision. Once decided, **disagree and commit**.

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

1. **Ask their reasoning first**; separate **taste** from **principle** (correctness, security, operating cost).
2. Move to **criteria, data, written trade-offs**; after **2–3 rounds of comments**, get on a call; record big decisions as an **ADR**.
3. **Disagree and commit**: object clearly before the decision, give it your all after, reopen only with new data.

## 1. Sample situation (STAR)

- **Situation**: a colleague called the payment service synchronously; I wanted an event over Kafka.
- **Task**: pick the right approach without delaying the release or creating tension.
- **Action**: I asked why he chose synchronous: the user needed the result immediately. I wrote a one-pager comparing latency, behaviour when payment is slow, and operational complexity. After a 15-minute call we agreed: payment stays synchronous with **a timeout and circuit breaker**, notifications go through events.
- **Result**: shipped on time; three months later payments slowed down and the circuit breaker kept checkout up.

## 2. Principles for disagreeing

- After **2–3 rounds of comments**, switch to a call or meet in person.
- Talk about **measurable consequences**, not "my way is nicer".
- With juniors, if it's just taste, let them do it their way: they learn more and own it more.
- Record important decisions as an **ADR** (Architecture Decision Record) so they aren't relitigated.

## 3. What is disagree and commit?

- **Before the decision**: object clearly, with reasons.
- **After the decision**: give it your best; don't slow-walk or "wait for it to fail".
- **New data appears**: reopen it, with evidence.

## 4. Sample phrasing

> "I think this has risk X under high load. I might be wrong; have you considered that case? If we're not sure, shall we spend half a day measuring and then decide?"

## Follow-up questions

- **What if you were wrong?** Tell a story where someone's argument changed your mind; interviewers want to see you aren't rigid.
- **What stands out?** Separating people from the problem, and knowing when to escalate.
- **Two seniors disagree on Kafka vs RabbitMQ: how do you unblock it?** Move from "which tech is better" to "what do we need": agree weighted criteria, score both, spike and measure if needed, record an ADR with conditions to revisit.
- **Trap:** "Disagree and commit means staying quiet." It requires objecting openly before the decision.

::::deep[When and how to escalate]
Escalate when both sides have made their case, the decision reaches beyond one PR (architecture, cost, security), and the deadlock is slowing work down. Write one page together: context, the two options, trade-offs, each side's recommendation, and take it to the tech lead or architect. Escalating together, rather than "telling on" someone, keeps the relationship intact.
::::

::::deep[Breaking a technology deadlock with a scorecard]
1. **Agree the criteria and weights** before anyone names a technology.
2. **Score** each option against them.
3. Where disagreement remains, **spike and measure**.
4. Record an **ADR** with **objective signals** for revisiting; once decided, disagree and commit.

Example, an order-processing system: ordering by `order_id` (weight 3), replay to rebuild a read model (3), complex routing (1), 5K msg/s throughput (2), team already runs it (2). Kafka wins on per-key ordering and replay; RabbitMQ wins on routing. Multiply by weight, total it, and write in the ADR: "revisit if we need routing across more than 10 event types or nobody on the team can operate Kafka". Ask about real operating cost too: which clusters the team already runs in production, whether a managed service exists; every extra system is extra on-call.
::::
