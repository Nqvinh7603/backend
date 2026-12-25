---
title: "What should a junior backend candidate's GitHub repo and CV show as evidence?"
level: junior
access: pro
order: 230
subtopic: project-stories
tier: extended
tags: [cv, portfolio, github, pet-project]
posts: [pet-project-api-va-trien-khai, du-an-miniwallet-vi-dien-tu]
related: [introduce-your-recent-project, your-role-in-the-project, pet-project-end-to-end-wallet]
quiz:
  question: "Which CV line convinces a backend interviewer most?"
  options:
    - "Proficient in Java, Spring, Docker, Kafka, Redis, AWS, Kubernetes"
    - "Team player who works well under pressure"
    - "Added a `(user_id, created_at)` index to the order history API, p95 from 800 ms to 90 ms"
    - "Took part in building an e-commerce system"
  answer: 2
  why: "It says what you did, with which technology, and a measured result, and it invites deep questions you can answer. A long list of technologies proves nothing."
  wrong:
    - "A long list under the word proficient carries no proof, and invites deep questions on every item in it."
    - "Anyone can write this line and nobody can verify it, so readers skip it."
    - "Took part does not say which piece you did, with what, or what came of it."
---

## Short answer

Interviewers look for **evidence that you built and understand it**: a repo that **runs with one command**, with **tests and green CI**, a README that explains **decisions and trade-offs**; CV lines written as **task + technology + number**.

| Evidence | What it looks like |
|---|---|
| It runs | `docker compose up`, with sample data |
| It's verified | tests, green CI, a badge in the README |
| It shows thinking | "Decisions" and "Bugs fixed" sections |
| Real history | small commits, clear messages |

**3 points to say:**

1. One deep project beats five clones.
2. You can explain every CV line.
3. If you measured it, write the number.

## 1. What goes in the README?

Like the project's own job application: in 2 minutes the reader should know what it does and where you're strong.

- The problem, a small architecture diagram, how to run it.
- **Decisions**: why PostgreSQL, why this index, why no Kafka yet.
- **Bugs fixed**: symptom, cause, how you found it, the test that stops it coming back.

## 2. How do you write a CV line?

- Verb + task + technology + result: "Built rotating refresh tokens, with a test that detects token reuse".
- Name your own part in team projects.
- Drop skills you've only read about: one question exposes them.

## Follow-up questions

- **Is using AI to write code a problem?** No, if you can explain and change every part; say how you verified it.
- **No work experience?** A pet project with a real deploy, logs, tests and a debugging story is still strong evidence.
- **Trap:** "List as many technologies as possible." Every word on your CV is an interview question waiting for you.
