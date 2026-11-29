---
title: "In the first ten minutes of a system design round, what do you do with a vague prompt?"
level: junior
access: free
order: 110
subtopic: approach
tags: [interview-process, requirements]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh]
related: [functional-vs-non-functional-requirements, back-of-envelope-qps-and-downtime, defend-design-trade-offs-in-interview]
---

## Short answer

**Don't draw boxes yet.** Spend **5–10 minutes asking questions** to pin the scope: who uses it, **2–3 core features**, what's **out of scope**, scale (DAU, read/write ratio) and **the most important NFR**. Write the assumptions on the board, get the interviewer to confirm, then estimate and present the API, data model and high-level architecture.

## 1. How do you split 45–60 minutes?

| Stage | Time | Output |
|---|---|---|
| Clarify requirements | 5–10' | Functional, NFRs, out of scope |
| Estimate | 3–5' | QPS, storage, bandwidth |
| API + data model | 5–10' | Endpoints, tables/primary keys |
| High-level design | 10–15' | Write path, read path |
| Deep dive | 10–15' | 1–2 bottlenecks, trade-offs |
| Wrap-up | 2–3' | Risks, how to extend |

## 2. What do you ask?

- Who are the **actors**?
- Which action **happens most**?
- Which data **must never be wrong**?
- What latency is acceptable? Is **real-time** needed?

Each question should **change the design**; don't fire off 20 scattered questions.

## 3. What about a broad prompt like "design Tinder"?

Pick **one slice** and say so:

> "I'll focus on recommending nearby profiles and matching when both sides swipe right; chat and payments are out of scope. Assume 50 million DAU, 100 swipes each per day."

## 4. Does this work for real tickets?

Yes, same technique:

- "Users can book a room" → **actor + goal**.
- **Open questions**: how long is a room held, cancellations, time zones, two people booking the same room.
- **In/out of scope** → **Given/When/Then** acceptance criteria → NFRs with numbers.
- Anything unanswered becomes an **assumption**.

## Summary

- The first 5–10 minutes are for questions, not drawing.
- Pin 2–3 features, out of scope, scale, the top NFR.
- Write assumptions on the board and get them confirmed.
- For broad prompts, pick a slice and say so.

## Follow-up questions

- **The interviewer says "up to you"?** Pick reasonable assumptions and state why.
- **What do they score most?** How you lead and think out loud, more than the final diagram.
- **Trap:** "Asking a lot looks unconfident." Jumping to a solution before the requirements are pinned is the worst signal in this round.

::::deep[A template for assumptions on the board]
Keep three short blocks in one corner of the board: **In scope** (nearby profile recommendations, swipes, matches), **Out of scope** (chat, payments, photo moderation), **Assumptions** (50M DAU, 100 swipes/person/day → ~58K swipes/s average; matches must be correct, recommendations can be a few minutes stale). Whenever the interviewer changes an assumption, update it here first, then the design.
::::
