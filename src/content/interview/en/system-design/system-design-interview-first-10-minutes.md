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

**Don't draw boxes yet.** Spend **5–10 minutes asking** to pin down scope, scale and the **most important NFR**, write assumptions on the board, get confirmation, then estimate and design.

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

## 1. How do you split 45–60 minutes?

Like a tailor: measure the person before cutting the cloth.

| Phase | Time |
|---|---|
| Clarify requirements | 5–10' |
| Estimate | 3–5' |
| API + data model | 5–10' |
| High-level design | 10–15' |
| Deep dive on 1–2 bottlenecks | 10–15' |

## 2. Which questions to ask?

- **Who** uses it? Which action **happens most**?
- Which data **must never be wrong**?
- Is **real-time** needed?

Each question should **change the design**; don't ask 20 scattered ones.

## 3. A broad prompt like "design Twitter"?

Pick **one slice** and say so:

> "I'll focus on posting tweets and reading the timeline; search and ads are out of scope. Assume 100 million DAU."

## Follow-up questions

- **The interviewer says "up to you"?** Choose reasonable assumptions and explain why.
- **What do they grade most?** How you lead and think aloud.
- **Trap:** "Asking a lot looks unsure." Jumping to solutions before pinning requirements is the bad signal.
