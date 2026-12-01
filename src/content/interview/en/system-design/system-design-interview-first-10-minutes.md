---
title: "In the first ten minutes of a system design round, what do you do with a vague prompt?"
level: junior
access: free
order: 110
subtopic: approach
tags: [interview-process, requirements]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh]
related: [functional-vs-non-functional-requirements, back-of-envelope-qps-and-downtime, defend-design-trade-offs-in-interview]
quiz:
  question: "The prompt is a single line: design Twitter. What should you do first?"
  options:
    - "Draw a full microservices diagram right away to show knowledge"
    - "Pick a database, then design a detailed schema"
    - "Ask to pin core features, scale and the top NFR, then write assumptions"
    - "Estimate QPS right away from Twitter's real user count"
  answer: 2
  why: "With a vague prompt, scope and NFRs drive the whole design; drawing boxes or picking a DB first solves the wrong problem. Estimates only mean something once scale is agreed with the interviewer."
---

## Short answer

**Don't draw boxes yet.** Spend **5–10 minutes asking** to pin down scope, scale and the **most important NFR**, write the assumptions on the board, get them confirmed, and only then estimate and design.

```mermaid
flowchart TD
  U["Who uses it?"] --> F["2–3 core features"]
  F --> O["Out of scope"]
  O --> S["Scale: DAU,<br/>read/write ratio"]
  S --> N["Most important NFR"]
  N --> W["Write assumptions,<br/>get confirmation"]
```

**3 points to say:**

1. Pin down **2–3 core features** and what is **out of scope**.
2. Ask about **scale** (DAU, read/write ratio) and the **number-one NFR**; write **assumptions on the board** and get them confirmed.
3. Only then **estimate → API, data model → high-level architecture**; for a broad prompt, **pick one slice** and say so.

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

## Follow-up questions

- **The interviewer says "up to you"?** Pick reasonable assumptions and state why.
- **What do they score most?** How you lead and think out loud, more than the final diagram.
- **Trap:** "Asking a lot looks unconfident." Jumping to a solution before the requirements are pinned is the worst signal in this round.

::::deep[A template for assumptions on the board]
Keep three short blocks in one corner of the board: **In scope** (nearby profile recommendations, swipes, matches), **Out of scope** (chat, payments, photo moderation), **Assumptions** (50M DAU, 100 swipes/person/day → ~58K swipes/s average; matches must be correct, recommendations can be a few minutes stale). Whenever the interviewer changes an assumption, update it here first, then the design.
::::
