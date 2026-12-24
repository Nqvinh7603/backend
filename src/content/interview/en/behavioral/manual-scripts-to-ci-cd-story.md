---
status: hidden
title: "Tell me about moving a team from manual deploy scripts to CI/CD: what were the steps, and how did you get the team on board?"
level: mid
access: pro
order: 710
subtopic: ops-stories
tags: [ci-cd, behavioral, deployment, star]
posts: []
related: [biggest-technical-challenge-star, what-would-you-change-in-hindsight]
quiz:
  question: "The team deploys with a script run from a laptop. What is the lowest-risk way to move to CI/CD?"
  options:
    - "Rebuild all infrastructure on Kubernetes and switch the whole system at once"
    - "Stop all deploys for two weeks to build a complete pipeline first"
    - "Put the old script into a pipeline for dev first, run both side by side, then reach production"
    - "Keep the laptop script and only add a Slack notification after deploys"
  answer: 2
  why: "Going step by step, starting with a low-risk environment and keeping a way back, shows the benefit without blocking work. A big-bang switch or a deploy freeze both raise the risk."
  wrong:
    - "Changing infrastructure and deploy method at once means you cannot tell what broke, and there is no way back."
    - "Two weeks without deploys blocks even urgent fixes, and the team sees only the cost and no benefit yet."
    - "Deploys still depend on one laptop and one person. A Slack notification is not CI/CD."
---

## Short answer

Tell it with **STAR**: the problem with manual scripts, then move **step by step** (dev first, production last), always with a **way back**. End with a **number** and a lesson.

```mermaid
flowchart TD
  A["Script on a laptop"] --> B["Script inside a pipeline"]
  B --> C["Run for dev, UAT"]
  C --> D["Production: manual approval"]
  D --> E["Retire the old script"]
```

**3 points to say:**

1. The concrete problem with the old way.
2. Move one environment at a time, with a way back.
3. A measured result and a lesson.

## 1. Why are manual scripts a problem?

Like a house key only one person holds: when they are on leave, everyone is locked out.

- It runs only on one person's machine, with the right tool versions.
- No history: nobody knows which commit production runs.
- Skip one step and it breaks.

## 2. How do you get the team on board?

- Point to **one real failed deploy** and the time it cost; don't sell "new tech".
- Start small: the same old script, run in a pipeline, on dev first.

## 3. What does a sample answer sound like?

> **S**: the project had dev, UAT and production on VPSs, deployed by a script run from a laptop. **T**: I was asked to make deploys repeatable. **A**: I moved the script into GitHub Actions for dev, ran it alongside the old way for a week, then UAT; production got a manual approval and images tagged by commit. **R**: anyone on the team could deploy, and rollback meant rerunning the previous version. On the next project I shipped 60+ releases through GitLab CI to AWS.

## Follow-up questions

- **Did anyone push back?** Yes; I kept the old script as a fallback until the pipeline had run cleanly many times.
- **Where do secrets live?** In the CI's secret variables, never in the repo or on a laptop.
- **Trap:** talking only about tools (YAML, runners) without the original problem and a measured result.
