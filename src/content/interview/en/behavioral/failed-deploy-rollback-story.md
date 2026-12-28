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

Tell a real failure with STAR: how you detected it, how long the rollback took, and which change stops it recurring.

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

## 1. A sample answer: rollback with blue-green

This sample shows the length and the order. The story itself has to be yours:

> I was on duty for a release to a VPS running Docker Compose and Nginx. Within minutes the health check and the logs both showed 5xx. Thanks to blue-green the old version was still running, so I pointed Nginx back at it, watched the 5xx stop and told the client we were restored. Then I looked for the cause: the app was missing a new environment variable. The outage lasted a few minutes. I added a required-variables check to the pipeline, before traffic switches.

STAR is situation, task, action, result. Follow that order and leave the labels unsaid.

## 2. Pick a failed deploy you handled yourself

Choose one with real impact, such as error pages or users who couldn't log in. The interviewer will ask who saw it first, which command you ran and how you knew it was fixed. With a story you only heard about, you can't answer those. Look up how many minutes the rollback took, because that question is almost certain.

## 3. Change the process so it doesn't recur

Best if it's something that runs in the pipeline. "We'll be more careful" doesn't count.

| Cause | Blocked by |
|---|---|
| Missing config | Required-variable check in the pipeline |
| Migration breaks old version | Backward-compatible migrations |
| Bug only shows in production | Smoke test after deploy |

## Follow-up questions

- **What if you can't roll back?** With an irreversible migration, fix forward (hotfix) or turn the feature off with a feature flag.
- **Did you tell the client?** Yes, briefly: impact, when it was restored, what you will do.
- **Trap:** Open with who wrote the bad code and blame is all the listener remembers, however well you handled the rest.
