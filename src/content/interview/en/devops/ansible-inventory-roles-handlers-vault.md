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

One shared set of **roles**, one **inventory** per environment, secrets encrypted with **Vault**. **Handlers** restart only when config really changed.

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

## 1. Scenario: one config line, the whole fleet restarts

- **Symptom:** you edit `application.yml`, run the playbook, 20 servers restart at once, and the site returns 502 for minutes.
- **Cause:** the restart handler runs on every host in parallel; there's no `serial`.
- **Fix:** `serial: 2`, wait for readiness before the next batch; `any_errors_fatal: true` to stop on failure.
- **What to say:** "Changes roll out in small batches and stop if the first batch fails."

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

## 2. Vault and dynamic inventory

- One vault ID per environment: `--vault-id prod@prompt`. Staging can't open prod secrets.
- The `amazon.aws.aws_ec2` plugin picks hosts by tag, no hand-edited IP lists.
- Before a real run: `--check --diff --limit web01`.

## Follow-up questions

- **How do you test a role?** Molecule runs it twice; the second run must be `changed=0`.
- **Where do roles come from?** Ansible Galaxy or collections, pinned in `requirements.yml`.
- **Trap:** trusting `--check` for `shell` tasks. See [Ansible basics and idempotency](https://steelreed.com/en/interview/devops/ansible-playbook-idempotency-vs-terraform/).
