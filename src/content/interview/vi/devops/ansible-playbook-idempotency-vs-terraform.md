---
status: hidden
title: "Ansible là gì: inventory, playbook, idempotent, và khác gì script Bash hay Terraform?"
level: mid
access: pro
order: 1520
subtopic: iac
tags: [ansible, configuration-management, terraform, automation]
posts: []
related: [aws-terraform-state-plan-apply, bash-script-safe-set-euo-pipefail, spring-boot-systemd-service]
quiz:
  question: "Chạy cùng một playbook Ansible lần thứ hai trên server không đổi gì. Kết quả đúng mong đợi là gì?"
  options:
    - "Mọi task báo `changed` vì Ansible luôn chạy lại toàn bộ lệnh"
    - "Playbook báo lỗi vì user và package đã tồn tại từ lần trước"
    - "Các task báo `ok`, `changed=0`: máy đã đúng trạng thái mong muốn"
    - "Ansible bỏ qua server đó vì đã chạy rồi, không kiểm gì nữa"
  answer: 2
  why: "Module Ansible so trạng thái hiện tại với trạng thái khai báo, đúng rồi thì không làm gì (idempotent). Task dùng `shell` thì không tự biết điều này, nên báo `changed` mỗi lần."
  wrong:
    - "Module so trạng thái trước rồi mới sửa, đúng rồi thì báo `ok`. Chỉ task `shell` hay `command` mới báo `changed` mỗi lần."
    - "Module như `user` hay `apt` thấy đã có đúng thứ khai báo thì bỏ qua, không tạo lại nên không lỗi."
    - "Ansible không ghi nhớ lần chạy trước. Lần nào nó cũng vào máy và kiểm từng task."
---

## Trả lời ngắn

Ansible cấu hình nhiều server qua SSH. Inventory là danh sách máy, playbook là YAML mô tả trạng thái mong muốn. Máy đã đúng thì không sửa gì (idempotent).

| | Bash script | Ansible | Terraform |
|---|---|---|---|
| Làm gì | chạy lệnh lần lượt | cấu hình bên trong máy | tạo hạ tầng: VPC, EC2, RDS |
| Chạy lại | tự lo kiểm tra | tự kiểm, `changed=0` | `plan` so với state |
| Nhiều máy | tự viết vòng lặp | inventory, chạy song song | không phải việc chính |

**3 ý phải nói:**

1. Khai báo trạng thái, không phải lệnh.
2. Không agent, chạy qua SSH.
3. Terraform tạo máy, Ansible cấu hình.

## 1. Playbook idempotent: chạy lại báo `changed=0`

Playbook này cài Java 25, tạo user `app` và đặt file service. Trên máy mới, dòng tổng kết báo `changed=4`: ba task cộng một lần restart.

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

Chạy lại ngay thì `changed=0`: user đã có nên bỏ qua, file service không đổi nên handler không restart. Script Bash gọi `useradd app` lần hai thì báo lỗi, trừ khi bạn tự viết phần kiểm tra.

## 2. Thêm server vào inventory

```ini
[app_servers]
app1.example.com
app2.example.com
```

Thêm một dòng ở đây, playbook giữ nguyên. `ansible-playbook -i inventory.ini site.yml --check --diff` cho xem sẽ đổi gì, bỏ `--check` để làm thật.

## 3. Khi nào dùng Terraform, khi nào dùng Ansible

Tạo VPC, EC2, RDS thì dùng [Terraform](https://steelreed.com/interview/devops/aws-terraform-state-plan-apply/), vì nó giữ state nên biết mình đã tạo gì. Máy lên rồi, Ansible lo gói cài đặt, user và file cấu hình bên trong.

Một máy với vài lệnh thì script Bash cẩn thận là đủ. Chạy toàn container trên ECS hay Kubernetes thì cấu hình đã nằm trong image và manifest.

## Câu hỏi nối tiếp

- **Secret trong playbook?** `ansible-vault encrypt` file biến, hoặc lấy từ Secrets Manager lúc chạy.
- **Handler để làm gì?** Chỉ restart service khi file cấu hình thật sự đổi.
- **Bẫy:** Viết mọi thứ bằng `shell:` thì lần nào cũng báo `changed`, không còn biết máy nào thật sự bị sửa.
