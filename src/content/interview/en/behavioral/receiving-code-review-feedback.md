---
title: "Your PR gets 15 comments and you disagree with some. How do you handle it?"
level: junior
access: pro
order: 320
subtopic: code-review
tags: [code-review, pull-request, feedback]
posts: [code-review-hieu-qua, code-review-bat-dong-va-review-mau]
related: [code-review-purpose-pr-preparation, code-review-what-to-look-for, handling-technical-disagreement]
quiz:
  question: "A reviewer suggests changing your error handling, and you think the current approach is better. What's the best response?"
  options:
    - "Reply with your reasons plus an example or test, and ask what risk they see"
    - "Resolve the comment and merge"
    - "Change it to move on, even without understanding why"
    - "Ask someone else to approve instead"
  answer: 0
  why: "Review is a technical conversation: give reasons and evidence and you either convince them or learn something you missed. Resolving it yourself or going around the reviewer breaks trust."
  wrong:
    - "Resolving it yourself dismisses the comment unanswered. The reviewer loses trust, and you may miss a real risk."
    - "Changing it without understanding teaches you nothing and may turn correct code into wrong code."
    - "Going around the reviewer avoids the discussion. The disagreement remains and the team relationship suffers."
---

## Short answer

Answer every comment: fix it if you agree, ask if it's unclear, give reasons with evidence if you disagree. After two rounds, have a call.

```mermaid
flowchart TD
  C["A comment"] --> Q{"Understand and agree?"}
  Q -->|"agree"| F["Fix, note the commit"]
  Q -->|"unclear"| A["Ask"]
  Q -->|"disagree"| W["Reasons + test or numbers"]
  W -->|"over 2 rounds"| T["Quick call, record outcome"]
```

**3 points to say:**

1. Don't reply defensively.
2. No comment goes unanswered.
3. Repeated mistakes go into a checklist.

## 1. Read every comment, then fix serious issues first

Comment 2 asks for a better variable name. Comment 9 points out a query with no filter on the customer, so one person can see another's orders. Work from the top down and the most serious one sits waiting.

So read them all once, then start with bugs, security holes and missing tests. Fix names and formatting on the spot if it's quick; if not, open a ticket and note "next PR".

Push each group of fixes as its own commit and reply "fixed in `a1b2c3`".

## 2. Give evidence when you disagree with a comment

Say the reviewer wants `null` and you want an exception. "I think my way is better" gives them nothing to work with. Offer something they can check, then ask what worries them:

> "I throw here because returning `null` makes the caller fail with a `NullPointerException` on some other line, which is harder to trace. I added a test for this case. Is there a risk you still see?"

A test, a benchmark or the official docs all work. Sometimes they know about a caller you haven't seen, and then changing your mind is perfectly fine.

If two rounds don't settle it, take ten minutes on a call and write the outcome in the PR. Still open? Bring in a third person or follow the team's rule. Don't click resolve yourself.

## Follow-up questions

- **Who resolves a thread?** Usually the person who commented, unless the team agrees otherwise.
- **Told about the same mistake repeatedly?** Add it to your self-review checklist, or propose a lint rule so a machine catches it.
- **Trap:** Accepting everything to get approved faster. If you don't know why you changed it, you'll repeat it in the next PR, and you may turn correct code into wrong code.
