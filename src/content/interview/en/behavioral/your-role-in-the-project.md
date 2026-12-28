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

Give your role and team size, the part **you** owned from design to production, then say clearly which parts others built.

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

"We built the backend for a wallet app" doesn't say which part was yours. Try again:

> "I was a backend developer on a team of 5, two of us on the backend. I owned the transfer module, from table design to deploy. The other backend developer built top-ups; I only reviewed that part."

"Owned" here means you decided how it works and you get the call when it breaks. If you only reviewed something or fixed a few bugs, say you contributed.

## 2. Describe a project you built alone

Just say so, add how you checked yourself, such as tests and CI, then pick the one or two places where you went deepest:

> "I built MiniWallet alone and went deepest in two places. One is the transfer flow: I designed the tables, locked wallet rows in id order and wrote a test with 40 concurrent transfers. The other is receiving IPNs from the payment gateway over Kafka, handling duplicate and late ones. For JWT I leaned heavily on the Spring Security docs; I didn't design that myself."

## 3. Prepare to explain one technical decision

Take the question "why lock in id order?" Someone who built it can answer: A pays B while B pays A, each side locks its own wallet first, and the two wait on each other in a deadlock. Lock by id and both start from the same wallet.

For every part you call yours, have one decision like this ready.

## Follow-up questions

- **Which technical decision was yours?** Name one, with the option you dropped and why.
- **Has your part ever failed in production?** Say how you found out and how you fixed it.
- **Trap:** Claiming someone else's work. Two more questions expose it, and then the parts you did build come under doubt as well.
