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

The repo should run with one command, have tests, and explain its decisions in the README. Each CV line states the task, the technology and the result.

| Evidence | What it looks like |
|---|---|
| It runs | `docker compose up`, with sample data |
| It's verified | tests, green CI, a badge in the README |
| It shows thinking | "Decisions" and "Bugs fixed" sections |
| Real history | small commits, clear messages |

**3 points to say:**

1. One thorough project beats five clones.
2. You can explain every CV line.
3. If you measured it, write the number.

## 1. Try `docker compose up` on a fresh clone

An interviewer clones your repo, runs the command from the README, and the app stops because `DB_PASSWORD` is missing. Before you send your CV, clone the repo into another folder, follow the README exactly, and add a `.env.example` and sample data if they are missing.

## 2. A README that records decisions and fixed bugs

After the problem, a small diagram and how to run it, add two sections that show you understand your code:

- Decisions: why PostgreSQL, why this index, why no Kafka yet.
- Bugs fixed: the symptom, the cause, how you found it, and which test keeps it from coming back.

## 3. CV lines with a task, a technology and a result

"Took part in building an e-commerce system" doesn't say which part was yours. Compare it with "Added a `(user_id, created_at)` index to the order history API, p95 from 800 ms to 90 ms". Without a measurement, write what you verified: "Built rotating refresh tokens, with a test that detects token reuse".

## Follow-up questions

- **Is it a problem to use AI to write code?** No, if you can explain and change every part and say how you verified it.
- **What counts as evidence without work experience?** A pet project that is really deployed, with logs, tests and a debugging session you can talk through.
- **Trap:** Listing Kafka and Kubernetes when you've only read about them. An interviewer can dig into any word on your CV, and one blank answer makes them doubt the other lines.
