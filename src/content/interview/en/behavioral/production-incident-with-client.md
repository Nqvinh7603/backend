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

Tell them early, even without a cause: who is affected, what you are doing, when the next update comes. Close with a short report.

```mermaid
flowchart TD
  A["Incident detected"] --> B["Tell client within 15 min"]
  B --> C["Update every 30 min"]
  C --> D["Announce recovery"]
  D --> E["Incident report in 1–2 days"]
```

**3 points to say:**

1. Tell early; don't wait for the cause.
2. Updates on time, from one contact.
3. Close with a report that has actions.

## 1. Tell the client early, even without a cause

The client's site has been unreachable since 10:00. Five minutes in, the team has narrowed it to the server but doesn't know why yet. That is already enough to write:

> "The website has been down since 10:00 for all users. We've narrowed it to the server and are rolling back. Next update at 10:30."

After reading it, the client knows what to tell their own boss and when to expect news. The internal technical handling is in [the first 15 minutes of an incident](https://steelreed.com/en/interview/behavioral/incident-response-first-15-minutes/).

## 2. Send updates at the promised time

Still not fixed at 10:30? Write anyway, even if all you can say is that the rollback is done, the site isn't back, and the next update is at 11:00. Miss one promised update and the client starts calling the people doing the repair.

## 3. Send an incident report the next day

One page will do: a timeline from detection to recovery, the cause in plain words, and prevention work with an owner and a date for each item.

## 4. A sample answer

Pick an incident you were really part of:

> "The client's site went down during business hours and I was their technical contact. Within minutes I told them the impact and when they'd hear from me next. A colleague restored the service while I kept the updates going. It was back that morning; the next day I sent a report, and the client agreed to add early alerts."

## Follow-up questions

- **What if it was your side's fault?** Own it, along with what you will do. The talk gets much harder if the client finds out alone.
- **The client keeps calling?** Send every call to one contact, so the people fixing it aren't interrupted.
- **Trap:** Promising a recovery time before you know the cause. Miss it, and the client stops believing the later updates too.
