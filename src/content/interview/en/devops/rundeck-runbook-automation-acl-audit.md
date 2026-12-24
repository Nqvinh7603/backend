---
title: "What is Rundeck for? How do runbook jobs, team self-service, ACLs and audit compare with cron or Ansible AWX?"
level: mid
order: 1540
subtopic: iac
access: pro
tags: [rundeck, automation, runbook, ansible, operations]
posts: [ansible-rundeck-tu-dong-hoa-van-hanh-day-2]
related: [ansible-inventory-roles-handlers-vault, ansible-playbook-idempotency-vs-terraform, cron-vs-systemd-timer, incident-response-first-15-minutes]
quiz:
  question: "Developers keep asking DevOps to SSH in and restart the app. You want them to do it without SSH, while knowing who did what and when. What do you pick?"
  options:
    - "Give developers sudo on every server"
    - "A cron job that restarts the app every hour"
    - "A Rundeck job with options picked from a list, an ACL for the dev group, and a history of every run"
    - "Send developers the script to run from their laptops"
  answer: 2
  why: "Rundeck turns an operation into a job with a button: users pick options and run it without SSH. ACLs limit who runs which job; every run stores the user, time, options and output."
  wrong:
    - "Sudo still requires SSH into the servers, and it lets developers do everything, not just restart."
    - "Hourly restarts interrupt the app for no reason, and an urgent restart still needs DevOps."
    - "A script on a laptop still needs SSH to the server, and nothing central records who ran it and when."
---

## Short answer

**Rundeck** turns ops tasks (restarts, log cleanup, playbooks) into **jobs with a button**. It adds three things plain scripts lack: **self-service**, **ACLs** and **audit**.

| | cron | Rundeck | Ansible AWX |
|---|---|---|---|
| Runs on a schedule | yes | yes | yes |
| A person runs it, picks options | no | yes | yes |
| ACLs, run history | no | yes | yes |
| Fits | periodic work on one host | all kinds of runbooks: scripts, SSH, playbooks | teams already doing everything in playbooks |

**3 points to say:**

1. Runbooks become jobs, less hand SSH.
2. ACLs per group and environment.
3. Every run leaves a trace.

## 1. Scenario: a restart job takes down the whole fleet

- **Symptom:** a developer runs the restart job for one host, and all 6 `order-api` hosts restart at once.
- **Cause:** the job accepts a free-text host name, someone typed `order-*`; no health check, all hosts in parallel.
- **Fix:** options picked from a list, one host at a time, a readiness check as the last step.
- **What to say:** "A self-service job must be harder to misuse than hand SSH."

```yaml
- name: restart-order-api
  options:
    - { name: env, values: [staging, prod], enforced: true, required: true }
  nodefilters:
    filter: "tags: order-api environment: ${option.env}"
    dispatch: { threadcount: 1, keepgoing: false }   # one host at a time, stop on failure
  sequence:
    commands:
      - exec: sudo systemctl restart order-api
      - exec: curl -fsS localhost:8080/actuator/health/readiness
```

## 2. ACLs and audit

- The `dev` group can run the restart job but not edit it; `ops` can edit.
- SSH keys live in **Key Storage**; whoever runs the job never sees them.
- Run history goes to central logging; job definitions are exported as YAML into Git.

## Follow-up questions

- **How do Rundeck and Ansible split the work?** Ansible does "what happens on the host", Rundeck does "who pressed it, when"; a Rundeck job calls a playbook.
- **When AWX?** When nearly everything is already a playbook.
- **Trap:** jobs that are just `ssh` plus a long script with no result check. See [Ansible across environments](https://steelreed.com/en/interview/devops/ansible-inventory-roles-handlers-vault/).
