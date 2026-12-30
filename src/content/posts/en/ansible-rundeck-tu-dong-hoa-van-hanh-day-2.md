---
title: "Ansible + Rundeck: automating day-2 operations with an audit trail"
description: "Ten servers patched by hand over a weekend, and on Monday one of them is dead and nobody knows since when. Turn that evening into an Ansible playbook that goes in batches and waits for the app, then put it behind a Rundeck button so you know who may run it and who did."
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
Ansible holds the work to be done on the machines, written so that running it again is safe. Rundeck holds who may press the button, when and with which options, and keeps a record of every run. Any job that touches production goes through small batches of hosts and waits for the app to come back before moving on.
:::

Over the weekend someone SSHed in to patch the operating system on 10 web servers, then went to bed. On Monday it turned out one server was up but its app wasn't, and nobody knew since when. Jobs that keep coming back on a live system, such as patching, restarting apps, clearing disks and rotating certificates, are called day-2 work.

## An Ansible playbook that patches servers in batches

**Patch in small batches, wait for a 200 from the app before a host takes traffic again, and stop when one host fails.**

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

| Line in the playbook | What it does |
| --- | --- |
| `serial: "25%"` | Splits 10 hosts into batches of two |
| `max_fail_percentage: 0` | One broken host stops the run; hosts not reached yet keep working |
| `/drain`, `/enable` | Only examples; your load balancer has its own way |
| `/var/run/reboot-required` | Ubuntu and Debian. On RedHat, use `needs-restarting -r` |

A restart playbook needs the wait on `/readiness` too. Without it the job turns green while the app is dead, and nobody goes to look.

When a second run leaves the same result, the playbook is [idempotent](https://steelreed.com/en/interview/devops/ansible-playbook-idempotency-vs-terraform/). If the network drops halfway, you can start again from the top.

Worth doing early:

- Clean up logs [before they fill the disk](https://steelreed.com/en/interview/devops/log-disk-full-journald-logrotate-docker/): find files older than 14 days with `ansible.builtin.find`, delete them with `ansible.builtin.file` and `state: absent`.
- Avoid `rm -rf`. Modules support a dry run with `--check --diff`, which lists the changes without touching the machine.
- With many playbooks, [split them into roles and hide passwords with Vault](https://steelreed.com/en/interview/devops/ansible-inventory-roles-handlers-vault/).

## Controlling who can run playbooks with Rundeck

**Rundeck holds the SSH key and runs the playbook for people, so developers can restart their app without a production key.**

```mermaid
flowchart LR
  U["On-call or a developer<br/>runs a job, picks options"] --> R["Rundeck: ACLs,<br/>Key Storage, schedule"]
  R --> A["ansible-playbook<br/>serial, health checks"]
  A --> S["Servers<br/>Linux, Windows"]
  R --> H["Run history:<br/>who, when, output"]
```

| Part | Setup |
| --- | --- |
| `env`, `target` | Picked from a list, because a mistyped host name is the easiest mistake |
| SSH keys, Vault password | In Key Storage, out of sight |
| Restarting the app | Developers may, in staging and prod |
| Patching and disk cleanup in prod | Operations group only |
| Patch schedule | Staging Tuesday night, prod Thursday night, leaving two days to spot a bad patch |
| Notifications | Success and failure both go to the team chat |

The price is one more server to run, and it holds the keys to all the others. A team of two or three with a few playbooks can use CI; see the [comparison with cron and AWX](https://steelreed.com/en/interview/devops/rundeck-runbook-automation-acl-audit/).

## Using Rundeck job history as an audit trail

**Run history shows who ran what, but not that the job itself was edited, so keep job definitions in Git.**

- Rundeck records who ran which job, when and with which options. Ansible's output marks tasks that `changed` the machine.
- Send both to Loki or Elasticsearch so you can still find them months later.
- Jobs can be edited in the web interface. Export the definitions to YAML and change them through review, like code.

## Exercises

### Exercise 1: Build a Rundeck job so developers can restart the app

Developers want to restart `order-api` in prod whenever it hangs, without calling whoever is on duty. How do you build a job you can hand over while keeping prod safe?

::::deep[Solution to Exercise 1]
One job, `restart-order-api`, calls a playbook with `serial: 1`: take a host out of the load balancer, restart, wait for readiness to return 200, put it back, then move to the next. The only option is `env`, picked from a list.

The developer group may run the job but not edit it. Every run posts to the team channel and stays in the history.

Keep the default that forbids two runs at once (Allow multiple executions = No). Otherwise two impatient people press the button together and two hosts leave the load balancer at the same time.
::::

## Useful phrases for interviews

- "Ansible owns the desired state; Rundeck owns who can trigger it and the audit trail."
- "Every job rolls through 25% of hosts and stops on the first failure."
- "A job isn't green until the health check passes."
- "Developers restart their own services through a self-service job, without SSH."
- "Job definitions live in Git and change through review like code."
