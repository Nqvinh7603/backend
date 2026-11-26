---
title: "In the first ten minutes of a system design round, what do you do with a vague prompt?"
level: junior
access: free
order: 20
tags: [interview-process, requirements]
posts: [phong-van-system-design-quy-trinh-va-yeu-cau, pet-project-thuc-hanh]
related: [functional-vs-non-functional-requirements, back-of-envelope-qps-and-downtime, defend-design-trade-offs-in-interview]
---

## Short answer

Don't draw boxes yet. Spend 5–10 minutes pinning down scope: who the users are, the 2–3 core features, what is out of scope, the scale (DAU, read/write ratio) and the most important NFR. Write your assumptions on the board and get the interviewer to confirm them, then move to estimates, API, data model and high-level architecture.

## Deep dive

A common 45–60 minute framework:

| Phase | Time | Output |
|---|---|---|
| Clarify requirements | 5–10' | Functional, NFRs, out of scope |
| Estimate | 3–5' | QPS, storage, bandwidth |
| API + data model | 5–10' | Endpoints, tables/keys |
| High-level design | 10–15' | Write path, read path |
| Deep dive | 10–15' | 1–2 bottlenecks, trade-offs |
| Wrap-up | 2–3' | Risks, future extensions |

For "design Tinder", don't try to build the whole app. Pick a slice: "I'll focus on recommending nearby profiles and creating a match when both swipe right; chat and payments are out of scope. Assume 50 million DAU, 100 swipes per user per day." Good questions: who are the actors, which action happens most, which data must never be wrong, what latency is acceptable, is anything realtime.

The same technique works for a pet project or a real ticket: turn "users can book a room" into actor + goal → open questions (how long is a room held, cancellation, time zones, two people booking the same room) → in/out of scope → Given/When/Then acceptance criteria → NFRs with numbers. Anything you can't answer yet becomes an explicit assumption.

## Tips & follow-ups

- Think out loud; the interviewer grades how you drive the conversation more than the final diagram.
- Ask focused questions, not twenty scattered ones; each question should be able to change the design.
- If the interviewer says "up to you", pick a reasonable assumption and state why.
- **Common misconception:** asking questions signals a lack of confidence. Jumping into a solution before requirements are pinned down is the worst signal in this round.
