---
status: hidden
title: "What is Ansible: inventory, playbooks, idempotency, and how does it differ from Bash scripts or Terraform?"
level: mid
access: pro
order: 1520
subtopic: iac
tags: [ansible, configuration-management, terraform, automation]
posts: []
related: [aws-terraform-state-plan-apply, bash-script-safe-set-euo-pipefail, spring-boot-systemd-service]
quiz:
  question: "You run the same Ansible playbook a second time on a server where nothing changed. What is the expected result?"
  options:
    - "Every task reports `changed` because Ansible always reruns every command"
    - "The playbook fails because the user and packages already exist"
    - "Tasks report `ok`, `changed=0`: the host is already in the desired state"
    - "Ansible skips that server because it ran before, without checking"
  answer: 2
  why: "Ansible modules compare current state with the declared state and do nothing when they match (idempotent). A `shell` task cannot know that, so it reports `changed` every time."
  wrong:
    - "Modules compare state before acting and report `ok` when it matches. Only `shell` or `command` tasks report `changed` every time."
    - "Modules like `user` or `apt` see the declared thing already exists and skip it, so nothing fails."
    - "Ansible keeps no memory of earlier runs. Every run connects to the host and checks each task."
---

## Short answer

**Ansible** configures many servers over SSH with no agent installed. The **inventory** lists hosts; a **playbook** is YAML describing the **desired state** ("Java 25 installed, user app exists, service running"). Modules only act when a host drifts, so reruns are safe (**idempotent**).

| | Bash script | Ansible | Terraform |
|---|---|---|---|
| Does | runs commands in order | configures inside machines | creates infrastructure: VPC, EC2, RDS |
| Rerun | you write the checks | checks itself, `changed=0` | `plan` against state |
| Many hosts | write your own loop | inventory, runs in parallel | not its main job |

**3 points to say:**

1. Declare a state, not a sequence of commands.
2. No agent; it runs over SSH.
3. Terraform creates machines; Ansible configures them.

## 1. What does a playbook look like?

Like a hotel room checklist: "towels, water, lights work". Add whatever is missing, move on when all is there.

```yaml
- hosts: app_servers
  become: true
  tasks:
    - ansible.builtin.apt: { name: openjdk-25-jre-headless, state: present }
    - ansible.builtin.user: { name: app, system: true, shell: /usr/sbin/nologin }
    - ansible.builtin.template: { src: order-api.service.j2, dest: /etc/systemd/system/order-api.service }
      notify: restart app
  handlers:
    - name: restart app
      ansible.builtin.systemd_service: { name: order-api, state: restarted, daemon_reload: true }
```

## 2. Inventory and running it?

```ini
[app_servers]
app1.example.com
app2.example.com
```

`ansible-playbook -i inventory.ini site.yml --check --diff` shows what would change; drop `--check` to apply.

## 3. When do you not need Ansible?

- One host, a few commands: a safe Bash script is enough.
- Everything in containers on ECS or Kubernetes: config lives in images and manifests.
- Creating cloud resources: use [Terraform](https://steelreed.com/en/interview/devops/aws-terraform-state-plan-apply/).

## Follow-up questions

- **Secrets in playbooks?** `ansible-vault encrypt` the variables file, or fetch from Secrets Manager at run time.
- **What are handlers for?** Restarting a service only when its config file actually changed.
- **Trap:** writing everything with `shell:`, losing idempotency and reporting `changed` on every run.
