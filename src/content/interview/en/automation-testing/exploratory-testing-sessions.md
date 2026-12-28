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

Exploratory testing means learning the product while you think up tests and run them on the spot. A charter, a fixed timebox and notes give it structure.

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

## 1. An exploratory testing example with discount codes

The cart holds 200,000 and the code takes off 50,000. The tester applies it in the first tab and the total drops to 150,000. In a second tab that was already open, they apply the same code again, and the cart shows 100,000.

The scripted test cases don't cover this. The tester thought of it after noticing that the cart doesn't refresh between tabs: what one step shows suggests the next.

## 2. Charter, notes and debrief

Before clicking anything, the tester writes a charter: "explore discount codes to find ways to over-discount". If a misaligned label turns up, they note it and move on.

Sessions usually last 60–90 minutes. Along the way, write down what you tried, the bugs you saw and the questions still open. When time is up, go over it with the PO. Once the two-tab bug is fixed, it should become an automated regression test.

## 3. Choose features and test data

Start with new features that have a thin spec and areas that just had many bugs, especially before a release. When ideas run out, try:

- Extreme data: very long strings, emoji, negative numbers.
- Interruptions: losing the network, pressing Back, two tabs editing at once.
- Other roles: guest, locked user, admin.

## Follow-up questions

- **How do you report results?** Sessions run, bugs by severity, areas covered and areas not yet covered.
- **Can a newcomer do it?** Yes, if paired with someone who knows the business.
- **Trap:** Start without a charter or notes and at the end you can't say what was tested.
