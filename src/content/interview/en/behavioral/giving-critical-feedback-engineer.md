---
title: "How do you give critical feedback to a colleague, even when the mistake is serious?"
level: mid
access: pro
order: 610
subtopic: people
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
---

## Short answer

Give feedback **privately, early and specifically** using **SBI**: situation, observed behavior, impact; then ask for their view and agree on next steps. Talk about **behavior and consequences**, not the person.

```mermaid
flowchart TD
  S["Situation: Tuesday demo"] --> B["Behavior: merged with red CI"]
  B --> I["Impact: staging down 2 hours"]
  I --> Q["Ask: what's your view?"]
  Q --> A["Agree how to avoid it"]
```

**3 points to say:**

1. **Private, early, specific**; praise in public, criticize in private.
2. **SBI**: situation, behavior, impact, then **ask for their view**; talk about behavior, not the person.
3. For a serious bug: comment with **the issue, why it matters, the fix, an offer to help**, and message them first; AI-written code still has to be **explainable by its author**.

## 1. What is SBI?

- **Situation**: "In Tuesday's demo…"
- **Behavior**: "…you merged the PR while CI was red…"
- **Impact**: "…staging was broken for two hours and QA couldn't test."

Then ask: "What do you think happened?" and agree together on how to avoid it next time.

## 2. A comment on a newcomer's serious bug?

| Weak | Strong |
|---|---|
| "Wrong, SQL injection." | "This concatenates request input into SQL, so a user can inject `' OR 1=1 --` and read other people's data. A `PreparedStatement` or JPA parameters fixes it. Happy to pair for 15 minutes." |

- Label it **blocking**.
- **Message them privately** first so they aren't caught off guard.

## 3. An AI-written PR the author can't explain?

- **Don't merge**; turn it into a learning session: ask them to walk through each part, run the tests together, try edge cases.
- Team rule: use AI freely, but **the author must be able to explain every line**, because the author owns it.

## 4. Sample story (short STAR)

> "A mid-level engineer kept sending PRs without tests. I set up a 1:1 with three concrete examples and two related incidents. He said he didn't know how to test the Kafka calls. We paired one session on Testcontainers; two sprints later all his PRs had integration tests."

## Follow-up questions

- **What if they react badly?** Listen, acknowledge the emotion, return to the facts; you don't have to settle it in that meeting.
- **Feedback for someone more senior?** Still SBI, but ask more than assert, and pick a private moment.
- **Trap:** "Sandwich the feedback between two compliments." The main message gets lost; direct and kind works better.

::::deep[Why talk about behaviour, not character]
"You're careless" judges the person: the listener can only get defensive. "You merged with CI red and staging was down for two hours" is a fact: the listener can agree, explain the context and fix it with you. Behaviour can change; character can't, so feedback tied to behaviour is what leads to a concrete next step.
::::
