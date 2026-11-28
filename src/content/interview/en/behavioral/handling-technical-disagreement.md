---
title: "How do you handle a design disagreement with a colleague? What does disagree and commit mean?"
level: senior
access: pro
order: 40
tags: [disagreement, communication, trade-off]
posts: [code-review-bat-dong-va-review-mau, mentoring-cho-senior-engineer]
related: [code-review-what-to-look-for, giving-critical-feedback-engineer, deadline-pressure-estimate-communication]
---

## Short answer

Ask for **the other person's reasoning** first, then separate **taste** from **principle**. Taste: let the author decide. Principle (correctness, security, operating cost): move the discussion to **criteria and data**, talk face to face, and if it's still stuck, bring in whoever owns the decision. Once decided, **disagree and commit**.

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

## Summary

- Ask for reasons first; separate taste from principle.
- Move to criteria, data and written trade-offs.
- After 2–3 comment rounds, talk; if stuck, escalate.
- Disagree and commit: object openly first, then give it your best.

## Follow-up questions

- **What if you were wrong?** Tell a story where someone's argument changed your mind; interviewers want to see you aren't rigid.
- **What stands out?** Separating people from the problem, and knowing when to escalate.
- **Trap:** "Disagree and commit means staying quiet." It requires objecting openly before the decision.

::::deep[When and how to escalate]
Escalate when both sides have made their case, the decision reaches beyond one PR (architecture, cost, security), and the deadlock is slowing work down. Write one page together: context, the two options, trade-offs, each side's recommendation, and take it to the tech lead or architect. Escalating together, rather than "telling on" someone, keeps the relationship intact.
::::
