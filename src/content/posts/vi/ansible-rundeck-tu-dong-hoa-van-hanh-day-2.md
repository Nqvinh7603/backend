---
title: "Ansible + Rundeck: tự động hoá vận hành day-2 có audit"
description: "Biến việc vận hành lặp lại (vá OS, restart service, dọn log) thành playbook Ansible idempotent và job Rundeck có nút bấm, tham số, ACL và lịch sử chạy. Rolling theo từng nhóm máy, kiểm health sau mỗi bước, và ai được bấm gì."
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
  U["Người trực hoặc dev<br/>bấm job, chọn tham số"] --> R["Rundeck: ACL,<br/>Key Storage, lịch"]
  R --> A["ansible-playbook<br/>serial, check health"]
  A --> S["Các server<br/>Linux, Windows"]
  R --> H["Lịch sử chạy:<br/>ai, lúc nào, output"]
```

- **Ansible** lo phần "làm gì trên máy": idempotent, chạy lại không hỏng.
- **Rundeck** lo phần "ai bấm, khi nào, ghi lại": job có tham số, ACL, lịch, lịch sử.
- Mọi job đều **rolling** theo nhóm nhỏ và **kiểm health** trước khi sang nhóm tiếp.
- Ba việc nên tự động trước: **vá OS**, **restart service**, **dọn log và đĩa**.

**Đọc tiếp nếu:** team bạn vẫn SSH tay vào server để làm các việc lặp lại mỗi tuần.
:::

## 1. Vấn đề

Day-2 là mọi việc sau khi hệ thống đã chạy: vá bảo mật, restart khi app treo, dọn đĩa đầy, xoay chứng chỉ. Làm tay qua SSH có ba vấn đề:

- **Sai lệnh**: gõ nhầm máy, nhầm môi trường.
- **Phụ thuộc người**: chỉ một người biết cách làm, người đó nghỉ thì cả team chờ.
- **Không có dấu vết**: sự cố xảy ra, không ai biết hôm qua ai đã chạy gì.

## 2. Chia việc: Ansible và Rundeck

| | Ansible | Rundeck |
| --- | --- | --- |
| Trả lời câu hỏi | máy phải ở trạng thái nào? | ai được chạy, khi nào, với tham số gì? |
| Lưu ở | Git (playbook, role, inventory) | job định nghĩa (export YAML vào Git) |
| Bảo mật | Ansible Vault cho biến | ACL theo nhóm, Key Storage cho khoá SSH |
| Dấu vết | output lúc chạy | lịch sử mọi lần chạy, gửi về log tập trung |

Playbook không phụ thuộc Rundeck: chạy được từ laptop hoặc CI. Rundeck chỉ là "nút bấm có kiểm soát" bọc quanh nó.

## 3. Ba playbook đầu tiên

### Vá OS theo từng đợt

```yaml
- hosts: "{{ target }}"
  serial: "25%"
  max_fail_percentage: 0
  become: true
  tasks:
    - name: Rút khỏi load balancer
      ansible.builtin.uri: { url: "http://{{ lb }}/drain/{{ inventory_hostname }}", method: POST }
      delegate_to: localhost
    - ansible.builtin.apt: { upgrade: dist, update_cache: true }
    - ansible.builtin.stat: { path: /var/run/reboot-required }
      register: reboot_flag
    - ansible.builtin.reboot:
      when: reboot_flag.stat.exists
    - name: Chờ app lên
      ansible.builtin.uri: { url: "http://{{ inventory_hostname }}:8080/actuator/health/readiness" }
      register: health
      until: health.status == 200
      retries: 30
      delay: 5
    - name: Trả lại load balancer
      ansible.builtin.uri: { url: "http://{{ lb }}/enable/{{ inventory_hostname }}", method: POST }
      delegate_to: localhost
```

`serial: 25%` + `max_fail_percentage: 0`: đợt đầu hỏng thì dừng, ba phần tư số máy còn lại vẫn phục vụ. Chỉ reboot khi bản vá yêu cầu: Ubuntu và Debian tạo file `/var/run/reboot-required`.

### Restart service có kiểm tra

Restart xong mà không kiểm health thì job xanh vẫn có thể là app đang chết. Bước cuối luôn gọi readiness như trên.

### Dọn log và đĩa

Dùng module thay cho `rm -rf`: `ansible.builtin.find` với `age: 14d` rồi `file: state=absent`, kèm `journalctl --vacuum-size`. Chạy `--check --diff` trước để xem sẽ xoá gì.

Chi tiết về role, handler, Vault: [tổ chức repo Ansible nhiều môi trường](https://steelreed.com/interview/devops/ansible-inventory-roles-handlers-vault/).

## 4. Bọc bằng Rundeck

Mỗi playbook thành một job, người dùng chỉ chọn tham số:

- **Tham số**: `env` (staging, prod), `target` (nhóm máy trong inventory), không cho gõ tự do.
- **ACL**: dev chạy được restart ở staging và prod; vá OS và dọn đĩa ở prod chỉ nhóm ops.
- **Key Storage**: khoá SSH và mật khẩu Vault nằm ở Rundeck, người bấm không thấy.
- **Lịch**: vá OS đêm thứ Ba ở staging, đêm thứ Năm ở prod; dọn log mỗi đêm.
- **Thông báo**: job xong hoặc lỗi gửi vào kênh chat của team, kèm link tới output.

So sánh với cron, AWX: [Rundeck dùng để làm gì](https://steelreed.com/interview/devops/rundeck-runbook-automation-acl-audit/).

## 5. Audit

Audit không chỉ là "có log". Cần trả lời được ba câu khi có sự cố:

- **Ai** chạy job nào, lúc mấy giờ, tham số gì? Rundeck lưu sẵn; đẩy về Loki hoặc Elasticsearch để giữ lâu và tìm được.
- **Đã đổi gì** trên máy? Output Ansible có `changed` cho từng task; giữ output cùng lịch sử job.
- **Ai sửa job**? Export định nghĩa job ra YAML, lưu Git, sửa qua review như code.

## 6. Tình huống: vá OS bằng tay, một máy không lên lại

- **Triệu chứng:** sáng thứ Hai, một máy trong cụm web không phục vụ. Cả cụm vẫn chạy nhưng chậm hơn. Không ai biết máy đó bị gì từ lúc nào.
- **Nguyên nhân:** cuối tuần có người SSH vào vá OS cho 10 máy, reboot máy cuối rồi rời đi; dịch vụ trên máy đó không lên lại. Không có bước kiểm health, không có lịch sử ai làm gì.
- **Sửa:** chuyển việc vá sang playbook có `serial`, kiểm readiness sau mỗi máy, hỏng là dừng; bọc bằng job Rundeck có lịch, có thông báo vào kênh team.
- **Nói khi phỏng vấn:** "Việc vận hành lặp lại phải thành job: chạy từng đợt, tự kiểm, và để lại dấu vết."

## 7. Bài tập

### Bài 1: Dev cần tự restart app

Dev muốn tự restart `order-api` ở prod khi app treo, không phải chờ DevOps. Bạn thiết kế job thế nào để an toàn?

::::deep[Lời giải Bài 1]
Một job Rundeck `restart-order-api` gọi playbook có `serial: 1`: rút từng máy khỏi load balancer, restart, chờ readiness 200, trả lại, rồi mới sang máy tiếp. Tham số chỉ có `env` (chọn từ danh sách). ACL: nhóm dev được chạy, không được sửa job. Mỗi lần chạy gửi thông báo vào kênh team và lưu lịch sử. Giữ mặc định không cho hai lần chạy cùng lúc (Allow multiple executions = No) để không restart chồng nhau.
::::

## Tóm tắt

- Ansible giữ logic idempotent trong Git; Rundeck thêm nút bấm, tham số, ACL, lịch và lịch sử.
- Mọi job chạy rolling theo nhóm nhỏ và kiểm health sau mỗi máy.
- Vá OS, restart service, dọn log là ba việc nên tự động hoá trước.
- Audit gồm ai chạy, đã đổi gì, ai sửa job; đưa lịch sử về log tập trung và định nghĩa job vào Git.

Câu phỏng vấn liên quan: [Rundeck: runbook, ACL, audit](https://steelreed.com/interview/devops/rundeck-runbook-automation-acl-audit/) · [Ansible: inventory, role, handler, Vault](https://steelreed.com/interview/devops/ansible-inventory-roles-handlers-vault/) · [Ansible cơ bản và idempotent](https://steelreed.com/interview/devops/ansible-playbook-idempotency-vs-terraform/) · [vận hành Windows Server](https://steelreed.com/interview/devops/windows-server-services-iis-powershell-remoting/) · [đĩa đầy vì log](https://steelreed.com/interview/devops/log-disk-full-journald-logrotate-docker/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| day-2 operations | /deɪ tuː ˌɒpəˈreɪʃnz/ | việc vận hành sau khi hệ thống đã chạy | "Day-2 operations like patching are automated with Ansible." |
| runbook | /ˈrʌnbʊk/ | hướng dẫn từng bước xử lý một việc | "Every alert links to a runbook job in Rundeck." |
| idempotent | /ˌaɪdemˈpəʊtənt/ | chạy nhiều lần cho cùng kết quả | "Our playbooks are idempotent, so reruns are safe." |
| self-service | /ˌself ˈsɜːvɪs/ | người dùng tự làm, không cần nhờ | "Developers restart their apps through a self-service job." |
| audit trail | /ˈɔːdɪt treɪl/ | dấu vết ai làm gì, khi nào | "Rundeck gives us an audit trail for every production change." |
