---
title: "Structuring an Ansible repo for dozens of servers across environments: how do you use inventories, roles, handlers, Vault and check mode?"
level: mid
order: 1530
subtopic: iac
access: pro
tags: [ansible, configuration-management, ansible-vault, automation]
posts: [ansible-rundeck-tu-dong-hoa-van-hanh-day-2]
related: [ansible-playbook-idempotency-vs-terraform, rundeck-runbook-automation-acl-audit, secrets-management-ci-kubernetes]
quiz:
  question: "`ansible-playbook site.yml --check` passes. The real run's `shell: ./migrate.sh` task corrupts data. Why didn't check mode warn you?"
  options:
    - "Check mode only runs on the first host"
    - "Check mode needs `--diff` before it runs shell tasks"
    - "Ansible Vault stops check mode from reading variables"
    - "Check mode skips `shell`/`command`: Ansible can't predict what a script does"
  answer: 3
  why: "Check mode is only accurate for state-aware modules (file, template, apt, service). `shell`/`command` tasks are skipped. Use a dedicated module or `creates:`/`removes:` to be safe."
  wrong:
    - "Check mode runs on every host in the play, like a real run; it just changes nothing."
    - "`--diff` only adds before/after file differences to the output; `shell` tasks are still skipped."
    - "Given the Vault password, check mode decrypts and reads variables exactly like a real run."
---

## Short answer

One shared set of roles, one inventory per environment, secrets encrypted with Vault. Handlers restart a service only when its config really changed.

| Part | Used for |
|---|---|
| `inventories/prod`, `inventories/staging` | hosts and variables (`group_vars`) per environment |
| `roles/java-app` | one component's tasks, templates, handlers |
| handler | restart when a task reports `changed` |
| Vault | encrypt variable files holding secrets |

**3 points to say:**

1. Shared roles, inventories split by environment.
2. Config changes roll out in batches with health checks.
3. `--check` can't simulate `shell`.

## 1. Rolling restarts with `serial` and handlers

You change a timeout in `application.yml.j2` and run the playbook on 20 servers, so every host calls the restart handler. Ansible works on 5 hosts at a time by default, but the restart command returns before the app is up, so nearly the whole fleet boots together and the site returns 502. This playbook goes 2 hosts at a time:

```yaml
- hosts: web
  serial: 2
  any_errors_fatal: true
  roles: [java-app]
# roles/java-app/tasks/main.yml
- template: { src: application.yml.j2, dest: /opt/app/application.yml }
  notify: restart app
# roles/java-app/handlers/main.yml
- name: restart app
  systemd: { name: app, state: restarted }
```

`serial` can't tell whether the app takes requests yet. Add a `uri` task in `post_tasks` that calls the readiness endpoint and retries until it passes. If the first batch fails, `any_errors_fatal` stops the playbook and the other 18 hosts keep the old config.

## 2. Separate inventory and Vault password per environment

Both environments share `roles/` but have their own inventory and Vault password. A prod run adds `--vault-id prod@prompt`; the staging password alone won't open prod secrets. On AWS the `amazon.aws.aws_ec2` plugin finds hosts by tag, so nobody edits IP lists by hand.

## 3. Dry runs with `--check --diff --limit`

`--check --diff --limit web01` prints the lines that would change in each file. `shell` and `command` tasks are skipped, because Ansible can't predict what a script does. Prefer a dedicated module; without one, declare `creates:` or `removes:`.

## Follow-up questions

- **How do you test a role?** Molecule runs it twice; the second run must be `changed=0`.
- **Where do roles come from?** Ansible Galaxy or collections, pinned in `requirements.yml`.
- **Trap:** Going straight to the real run because `--check` was green, when `./migrate.sh` was never tried. See [Ansible basics and idempotency](https://steelreed.com/en/interview/devops/ansible-playbook-idempotency-vs-terraform/).
