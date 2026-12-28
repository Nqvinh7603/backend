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

Over the weekend someone on the team SSHed in to patch the operating system on 10 web servers, rebooted the last one, closed the laptop and went to bed. On Monday morning the cluster still answered, just slower than usual. It took a while to notice that one machine was serving nothing: the server was up, the app on it wasn't. Nobody could say how long it had been like that.

Patching, restarting a stuck app, clearing a full disk and rotating certificates are the jobs that keep coming back once a system is live. Operations people call them day-2 work. They become routine, so few people write the steps down or check the last one.

## An Ansible playbook that patches servers in batches

Here is all of that patching work written in Ansible:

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

`serial: "25%"` splits 10 hosts into batches of two. `max_fail_percentage: 0` means a single broken host stops the run, and the hosts that haven't been reached keep working as before. Each host leaves the load balancer, gets patched, reboots if it has to, waits until the app returns 200, and only then takes traffic again. The `/drain` and `/enable` URLs are examples; your load balancer has its own way. The file `/var/run/reboot-required` exists on Ubuntu and Debian. On the RedHat family you ask with `needs-restarting -r`.

The part people leave out is the wait on `/readiness`. Without it the job turns green while the app is dead, and because it is green, nobody goes to look. A restart playbook needs exactly the same step.

The third job worth moving early is log cleanup. Find files older than 14 days with `ansible.builtin.find` and delete them with `ansible.builtin.file` and `state: absent`, not with `rm -rf`. With modules, the first run can use `--check --diff`, which tells you what would change without touching the machine. For why logs fill disks in the first place, see [this question](https://steelreed.com/en/interview/devops/log-disk-full-journald-logrotate-docker/).

When a second run leaves the same result, the playbook is called [idempotent](https://steelreed.com/en/interview/devops/ansible-playbook-idempotency-vs-terraform/). That is what lets you start again from the top when the network drops halfway. Once you have more than a few playbooks, read about [splitting them into roles and hiding passwords with Vault](https://steelreed.com/en/interview/devops/ansible-inventory-roles-handlers-vault/).

## Controlling who can run playbooks with Rundeck

So far the playbook runs from the laptop of anyone who holds an SSH key to production. If you want developers to restart their own app, you would have to give them that key. Rundeck holds the key and runs the playbook for them, so you don't have to hand it out.

```mermaid
flowchart LR
  U["On-call or a developer<br/>runs a job, picks options"] --> R["Rundeck: ACLs,<br/>Key Storage, schedule"]
  R --> A["ansible-playbook<br/>serial, health checks"]
  A --> S["Servers<br/>Linux, Windows"]
  R --> H["Run history:<br/>who, when, output"]
```

Each playbook becomes a job. The person running it picks `env` and `target` from a list and can't type freely, because a mistyped host name is the easiest mistake to make by hand. SSH keys and the Vault password live in Rundeck's Key Storage, out of sight.

Permissions follow the danger. Developers may restart the app in staging and in prod. Patching and disk cleanup in prod stay with the operations group. For the schedule I would patch staging on Tuesday night and prod on Thursday night, which leaves two days to see whether a patch causes trouble. Success or failure, the job posts to the team's chat channel.

The price is one more server to look after, and this one holds the keys to all the others. A team of two or three with a few playbooks can run them from CI. The [comparison with cron and AWX](https://steelreed.com/en/interview/devops/rundeck-runbook-automation-acl-audit/) goes further into this.

## Using Rundeck job history as an audit trail

Rundeck already records who ran which job, at what time and with which options. Ansible's output marks the tasks that `changed`, so you can see what was altered on the machine. Send both to Loki or Elasticsearch and you can still find them months later.

One gap remains. The job itself can be edited in the web interface, and the run history won't tell you that it differs from last week's. Export the job definitions to YAML, keep them in Git, and change them through review like code.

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
