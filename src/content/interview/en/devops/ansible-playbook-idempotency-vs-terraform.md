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

Ansible configures many servers over SSH. The inventory lists the hosts, and a playbook is YAML describing the desired state. A host that already matches is left alone (idempotent).

| | Bash script | Ansible | Terraform |
|---|---|---|---|
| Does | runs commands in order | configures inside machines | creates infrastructure: VPC, EC2, RDS |
| Rerun | you write the checks | checks itself, `changed=0` | `plan` against state |
| Many hosts | write your own loop | inventory, runs in parallel | not its main job |

**3 points to say:**

1. Declare a state, not a sequence of commands.
2. No agent; it runs over SSH.
3. Terraform creates machines; Ansible configures them.

## 1. Idempotent playbooks: a rerun reports `changed=0`

This playbook installs Java 25, creates the `app` user and puts a service file in place. On a new host the recap line says `changed=4`: three tasks plus one restart.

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

Run it again right away and you get `changed=0`: the user exists, so it is skipped, and the service file is the same, so the handler doesn't restart anything. A Bash script that calls `useradd app` a second time fails unless you write the check yourself.

## 2. Adding a server to the inventory

```ini
[app_servers]
app1.example.com
app2.example.com
```

Add the host here and leave the playbook as it is. `ansible-playbook -i inventory.ini site.yml --check --diff` shows what would change; drop `--check` to apply it.

## 3. When to use Terraform and when to use Ansible

To create a VPC, EC2 or RDS, use [Terraform](https://steelreed.com/en/interview/devops/aws-terraform-state-plan-apply/): it keeps state, so it knows what it created. Once the machine is up, Ansible takes care of the packages, users and config files inside it.

For one host and a few commands, a careful Bash script is enough. If everything runs in containers on ECS or Kubernetes, the config already lives in images and manifests.

## Follow-up questions

- **Secrets in playbooks?** `ansible-vault encrypt` the variables file, or fetch from Secrets Manager at run time.
- **What are handlers for?** Restarting a service only when its config file actually changed.
- **Trap:** Write everything with `shell:` and every run reports `changed`, so you can no longer tell which host was really modified.
