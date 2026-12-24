---
status: hidden
title: "Production breaks while you work with a client: how do you break the news, keep them updated and close the incident with them?"
level: senior
access: pro
order: 740
subtopic: ops-stories
tags: [incident, communication, stakeholder, on-call]
posts: [xu-ly-su-co-va-postmortem]
related: [incident-response-first-15-minutes, blameless-postmortem-action-items]
quiz:
  question: "Production is down and you don't know the cause yet. The client asks what is happening. How do you answer?"
  options:
    - "Say nothing until you find the root cause, to avoid giving wrong news"
    - "Share the impact, what you are doing and the next update time, even without a cause"
    - "Say the cloud provider caused it so the client worries less"
    - "Send detailed error logs so the client can judge the severity"
  answer: 1
  why: "The client needs the impact and when the next news comes, not the cause right away. Silence loses trust; guessing or blaming is worse when it turns out wrong."
  wrong:
    - "Silence lets the client assume the worst and lose trust. They need the impact, not the cause yet."
    - "Saying that without knowing the cause is a guess and a blame shift. If wrong, it costs more trust than the outage."
    - "The client cannot read logs and it is not their job to assess. Logs can also leak internal data."
---

## Short answer

Tell them **early**, even before you know the cause: **impact, what you are doing, next update time**. Keep a **fixed update rhythm** and close with a short **incident report**.

```mermaid
flowchart TD
  A["Incident detected"] --> B["Tell client within 15 min"]
  B --> C["Update every 30 min"]
  C --> D["Announce recovery"]
  D --> E["Incident report in 1–2 days"]
```

**3 points to say:**

1. Tell early; don't wait for the cause.
2. Fixed update rhythm, one contact.
3. Close with a report that has actions.

## 1. What goes in the first message?

Like a delayed flight: passengers need to know how long and when the next announcement comes, not which part broke.

- **Impact**: which feature, who is affected, since when.
- **What you are doing**: for example, rolling back.
- **Next update time**, and keep it.

The internal technical handling is in [the first 15 minutes of an incident](https://steelreed.com/en/interview/behavioral/incident-response-first-15-minutes/).

## 2. What does a sample answer sound like?

> **S**: the client's website went down during business hours. **T**: I was the technical contact for the client. **A**: within minutes I messaged them: "the site is down, we've narrowed it to the server, next update at 10:30"; a colleague restored service while I kept the update rhythm. **R**: service was back that morning; the next day I sent a report with prevention steps, and the client agreed to add early alerts.

## 3. What goes in the client incident report?

A timeline (detected, restored), the cause in plain words, and prevention actions, each with an owner and a date.

## Follow-up questions

- **Was it your fault?** Own it directly, with what you will do; dodging loses more trust than the bug.
- **The client keeps calling?** One contact answers so the people fixing it aren't interrupted.
- **Trap:** staying silent until it's fixed, or promising a recovery time before you know the cause.
