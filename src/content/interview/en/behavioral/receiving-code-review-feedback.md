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

Comments are about **the code**, not you. Answer **every comment**: fix it, give **reasons with evidence**, or ask a question. If it goes back and forth more than twice, **have a quick call** and write the outcome in the PR.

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

## 1. How do you handle 15 comments?

Like getting a marked paper back: read it all, sort it, then fix the heaviest items first.

- **Blocking** (bugs, security, missing tests): fix first.
- **Suggestions, nits** (naming, formatting): fix if cheap, or note "next PR" with a ticket.
- Push separate fix commits and reply "fixed in `a1b2c3`" so the reviewer can recheck quickly.

## 2. When you disagree

- Give reasons with data: a test, a benchmark, the official docs.
- Ask what worries the reviewer: they often see a risk you missed.
- Still stuck? Ask a third person or follow the team's rule; don't resolve it yourself.

## Follow-up questions

- **Who resolves a thread?** Usually the commenter, unless the team agrees otherwise.
- **Told about the same mistake repeatedly?** Add it to your self-review checklist, or propose a lint rule so a machine catches it.
- **Trap:** "Accept every comment to get approved faster." Fixing without understanding means repeating it next time, sometimes making it worse.
