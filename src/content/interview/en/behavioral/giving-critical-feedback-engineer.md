---
title: "How do you give critical feedback to a colleague, even when the mistake is serious?"
level: mid
access: pro
order: 50
tags: [feedback, communication, mentoring]
posts: [mentoring-cho-senior-engineer, code-review-bat-dong-va-review-mau]
related: [handling-technical-disagreement, mentoring-story-star, code-review-what-to-look-for]
---

## Short answer

Privately, early and specifically, using SBI: situation, observable behaviour, impact; then ask for their view and agree on a next step. I talk about behaviour and consequences, not the person. For a serious mistake in review, the comment states the problem, why it's serious and a way to fix it, and with a new hire I talk to them directly instead of leaving a long comment thread.

## Deep dive

### SBI
- **Situation**: "In Tuesday's demo…"
- **Behavior**: "…you merged the PR while CI was red…"
- **Impact**: "…staging was broken for two hours and QA couldn't test."
- Then: "What happened from your side?" and agree together on how to avoid it next time.

### Commenting on a new colleague's serious mistake
Weak: "Wrong, SQL injection."
Better: "This concatenates request input straight into the SQL string, so a user could inject `' OR 1=1 --` and read other people's data. Using a `PreparedStatement` or JPA parameters fixes it. Happy to pair for 15 minutes if useful." Mark it blocking, and message them privately so they're not blindsided.

### An AI-written PR the author can't explain
I don't merge it, and I turn it into a learning session: ask them to walk through each part, run the tests together, try edge cases. Agree on a team rule: use AI freely, but you must be able to explain every line you submit, because the author owns it.

### Sample answer (short STAR)
"A mid-level dev kept sending PRs without tests. I set up a 1:1, brought three concrete examples and two related incidents. They said they didn't know how to test the Kafka code. I paired with them on Testcontainers; two sprints later all their PRs had integration tests."

## Tips & follow-ups

- Follow-up: "What if they react badly?" → listen, acknowledge the feeling, return to facts; you don't have to resolve it in that meeting.
- Praise in public, critique in private.
- **Common misconception:** sandwich the critique between two compliments. People miss the main message; being direct and kind works better.
