---
title: "What is exploratory testing? How do you keep it from becoming random testing?"
level: mid
access: pro
order: 230
subtopic: test-design
tags: [exploratory-testing, session-based-testing, manual-testing]
related: [decision-table-state-transition-testing, when-to-automate-vs-manual-testing]
quiz:
  question: "What makes exploratory testing structured and measurable?"
  options:
    - "Writing every step up front like a test case"
    - "Doing it only after running out of test cases"
    - "A charter with a clear goal, a fixed timebox and notes on findings"
    - "Giving it to newcomers since it needs no experience"
  answer: 2
  why: "Session-based testing: each session has a charter (what to explore, which risk to look for), a 60–90 minute limit, and notes on what was tried, seen and still open. Free, yet reportable."
  wrong:
    - "Scripting every step makes it scripted testing and loses the learn-and-design-as-you-go part of exploratory."
    - "That is a scheduling choice and creates no structure or measure. Exploratory can run alongside test cases."
    - "Exploratory leans on experience and domain knowledge to guess where things break; newcomers struggle with it."
---

## Short answer

**Exploratory testing**: learning the product while designing and running tests **at the same time**. It stays structured through a **charter**, a **timebox** and **notes**.

| Part | Example |
|---|---|
| Charter | Explore discount codes to find over-discounting |
| Time | 60 minutes |
| Notes | what was tried, bugs, questions |
| Debrief | report to PO, propose automated cases |

**3 points to say:**

1. It has a goal, not random clicking.
2. It complements scripted test cases.
3. Cases that found bugs should become regression tests.

## 1. When does it work well?

Like a detective: form a hypothesis, follow leads, take notes; don't wander.

- New features with a thin spec.
- Before release, to find what test cases didn't think of.
- Areas that just had many bugs.

## 2. Things to try

- Extreme data: very long strings, emoji, negative numbers.
- Interruptions: network loss, pressing Back, two tabs editing at once.
- Other roles: guest, locked user, admin.

## Follow-up questions

- **How do you measure results?** Number of sessions, bugs found by severity, areas explored and not yet explored.
- **Who does it well?** People who understand the business and users; newcomers work in pairs.
- **Trap:** "Exploratory testing needs no preparation." The charter and product knowledge are the preparation.
