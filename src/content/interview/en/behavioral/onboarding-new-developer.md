---
title: "How do you onboard a new developer onto the team?"
level: mid
access: pro
order: 60
tags: [onboarding, mentoring]
posts: [mentoring-cho-senior-engineer]
related: [mentoring-story-star, giving-critical-feedback-engineer]
---

## Short answer

The goal is to get the newcomer delivering value on their own as soon as possible: a working environment on day one, a small PR in production in the first week, a dedicated buddy to ask, and a 30-60-90 day plan with clear signals. I measure onboarding by time to first PR and growing autonomy, not by how many documents they've read.

## Deep dive

### Plan
- **Day 1**: laptop, access, the app running locally with one command (Docker Compose / Testcontainers). If that takes more than a day, it's a team bug to fix.
- **Week 1**: a small pre-picked ticket (a bug fix, a new field) that goes through the full review, CI and deploy flow. A one-hour architecture overview.
- **30 days**: owns medium tickets within one module; shadows on-call.
- **60 days**: delivers a feature spanning several services; starts reviewing others' PRs.
- **90 days**: autonomous in an area, joins the on-call rotation.

### Support
- A buddy who isn't the manager; short daily check-ins in week one, then less often.
- Newcomers fix the onboarding docs when they find them wrong: they learn, and the docs improve for the next person.
- Pair on the hard parts (deploys, production debugging).

### Sample answer (short STAR)
"When the team took on two new hires, setup took three days. I rewrote the bootstrap with Docker Compose and pre-picked five 'good first issue' tickets. Both had PRs in production on day three, and later onboardings needed only half a day of setup."

## Tips & follow-ups

- Follow-up: "How do you know a newcomer is struggling?" → few questions, a first PR that drags on, silence in stand-up; ask proactively instead of waiting.
- Senior signal: adapt to experience (juniors need structure, seniors need context and decision rights).
- **Common misconception:** have newcomers read docs for the first two weeks. Learning through real work is faster and keeps motivation up.
