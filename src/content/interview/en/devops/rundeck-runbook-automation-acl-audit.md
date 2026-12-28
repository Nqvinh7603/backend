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

Rundeck turns ops tasks (restarts, log cleanup, playbooks) into jobs with a button. Compared with a plain script, it adds self-service, ACLs and audit.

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

## 1. A Rundeck job that restarts one host at a time

The developer meant to restart one `order-api` host. But the job took a free-text host name, ran in parallel and checked no health, so typing `order-*` took all 6 hosts down at once. The fixed job picks the environment from a list and goes one host at a time, moving on only when the current host is ready:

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
      - exec: curl -fsS --retry 30 --retry-delay 2 --retry-connrefused localhost:8080/actuator/health/readiness
```

`curl` has to retry because `systemctl restart` usually returns before Spring Boot opens its port.

## 2. Job permissions with ACLs and run history

The `dev` group can run the restart job but not edit it; `ops` can edit. SSH keys live in Key Storage, out of sight of whoever runs the job. Each run stores the user, time, options and output; send that history to central logging. Export the job definitions as YAML and keep them in Git.

## Follow-up questions

- **How do Rundeck and Ansible split the work?** Ansible handles what happens on the host, Rundeck handles who pressed the button and when. A Rundeck job calls a playbook.
- **When would you pick AWX?** When nearly everything the team does is already a playbook.
- **Trap:** A job that only calls `ssh` with a long script and checks nothing still shows green when the app fails to start. See [Ansible across environments](https://steelreed.com/en/interview/devops/ansible-inventory-roles-handlers-vault/).
