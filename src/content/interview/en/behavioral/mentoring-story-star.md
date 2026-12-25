---
title: "Tell me about a time you mentored someone. How do you know your mentoring works?"
level: senior
access: pro_only
order: 640
subtopic: people
tier: extended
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
  wrong:
    - "The number of 1:1s measures the time you spent, not whether they improved."
    - "Being liked is goodwill, not proof that they work better."
    - "Sending documents is what you did. The interviewer wants to know what the other person could do afterwards."
---

## Short answer

Tell it with **STAR** and **measurable results**: what the person could do on their own that they couldn't before, and after how long. Mentoring works when they need **fewer review rounds** and start **helping others**.

```mermaid
flowchart TD
  S["Junior: 4–5 review rounds"] --> P["Pair twice a week"]
  P --> G["Gradually harder tasks"]
  G --> D["Short design note first"]
  D --> R["3 months: 1–2 rounds"]
```

**3 points to say:**

1. Measure results, not effort.
2. Tasks get harder step by step.
3. Ask rather than do it for them.

## 1. A sample story?

Like teaching someone to ride a bike: first you hold the seat, then you just run alongside, finally you let go; success is when they can give someone else a ride.
- **S**: a new junior whose PRs took 4–5 review rounds.
- **T**: I was asked to mentor them for 3 months.
- **A**: paired twice a week, gave gradually harder tasks; before each task they wrote a half-page design note so I could comment early.
- **R**: after 3 months, 1–2 review rounds, a small feature delivered end to end on their own, and they began guiding the next newcomer.

## 2. How do you mentor effectively?

- **Ask instead of answering**: "Where do you think the bug is?"
- **Comment early** on the design, avoiding big rework in the PR.
- **Clear goals** agreed together, reviewed monthly.

## 3. How do you measure it?

- Review rounds, time to finish similar tasks.
- Which new kinds of work they handle alone.
- Whether they start helping others.

## Follow-up questions

- **The mentee isn't improving?** Ask why (tasks too hard, no time), change approach; if still stuck, talk with the manager.
- **Mentoring several people at once?** Write shared docs and have them ask each other first.
- **Trap:** proving it with the number of 1:1s or documents sent; that's effort, not results.
