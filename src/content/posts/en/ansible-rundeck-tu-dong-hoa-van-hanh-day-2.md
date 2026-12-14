---
title: "Ansible + Rundeck: automating day-2 operations with an audit trail"
description: "Turn repeated ops work (OS patching, service restarts, log cleanup) into idempotent Ansible playbooks and Rundeck jobs with a button, options, ACLs and run history. Rolling through small batches of hosts, health checks after every step, and who may press what."
date: 2026-12-17
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
coverIcon: "si:ansible"
tags: [ansible, rundeck, automation, runbook, linux, operations]
---

:::summary
```mermaid
flowchart LR
  U["On-call or a developer<br/>runs a job, picks options"] --> R["Rundeck: ACLs,<br/>Key Storage, schedule"]
  R --> A["ansible-playbook<br/>serial, health checks"]
  A --> S["Servers<br/>Linux, Windows"]
  R --> H["Run history:<br/>who, when, output"]
```

- **Ansible** handles "what happens on the host": idempotent, safe to rerun.
- **Rundeck** handles "who pressed it, when, and the record": jobs with options, ACLs, schedules, history.
- Every job **rolls** through small batches and **checks health** before the next batch.
- Automate these three first: **OS patching**, **service restarts**, **log and disk cleanup**.

**Read on if:** your team still SSHes into servers by hand for the same chores every week.
:::

## 1. The problem

Day 2 is everything after the system is live: security patches, restarts when the app hangs, full disks, certificate rotation. Doing it by hand over SSH has three problems:

- **Wrong commands**: the wrong host, the wrong environment.
- **People dependency**: one person knows how; when they're away the team waits.
- **No trace**: an incident happens and nobody knows who ran what yesterday.

## 2. Splitting the work: Ansible and Rundeck

| | Ansible | Rundeck |
| --- | --- | --- |
| Answers | what state must the host be in? | who may run it, when, with which options? |
| Stored in | Git (playbooks, roles, inventories) | job definitions (exported as YAML into Git) |
| Security | Ansible Vault for variables | ACLs per group, Key Storage for SSH keys |
| Trace | output at run time | history of every run, shipped to central logging |

Playbooks don't depend on Rundeck: they run from a laptop or CI. Rundeck is just a "controlled button" wrapped around them.

## 3. The first three playbooks

### Patching the OS in batches

```yaml
- hosts: "{{ target }}"
  serial: "25%"
  max_fail_percentage: 0
  become: true
  tasks:
    - name: Drain from the load balancer
      ansible.builtin.uri: { url: "http://{{ lb }}/drain/{{ inventory_hostname }}", method: POST }
      delegate_to: localhost
    - ansible.builtin.apt: { upgrade: dist, update_cache: true }
    - ansible.builtin.stat: { path: /var/run/reboot-required }
      register: reboot_flag
    - ansible.builtin.reboot:
      when: reboot_flag.stat.exists
    - name: Wait for the app
      ansible.builtin.uri: { url: "http://{{ inventory_hostname }}:8080/actuator/health/readiness" }
      register: health
      until: health.status == 200
      retries: 30
      delay: 5
    - name: Back into the load balancer
      ansible.builtin.uri: { url: "http://{{ lb }}/enable/{{ inventory_hostname }}", method: POST }
      delegate_to: localhost
```

`serial: 25%` + `max_fail_percentage: 0`: if the first batch fails it stops, and three quarters of the hosts keep serving. It reboots only when the patch asks for it: Ubuntu and Debian create `/var/run/reboot-required`.

### Restarting a service with a check

A restart without a health check can leave a green job and a dead app. The last step always calls readiness, as above.

### Cleaning logs and disk

Use modules instead of `rm -rf`: `ansible.builtin.find` with `age: 14d`, then `file: state=absent`, plus `journalctl --vacuum-size`. Run `--check --diff` first to see what would be deleted.

Roles, handlers and Vault in detail: [structuring an Ansible repo across environments](https://steelreed.com/en/interview/devops/ansible-inventory-roles-handlers-vault/).

## 4. Wrapping it in Rundeck

Each playbook becomes a job; users only pick options:

- **Options**: `env` (staging, prod), `target` (an inventory group), no free text.
- **ACLs**: developers can run restarts in staging and prod; OS patching and disk cleanup in prod are ops-only.
- **Key Storage**: SSH keys and the Vault password live in Rundeck; whoever runs the job never sees them.
- **Schedules**: OS patching Tuesday night in staging, Thursday night in prod; log cleanup nightly.
- **Notifications**: success or failure goes to the team chat channel, with a link to the output.

Compared with cron and AWX: [what Rundeck is for](https://steelreed.com/en/interview/devops/rundeck-runbook-automation-acl-audit/).

## 5. Audit

Audit is more than "we have logs". During an incident you must answer three questions:

- **Who** ran which job, at what time, with which options? Rundeck stores it; ship it to Loki or Elasticsearch to keep it long and searchable.
- **What changed** on the hosts? Ansible output marks each task `changed`; keep the output with the job history.
- **Who edited the job?** Export job definitions to YAML, keep them in Git, change them through review like code.

## 6. Scenario: hand patching, one host never comes back

- **Symptom:** Monday morning, one host in the web cluster isn't serving. The cluster still works, just slower. Nobody knows what happened to it or when.
- **Cause:** over the weekend someone logged in over SSH to patch 10 hosts, rebooted the last one and left; its service never came back up. No health check, no record of who did what.
- **Fix:** move patching into a playbook with `serial`, a readiness check after each host, stop on failure; wrap it in a scheduled Rundeck job that notifies the team channel.
- **What to say:** "Repeated ops work becomes a job: it runs in batches, checks itself and leaves a trace."

## 7. Exercises

### Exercise 1: Developers need to restart the app

Developers want to restart `order-api` in prod themselves when it hangs, without waiting for DevOps. How do you design the job safely?

::::deep[Solution to Exercise 1]
A Rundeck job `restart-order-api` calls a playbook with `serial: 1`: drain one host from the load balancer, restart, wait for readiness 200, put it back, then move to the next host. The only option is `env` (picked from a list). ACL: the dev group can run it but not edit it. Every run notifies the team channel and is kept in history. Keep the default of no concurrent runs (Allow multiple executions = No) so restarts never overlap.
::::

## Summary

- Ansible keeps idempotent logic in Git; Rundeck adds the button, options, ACLs, schedules and history.
- Every job rolls through small batches and checks health after each host.
- OS patching, service restarts and log cleanup are the first three to automate.
- Audit covers who ran it, what changed and who edited the job; ship history to central logging and job definitions to Git.

Related interview questions: [Rundeck: runbooks, ACLs, audit](https://steelreed.com/en/interview/devops/rundeck-runbook-automation-acl-audit/) · [Ansible: inventories, roles, handlers, Vault](https://steelreed.com/en/interview/devops/ansible-inventory-roles-handlers-vault/) · [Ansible basics and idempotency](https://steelreed.com/en/interview/devops/ansible-playbook-idempotency-vs-terraform/) · [running Windows Server](https://steelreed.com/en/interview/devops/windows-server-services-iis-powershell-remoting/) · [disk full of logs](https://steelreed.com/en/interview/devops/log-disk-full-journald-logrotate-docker/).

## Useful phrases for interviews

- "Ansible owns the desired state; Rundeck owns who can trigger it and the audit trail."
- "Every job rolls through 25% of hosts and stops on the first failure."
- "A job isn't green until the health check passes."
- "Developers restart their own services through a self-service job, without SSH."
- "Job definitions live in Git and change through review like code."
