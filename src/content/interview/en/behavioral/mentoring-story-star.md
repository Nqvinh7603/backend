---
title: "Tell me about a time you mentored someone. How do you know your mentoring works?"
level: senior
access: pro
order: 640
subtopic: people
tags: [mentoring, star, growth]
posts: [mentoring-cho-senior-engineer]
related: [onboarding-new-developer, giving-critical-feedback-engineer, handling-technical-disagreement]
quiz:
  question: "Telling a mentoring story, how do you show the mentoring worked?"
  options:
    - "Count the 1:1 sessions you held with them"
    - "Say they liked you and thanked you"
    - "List the documents you sent them to read"
    - "Measured results: fewer review rounds, handling new work alone"
  answer: 3
  why: "Effective mentoring shows in the mentee's results: fewer review rounds, handling new work alone, and how soon. Number of 1:1s or documents sent only measures effort spent."
---

## Short answer

Tell it with **STAR** and a **measurable result**: what the person could do on their own that they couldn't before, and how long it took. Mentoring works when they need **fewer review rounds**, handle new work alone and start **helping others**.

```mermaid
flowchart TD
  S["Junior: 4–5 review rounds"] --> P["Pair twice a week"]
  P --> G["Gradually harder tasks"]
  G --> D["Short design note first"]
  D --> R["3 months: 1–2 rounds"]
```

**3 points to say:**

1. **STAR with measurable results**: time to independence, **number of review rounds**, repeated mistakes.
2. **Increase task difficulty gradually**, give feedback at the **design step** instead of waiting for the PR.
3. Also prepare **a story that didn't work**: noticing your approach didn't fit, **changing it**, not hiding the problem.

## 1. A success story (sample)

- **Situation**: a junior took 2–3 weeks per small feature, and PRs went through 4–5 review rounds.
- **Task**: get them to deliver a complete feature on their own within a quarter.
- **Action**: paired twice a week, me driving at first, then switching roles. Assigned work in increasing steps: bug → endpoint → feature with a migration. Before each task they wrote **a short design note** so I could give feedback early instead of after the code was done.
- **Result**: after three months they shipped the export feature from design to deploy in a week, PRs needed 1–2 rounds, and they started reviewing newcomers' PRs.

## 2. A story where it didn't work (sample)

> "I gave him a lot of documentation to read on his own; after a month there was no progress. When I asked properly, he learned better by doing things together. I switched to pairing and small tasks with fast feedback. When he was still slow in some areas, I was open with the manager and we set goals with a deadline."

The key point: **you noticed your approach didn't fit, changed it, and didn't hide the problem**.

## 3. How do you measure mentoring?

- **Time** until they can do a new kind of task alone.
- **Review rounds**, repeated mistakes.
- They **propose solutions themselves** and ask better questions.
- **Direct feedback** from the mentee in 1:1s.

## Follow-up questions

- **Mentoring several people at once?** Office hours, shared docs, earlier mentees helping later ones.
- **"I" or "we"?** "I" for the actions; the interviewer is scoring what you did.
- **Trap:** "Mentoring is answering questions." A good mentor asks questions so the other person finds the answer, and gradually steps back.

::::deep[How to step back gradually]
A common progression: I do, you watch → I do, you help → you do, I help → you do, I watch. Each step reduces how much you intervene. When they ask, answer with a guiding question ("which service's logs have you checked?") before giving the answer. Signs it's time to step back: they split the work, estimate it, and spot the risks before you do.
::::
