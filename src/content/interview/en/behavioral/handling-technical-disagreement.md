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

I ask for the other person's reasoning first, then separate taste from principle. If it's taste, the author decides. If it touches principle (correctness, security, operational cost), I move the discussion to criteria and data: write down both options with trade-offs, switch from comments to a conversation, and if we still can't agree, ask the person who owns the decision. Once it's decided, I disagree and commit: I give the decision my full effort even though I argued against it.

## Deep dive

### STAR frame
- **Situation**: "In a PR, a colleague called the payment service synchronously; I wanted an event over Kafka."
- **Task**: "Pick the right approach without delaying the release or creating friction."
- **Action**: "I asked why they chose synchronous: the user needed the result immediately. I wrote a one-page comparison: latency, behaviour when payments are slow, operational complexity. After a 15-minute call we agreed on a synchronous call with a timeout and circuit breaker, and notifications via events."
- **Result**: "We shipped on time; three months later payments degraded and the circuit breaker kept checkout up."

### Principles
- After 2–3 rounds of comments, get on a call or talk in person.
- Argue about measurable consequences, not "my way is cleaner".
- With juniors: if it's just taste, let them do it their way; they learn more and own it more.
- Record important decisions as ADRs so they don't get relitigated.

**Disagree and commit**: state your objection clearly and with reasoning before the decision; afterwards, don't slow-walk it or "wait for it to fail". If new data appears, reopen it with evidence.

### Sample phrasing
"I think this has risk X under high load. I might be wrong; have you considered that case? If we're not sure, shall we spend half a day measuring and then decide?"

## Tips & follow-ups

- Follow-up: "What if you were wrong?" → tell a time you changed your mind because of someone else's argument; interviewers want to see you're not stubborn.
- Senior signal: show you separate the person from the problem and know when to escalate.
- **Common misconception:** disagree and commit means staying quiet. It requires voicing your objection openly before the decision.
