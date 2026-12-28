---
title: "Can you walk me through your most recent project?"
level: junior
access: free
order: 210
subtopic: project-stories
tags: [project, behavioral, introduction]
posts: [du-an-miniwallet-vi-dien-tu, pet-project-thuc-hanh]
related: [your-role-in-the-project, pet-project-end-to-end-wallet, system-scale-users-rps-data]
quiz:
  question: "Asked to \"introduce your most recent project\", which opening works best?"
  options:
    - "List every technology used, the more the better"
    - "One sentence: what it does and for whom; architecture comes after"
    - "Tell it in order, starting from your first day on the project"
    - "Talk about the company and the team's Scrum process"
  answer: 1
  why: "The listener needs the problem first to make sense of the technical decisions. A tech list or a timeline makes the answer long without showing that you understand the project."
  wrong:
    - "A technology list does not say what problem the project solves. It sounds like reading a CV aloud."
    - "A chronological account runs long, and the listener waits a long time to learn what the project does."
    - "The question is about the project. The company and Scrum process do not show what it does or how well you know it."
---

## Short answer

Talk for 60–90 seconds: what the project does and for whom, the architecture in one sentence, your part, one result with a number. Then stop.

```mermaid
flowchart TD
  A["What it does, for whom"] --> B["Architecture in one sentence"]
  B --> C["Your part"]
  C --> D["One result with a number"]
```

**3 points to say:**

1. The problem first, the tech second.
2. Your work, separated from the team's.
3. One number as evidence.

## 1. A sample answer with MiniWallet

> My most recent project is MiniWallet, an e-wallet: users open a wallet, top up through a payment gateway and send money to each other. It's a pet project I built alone with Java 25, Spring Boot 4, PostgreSQL, Redis and Kafka. Where I went deepest is correct transfers under concurrency: wallet row locks, an Idempotency-Key and an outbox. The acceptance tests run 40 concurrent transfers with no balance drift.

Notice that the first sentence names no technology. Once the interviewer has heard it, locking a wallet row makes sense.

## 2. Split a 75-second answer into four parts

1. What and for whom: 10 seconds, one business sentence.
2. Architecture: 20 seconds, the main blocks, the DB, the queue.
3. Your part: 30 seconds, one or two things you mainly built.
4. Result: 15 seconds, a number or a lesson.

After part four, really stop and let the interviewer pick where to dig. If you can't explain something, leave it out.

## 3. Common mistakes when introducing a project

Start from your first day on the project and two minutes later the listener still doesn't know what the app does. On a company project, saying "we built" all the way through hides which part was yours.

If it's a pet project, say so; it costs you nothing.

## Follow-up questions

- **Why Kafka?** Payment and notification must keep working when the other service is down; events arrive late but aren't lost.
- **What was the hardest part?** Move into your technical-challenge story with STAR.
- **Trap:** Opening with "it uses Spring Boot, React, Docker…" sounds like everyone else's CV, and the next question will be "but what does it do?".
