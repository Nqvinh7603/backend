---
title: "How do you give critical feedback to a colleague, even when the mistake is serious?"
level: mid
access: pro
order: 610
subtopic: people
tier: extended
tags: [feedback, communication, mentoring]
posts: [mentoring-cho-senior-engineer, code-review-bat-dong-va-review-mau]
related: [handling-technical-disagreement, mentoring-story-star, code-review-what-to-look-for]
quiz:
  question: "A colleague keeps merging code without tests, causing production bugs. How does the page say to give feedback?"
  options:
    - "Raise it at standup so the whole team learns"
    - "Go straight to the manager to handle it"
    - "Say in general terms that they need to be more careful"
    - "Talk privately and early using SBI, then ask their view"
  answer: 3
  why: "Give feedback privately, early and specifically with SBI (situation, behavior, impact), then ask for their view. Raising it at standup is public criticism; vague advice names no behavior to change."
  wrong:
    - "Criticizing in front of the team embarrasses them and makes them defensive, so the behavior is harder to change."
    - "Skipping the direct talk costs trust. Go to the manager only after private feedback changed nothing."
    - "Being more careful does not name the behavior to change, here merging without tests, or its impact."
---

## Short answer

Give feedback **privately, early and specifically** using **SBI**: situation, observed behaviour, impact; then ask for their view. Talk about **behaviour**, not the person.

```mermaid
flowchart TD
  S["Situation: Tuesday demo"] --> B["Behavior: merged with red CI"]
  B --> I["Impact: staging down 2 hours"]
  I --> Q["Ask: what's your view?"]
  Q --> A["Agree how to avoid it"]
```

**3 points to say:**

1. Private and early.
2. SBI: situation, behaviour, impact.
3. Ask their view, then agree.

## 1. Why private and early?

Like a doctor sharing test results: privately, as soon as they're in, with the exact figures, not "you live unhealthily". Feedback in front of the team makes people defensive; wait too long and both of you forget the details.

## 2. How do you use SBI?

Sample line: "At Tuesday's demo (**situation**), the payment PR was merged while CI was still red (**behaviour**), so staging was down for 2 hours and QA had to wait (**impact**). How do you see it?"

- State **observable** behaviour, don't guess intent ("you're careless").
- State the real impact, with numbers if possible.

## 3. What happens after?

- **Listen**: there may be a reason (deadline pressure, flaky CI).
- **Agree on concrete actions**: block merging on red CI, pair on reviews for a week.
- **Follow up** in 1–2 weeks; acknowledge progress. Only escalate to the manager if it keeps recurring.

## Follow-up questions

- **The person is more senior than you?** Still SBI, focused on project impact; ask more than you assert.
- **They react angrily?** Pause and agree to continue when both are calm.
- **Trap:** raising it at stand-up "so the team learns", or a vague "be more careful".
