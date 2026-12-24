---
title: "Tổ chức repo Ansible cho vài chục server nhiều môi trường: inventory, role, handler, Vault và check mode dùng thế nào?"
level: mid
order: 1530
subtopic: iac
access: pro
tags: [ansible, configuration-management, ansible-vault, automation]
posts: [ansible-rundeck-tu-dong-hoa-van-hanh-day-2]
related: [ansible-playbook-idempotency-vs-terraform, rundeck-runbook-automation-acl-audit, secrets-management-ci-kubernetes]
quiz:
  question: "`ansible-playbook site.yml --check` chạy xanh. Chạy thật thì task `shell: ./migrate.sh` làm hỏng dữ liệu. Vì sao check mode không báo trước?"
  options:
    - "Check mode chỉ chạy trên host đầu tiên"
    - "Check mode cần thêm `--diff` mới chạy task shell"
    - "Ansible Vault chặn check mode đọc biến"
    - "Check mode bỏ qua `shell`/`command`: Ansible không đoán được script sẽ làm gì"
  answer: 3
  why: "Check mode chỉ đúng với module biết trạng thái (file, template, apt, service). Task `shell`/`command` bị bỏ qua. Muốn an toàn thì dùng module chuyên dụng hoặc `creates:`/`removes:`."
  wrong:
    - "Check mode chạy trên mọi host trong play như lần chạy thật, chỉ là không thay đổi gì."
    - "`--diff` chỉ in thêm khác biệt trước và sau của file; task `shell` vẫn bị bỏ qua."
    - "Có mật khẩu Vault thì check mode giải mã và đọc biến y như lần chạy thật."
---

## Trả lời ngắn

Một bộ **role** dùng chung, mỗi môi trường một **inventory**, secret mã hoá bằng **Vault**. **Handler** chỉ restart khi cấu hình thật sự đổi.

| Thành phần | Dùng để |
|---|---|
| `inventories/prod`, `inventories/staging` | danh sách máy và biến (`group_vars`) từng môi trường |
| `roles/java-app` | task, template, handler của một phần |
| handler | restart khi có task báo `changed` |
| Vault | mã hoá file biến chứa secret |

**3 ý phải nói:**

1. Role dùng chung, inventory tách môi trường.
2. Đổi cấu hình thì rolling, có kiểm health.
3. `--check` không mô phỏng được `shell`.

## 1. Tình huống: đổi một dòng config, cả cụm cùng restart

- **Triệu chứng:** sửa `application.yml`, chạy playbook, 20 server restart cùng lúc, web lỗi 502 vài phút.
- **Nguyên nhân:** handler restart chạy trên mọi máy song song, không có `serial`.
- **Sửa:** `serial: 2`, chờ readiness trước khi sang đợt sau; `any_errors_fatal: true` để hỏng là dừng.
- **Nói khi phỏng vấn:** "Thay đổi lan dần từng đợt nhỏ, đợt đầu hỏng thì dừng."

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

## 2. Vault và inventory động

- Mỗi môi trường một vault ID: `--vault-id prod@prompt`. Staging không mở được secret prod.
- Plugin `amazon.aws.aws_ec2` lấy máy theo tag, không sửa tay danh sách IP.
- Trước khi chạy thật: `--check --diff --limit web01`.

## Câu hỏi nối tiếp

- **Test role thế nào?** Molecule chạy role hai lần; lần hai phải `changed=0`.
- **Role lấy từ đâu?** Ansible Galaxy hoặc collection, khoá version trong `requirements.yml`.
- **Bẫy:** tin `--check` cho task `shell`. Xem [Ansible cơ bản và idempotent](https://steelreed.com/interview/devops/ansible-playbook-idempotency-vs-terraform/).
