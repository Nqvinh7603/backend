---
status: hidden
title: "Tell me about a failed deploy: how did you detect it, roll back and stop it from happening again?"
level: mid
access: pro
order: 730
subtopic: ops-stories
tags: [deployment, rollback, behavioral, star]
posts: [xu-ly-su-co-va-postmortem]
related: [blameless-postmortem-action-items, memorable-bug-debugging-story]
quiz:
  question: "Telling a failed-deploy story, which part earns the interviewer's trust most?"
  options:
    - "You state that no deploy of yours has failed ever since"
    - "You describe in detail which teammate wrote the faulty code"
    - "You stress that you stayed up all night to fix the broken release"
    - "How it was detected, how long rollback took, and which change stops it recurring"
  answer: 3
  why: "The interviewer wants to see fast detection, a planned recovery and a process fix. Blaming, hardship stories or promising 'never again' prove none of that."
  wrong:
    - "Nobody deploys without ever failing. It sounds like exaggeration, or not watching closely enough to know."
    - "The interviewer hears blame. The question is about how you detected and recovered, not who wrote the bug."
    - "An all-nighter shows there was no fast rollback path. Effort does not replace process."
---

## Short answer

Tell a **real** failure with **STAR**: how you **detected** it, how long the **rollback** took, **which change** stops it recurring. Don't blame.

```mermaid
flowchart TD
  D["Deploy new version"] --> A["Detect: health check, 5xx"]
  A --> R["Roll back to previous"]
  R --> V["Check metrics recovered"]
  V --> F["Fix the process, add a test"]
```

**3 points to say:**

1. Detected by metrics, not by a customer.
2. Roll back first, find the cause later.
3. One concrete change so it doesn't recur.

## 1. Which story to pick?

Like telling about a flat tyre: the listener wants to know whether you had a spare and how you check tyres now.

- A failure with real impact (error pages, users couldn't log in).
- You were there while it was handled.
- The lesson became a concrete action.

## 2. What does a sample answer sound like?

> **S**: a new release went to production on a VPS (Docker Compose, Nginx); the app was missing a new environment variable, so API calls returned 500. **T**: I was on duty for that deploy. **A**: the health check and 5xx logs flagged it within minutes; thanks to blue-green, I pointed Nginx back at the old version still running, then told the client it was restored. **R**: the outage lasted a few minutes; I added a required-variables check to the pipeline before traffic switches.

## 3. What stops it recurring?

| Cause | Blocked by |
|---|---|
| Missing config | Required-variable check in the pipeline |
| Migration breaks old version | Backward-compatible migrations |
| Bug only shows in production | Smoke test after deploy |

## Follow-up questions

- **What if you can't roll back?** With an irreversible migration, fix forward (hotfix) or turn the feature off with a feature flag.
- **Did you tell the client?** Yes, briefly: impact, when it was restored, what you will do.
- **Trap:** telling a failure someone else caused, or a story whose lesson never became an action.
