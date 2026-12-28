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
  wrong:
    - "Without scope and scale a full diagram likely solves the wrong problem, and nobody knows which boxes are needed."
    - "The DB and schema depend on features and NFRs. Before those are pinned, picking a DB is a guess."
    - "The scale is something to agree with the interviewer, who may want only 10 million users. Estimation comes after asking."
---

## Short answer

Spend 5–10 minutes asking questions to settle scope, scale and the most important NFR. Write your assumptions on the board, get them confirmed, and only then estimate and draw.

```mermaid
flowchart TD
  U["Who uses it?"] --> F["2–3 core features"]
  F --> O["Out of scope"]
  O --> S["Scale: DAU,<br/>read/write ratio"]
  S --> N["Most important NFR"]
  N --> W["Write assumptions,<br/>get confirmation"]
```

**3 points to say:**

1. Pin down 2–3 core features.
2. Ask scale and the top NFR.
3. Write assumptions on the board.

## 1. Narrowing "design Twitter" to two features

Twitter has posting, timelines, search, messages and ads. A 45-minute round can't cover all of that, so say which part you are taking:

> "I'll focus on posting tweets and reading the timeline; search and ads are out of scope. Assume 100 million DAU."

Write it on the board and ask whether the interviewer agrees. If they only want 10 million users, changing one number now is far easier than changing a whole diagram.

## 2. Three questions that change the design

- Which action happens most? If reads far outnumber writes, think about a cache and read replicas.
- Which data must never be wrong? Balances need transactions, while a like count can lag a few seconds.
- Is real-time needed? If so, plan for WebSocket.

If every possible answer leads to the same design, skip the question.

## 3. Splitting the time in a 45–60 minute round

| Phase | Time |
|---|---|
| Clarify requirements | 5–10' |
| Estimate | 3–5' |
| API + data model | 5–10' |
| High-level design | 10–15' |
| Deep dive on 1–2 bottlenecks | 10–15' |

## Follow-up questions

- **What if the interviewer says "up to you"?** Pick a reasonable assumption, give your reason and move on.
- **What do they grade most?** How you lead the conversation and share your thinking.
- **Trap:** Worried that questions look unsure, you start drawing at once, and at minute 30 you find out you designed the wrong scope.
