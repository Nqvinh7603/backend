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
  question: "A colleague keeps merging code without tests, causing production bugs. How should you give feedback?"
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

Talk privately and soon, using SBI: the situation, the behavior you observed, its impact. Then ask how they see it and agree on how to avoid a repeat.

```mermaid
flowchart TD
  S["Situation: Tuesday demo"] --> B["Behavior: merged with red CI"]
  B --> I["Impact: staging down 2 hours"]
  I --> Q["Ask: what's your view?"]
  Q --> A["Agree how to avoid it"]
```

**3 points to say:**

1. In private, within a day or two.
2. Name the behavior, don't judge the person.
3. Agree on an action and a check-in date.

## 1. Give the feedback privately and soon after the event

On Tuesday afternoon the payment PR was merged while CI was red, and staging was down for 2 hours in the middle of the demo. Raise it at standup the next morning and the person who merged will be busy defending themselves in front of the team. Message them privately and find 15 minutes within a day or two. After two weeks you will both have forgotten the details.

## 2. What SBI feedback sounds like

"At Tuesday's demo, the payment PR was merged while CI was still red, so staging was down for 2 hours and QA had to wait. How do you see it?"

In order, that gives the Situation, the Behavior and the Impact, and each one can be checked. "You're careless" is a remark about character, so all the listener can do is argue. The more serious the mistake, the more you should stick to events and numbers.

## 3. Agree on an action and check in after 1–2 weeks

Hear their reasons first. They may have been under deadline pressure, or CI may fail at random so often that everyone ignores it. In that case, fix the flaky tests and block merging on red CI.

Check in after 1–2 weeks, and tell them if things have improved. Go to the manager only if it keeps happening after you've raised it privately.

## Follow-up questions

- **What if they are more senior than you?** Still use SBI, talk about the impact on the project, and ask more than you assert.
- **What if they react angrily?** Pause and agree to continue once you are both calm.
- **Trap:** Saying only "be more careful next time". They can't tell what to change, so next week they merge on red CI again.
