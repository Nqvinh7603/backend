---
title: "What is a blameless postmortem? What makes a good action item?"
level: mid
access: pro
order: 100
tags: [postmortem, incident, on-call]
posts: [xu-ly-su-co-va-postmortem]
related: [incident-response-first-15-minutes, estimating-feature-work]
---

## Short answer

Blameless means the postmortem looks for how the system and process allowed the failure, not for someone to blame. The reason: if people get blamed they hide information, and next time someone else makes exactly the same mistake. A good action item is specific, owned, dated and verifiable, and prefers changes that make the failure impossible or detected sooner over "be more careful".

## Deep dive

### Postmortem structure
- Summary and impact (how many users, how long, money or SLO burned).
- Minute-by-minute timeline: detection, response, mitigation.
- Root cause and contributing factors (usually more than one).
- What went well, where we got lucky.
- Action items.

Ask "why did the system let a delete command run in production without confirmation?" rather than "why did A run that command?".

### Action items
| Weak | Good |
|---|---|
| "Be more careful when deploying" | "Add a 5% canary with automatic rollback when 5xx > 1%, owner: B, due 15 Dec" |
| "Improve monitoring" | "Alert when Hikari pending > 0 for 2 minutes, with a runbook link" |
| "Review migrations carefully" | "CI blocks migrations that lock large tables (checked with squawk/pg-lint)" |

Priority order: eliminate the failure mode → detect it earlier → reduce blast radius → recover faster → docs and training. Track the completion rate of action items; a postmortem whose action items nobody finishes is wasted.

### On-call gets paged too often
Audit alerts over 2–4 weeks: which ones led to real action? Delete or downgrade alerts that need no immediate action; alert on user-facing symptoms (SLOs, error-budget burn rate) instead of causes (CPU 80%); every alert needs a runbook; fix the root causes of recurring alerts and set a target, e.g. fewer than 2 out-of-hours pages per week.

## Tips & follow-ups

- Sample phrasing: "I wrote the postmortem for an outage I caused, and the main action item was a CI check that prevents it, not 'I'll be more careful'."
- Follow-up: "Does blameless mean nobody is accountable?" → accountability means fixing the system; it doesn't excuse deliberate misconduct.
- **Common misconception:** there is a single root cause. Real incidents are usually a chain of several factors at once.
