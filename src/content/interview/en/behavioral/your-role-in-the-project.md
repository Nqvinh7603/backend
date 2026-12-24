---
title: "What was your role in the project, and which parts did you build yourself?"
level: junior
access: pro
order: 220
subtopic: project-stories
tags: [project, ownership, behavioral]
posts: [du-an-miniwallet-vi-dien-tu, pet-project-api-va-trien-khai]
related: [introduce-your-recent-project, biggest-technical-challenge-star, code-review-purpose-pr-preparation]
quiz:
  question: "Asked about your role, which answer makes your own work clear?"
  options:
    - "My team built the whole backend; I was involved in everything"
    - "I was a developer and did the tasks assigned in Jira"
    - "I supported the senior, who made most of the decisions"
    - "I owned the transfer module from design to deploy; the team did top-ups"
  answer: 3
  why: "A strong answer names the part you own, how far you took it (design, code, test, deploy) and separates it from others' work. \"My team built it\" tells the interviewer nothing about you."
  wrong:
    - "Involved in everything means nothing is clearly yours. The interviewer does not know where to dig deeper."
    - "It sounds passive: just taking tasks, with no word on what you built or what you decided yourself."
    - "This describes the senior's decisions, not yours, so it still does not show what you can do."
---

## Short answer

The interviewer wants to know what **you** did, not the team. Give your **role and team size**, the **part you owned** from design to production, and the part **others built**.

```mermaid
flowchart TD
  R["Role + team size"] --> O["The part you own"]
  O --> E["How far: design, code, test, deploy"]
  E --> T["What others built"]
```

**3 points to say:**

1. Say "I", not "we".
2. What you owned, all the way to deploy.
3. Name what wasn't yours.

## 1. Separate your work from the team's

- **Role**: "backend developer on a team of 5, 2 on the backend".
- **Owned**: what you decided and answer for when it breaks.
- **Contributed**: what you reviewed or fixed while someone else led.
- Working alone? Say so, plus how you checked yourself (tests, CI).

## 2. Sample answer with MiniWallet

"I built MiniWallet alone, so every part is mine, but I went deepest in two places. One is the transfer flow: I designed the tables, locked wallet rows in id order and wrote a 40-concurrent-transfer test. The other is receiving IPNs from the payment gateway over Kafka, handling duplicate and late IPNs. For JWT I leaned heavily on the Spring Security docs; I didn't design that myself."

## 3. Common mistakes

- "We did" through the whole answer: it sounds like you watched.
- Claiming all the credit: the follow-ups expose it fast.
- Listing tasks, never the decisions.

## Follow-up questions

- **Which technical decision was yours?** Name one, with the option you dropped and why.
- **What if your part failed in production?** Say how you found out and how you fixed it.
- **Trap:** claiming others' work; two deeper questions expose it.
