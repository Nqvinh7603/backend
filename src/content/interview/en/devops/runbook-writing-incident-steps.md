---
title: "What is a runbook, and how does it differ from a playbook? How do you write one that works for whoever is on call at 3 a.m.?"
level: junior
order: 820
subtopic: sre
access: pro
tags: [runbook, incident, operations, on-call]
posts: [xu-ly-su-co-va-postmortem]
related: [small-team-alerting-uptime-on-call, rundeck-runbook-automation-acl-audit, linux-server-troubleshooting-disk-cpu-port]
quiz:
  question: "Which runbook line helps the person on call most?"
  options:
    - "\"Check the server and fix it if needed\""
    - "\"Run `df -h /`. If Use% is above 90 go to step 3, otherwise go to step 5\""
    - "\"Ask the previous owner, they know how\""
    - "\"Restart every service and see if it helps\""
  answer: 1
  why: "A good step has a command to copy, an expected result and where to go next, so nobody guesses. Restarting everything can make the incident worse and destroy evidence."
  wrong:
    - "It does not say which command to run, what counts as abnormal, or how to fix it. The on-call person has to guess it all."
    - "At 3 a.m. that person may not pick up, or may have left the company. A runbook has to be enough by itself."
    - "Restarting everything can make the incident worse and wipe the evidence, and you still do not know the cause."
---

## Short answer

A **runbook** lists the steps for a task with a known outcome. A **playbook** guides the investigation when the cause is unknown. Write it so someone who has never done the task can follow it.

```mermaid
flowchart LR
  A["Alert"] --> P["Playbook: find the cause"]
  P --> R["Runbook: fix step by step"]
  R --> V["Verify"]
  V -->|"not fixed"| E["Call the next person"]
```

**3 points to say:**

1. Each step: a command and its expected result.
2. A way back, and someone to call.
3. Rehearse it; fix it after every use.

## 1. What goes into a runbook?

Like a recipe: the ingredients, a clear order, and how to tell when it's done.

```text
Name: Web server disk / above 90%
Use when: alert DiskUsageHigh
Needs: Session Manager access, sudo
Step 1: df -h /                        expect: Use% above 90
Step 2: sudo du -xh / | sort -h | tail  find the largest directory
Step 3: sudo journalctl --vacuum-size=500M   if the journal is large
Verify: df -h / below 80%, home page returns 200
Not fixed: call second-level on-call after 15 minutes
Owner: infrastructure team. Last rehearsed: write the date
```

## 2. How do you keep it current?

- Keep it in Git and change it through pull requests.
- Put the runbook link in the alert itself.
- Have a newcomer try it on staging; fix the step where they get stuck.

## 3. When should you automate it?

When the steps are stable and repeated often. Move them into a script, Rundeck or SSM Automation; dangerous steps still need a human to confirm.

## Follow-up questions

- **Runbook or postmortem?** A runbook is used during the incident; a postmortem is written after it to prevent a repeat.
- **How do you document a command that deletes data?** A clear warning, a backup step before it, and how to go back.
- **Trap:** pasting passwords into a runbook. Write only where to get the secret.
