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

Tell it with STAR: what trouble the manual script caused, how you moved one environment at a time, and what result you measured.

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

## 1. Describe the problem with manual deploy scripts

Production needs an urgent fix while the script's owner is on leave, and the script only runs on that person's laptop, with the tool versions installed there. Someone else borrows it, misses one step and it breaks. Nobody is sure which commit production is on either, because the script leaves no history.

Open your story with a problem that concrete, taken from your own team.

## 2. Move to CI/CD one environment at a time

Move the old script into a pipeline as it is and run it for dev only. Keep the old way alongside, so you can go back the moment the pipeline misbehaves. Once dev is steady, do UAT, and leave production for last, behind a manual approval.

To get the team on board, bring up one failed deploy and the hours it cost. That persuades better than presenting a new tool.

## 3. A sample answer: from manual scripts to CI/CD

> The project had dev, UAT and production on VPSs, deployed by a script from a laptop, and I was asked to make deploys repeatable. I moved the script into GitHub Actions for dev, ran it alongside the old way for a week, then did UAT. Production got a manual approval and images tagged by commit. After that anyone on the team could deploy, and rollback meant rerunning the previous version. On the next project I shipped 60+ releases through GitLab CI to AWS.

## Follow-up questions

- **Did anyone push back?** Yes; I kept the old script as a fallback until the pipeline had run cleanly many times.
- **Where do secrets live?** In the CI's secret variables, never in the repo or on a laptop.
- **Trap:** Getting lost in YAML and runners and forgetting to say how bad it was before. The listener won't see why the work was worth doing.
