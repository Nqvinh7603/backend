---
title: "Ansible + Rundeck: tự động hoá vận hành day-2 có audit"
description: "Vá 10 máy bằng tay cuối tuần, sáng thứ Hai một máy không lên mà không ai biết từ lúc nào. Viết việc đó thành playbook Ansible đi từng đợt, có đợi app sống lại, rồi đặt sau nút bấm Rundeck để biết ai được chạy và ai đã chạy."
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
Ansible giữ phần việc phải làm trên máy, viết sao cho chạy lại lần nữa vẫn an toàn. Rundeck giữ phần ai được bấm, bấm lúc nào, với tham số gì, và lưu lại mọi lần chạy. Job nào đụng vào production cũng đi từng nhóm máy nhỏ, đợi app sống lại rồi mới sang nhóm sau.
:::

Cuối tuần, một người SSH vào vá hệ điều hành cho 10 máy web rồi đi ngủ. Sáng thứ Hai mới thấy một máy đã lên nhưng app trên đó thì không, chẳng ai biết từ lúc nào. Những việc lặp lại sau khi hệ thống đã chạy như vá máy, restart app, dọn đĩa, xoay chứng chỉ gọi là day-2.

## Playbook Ansible vá server theo từng đợt

**Vá từng đợt nhỏ, đợi app trả 200 rồi mới cho máy nhận khách lại, một máy hỏng thì dừng.**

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

| Dòng trong playbook | Tác dụng |
| --- | --- |
| `serial: "25%"` | Chia 10 máy thành từng đợt hai máy |
| `max_fail_percentage: 0` | Một máy hỏng thì dừng, máy chưa tới lượt vẫn chạy như cũ |
| `/drain`, `/enable` | Chỉ là ví dụ, load balancer của bạn có cách riêng |
| `/var/run/reboot-required` | Của Ubuntu và Debian. RedHat thì dùng `needs-restarting -r` |

Playbook restart service cũng cần đoạn đợi `/readiness`. Thiếu nó thì job báo xanh trong khi app đang chết, và không ai vào xem nữa.

Chạy lại mà kết quả vẫn như cũ gọi là [idempotent](https://steelreed.com/interview/devops/ansible-playbook-idempotency-vs-terraform/). Nhờ vậy đứt mạng giữa chừng thì cứ chạy lại từ đầu.

Nên làm sớm:

- Dọn log [để khỏi đầy đĩa](https://steelreed.com/interview/devops/log-disk-full-journald-logrotate-docker/): tìm file cũ hơn 14 ngày bằng `ansible.builtin.find`, xoá bằng `ansible.builtin.file` với `state: absent`.
- Đừng viết `rm -rf`. Dùng module thì chạy thử được với `--check --diff`, liệt kê những gì sẽ đổi mà chưa sửa máy.
- Nhiều playbook thì [chia role và giấu mật khẩu bằng Vault](https://steelreed.com/interview/devops/ansible-inventory-roles-handlers-vault/).

## Phân quyền chạy playbook bằng Rundeck

**Rundeck giữ khoá SSH và chạy playbook thay người bấm, nên dev restart được app mà không cần cầm khoá production.**

```mermaid
flowchart LR
  U["Người trực hoặc dev<br/>bấm job, chọn tham số"] --> R["Rundeck: ACL,<br/>Key Storage, lịch"]
  R --> A["ansible-playbook<br/>serial, check health"]
  A --> S["Các server<br/>Linux, Windows"]
  R --> H["Lịch sử chạy:<br/>ai, lúc nào, output"]
```

| Phần | Cách đặt |
| --- | --- |
| `env`, `target` | Chọn từ danh sách, vì gõ nhầm tên máy là lỗi dễ mắc nhất |
| Khoá SSH, mật khẩu Vault | Trong Key Storage, người bấm không nhìn thấy |
| Restart app | Dev được chạy ở staging và prod |
| Vá máy, dọn đĩa ở prod | Chỉ nhóm vận hành |
| Lịch vá | Staging đêm thứ Ba, prod đêm thứ Năm, có hai ngày để xem bản vá có gây lỗi không |
| Báo kết quả | Xong hay lỗi đều nhắn kênh chat của team |

Đổi lại, bạn vận hành thêm một server giữ khoá vào mọi máy khác. Team hai ba người với vài playbook thì chạy từ CI là đủ, xem [so sánh với cron và AWX](https://steelreed.com/interview/devops/rundeck-runbook-automation-acl-audit/).

## Xem lịch sử chạy job trong Rundeck để audit

**Lịch sử cho biết ai đã chạy gì, nhưng không cho biết job đã bị sửa, nên hãy để định nghĩa job trong Git.**

- Rundeck lưu ai chạy job nào, lúc nào, tham số gì. Output của Ansible ghi task nào `changed`, tức là đã đổi máy.
- Đẩy cả hai về Loki hoặc Elasticsearch để vài tháng sau vẫn tìm ra.
- Job sửa được ngay trên giao diện. Export định nghĩa ra YAML và sửa qua review như code.

## Bài tập

### Bài 1: Tạo job Rundeck cho dev tự restart app

Dev muốn tự restart `order-api` ở prod mỗi khi app treo, khỏi phải gọi người trực. Bạn dựng job này thế nào để giao cho họ mà prod vẫn an toàn?

::::deep[Lời giải Bài 1]
Một job `restart-order-api` gọi playbook có `serial: 1`: rút một máy khỏi load balancer, restart, đợi readiness trả 200, trả lại, rồi mới sang máy tiếp theo. Tham số chỉ có `env`, chọn từ danh sách.

Nhóm dev được chạy job nhưng không được sửa nó. Mỗi lần chạy nhắn vào kênh của team và nằm lại trong lịch sử.

Giữ nguyên mặc định không cho hai lần chạy cùng lúc (Allow multiple executions = No). Nếu không, hai người cùng sốt ruột bấm một lúc là hai máy cùng bị rút ra.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| day-2 operations | /deɪ tuː ˌɒpəˈreɪʃnz/ | việc vận hành sau khi hệ thống đã chạy | "Day-2 operations like patching are automated with Ansible." |
| runbook | /ˈrʌnbʊk/ | hướng dẫn từng bước xử lý một việc | "Every alert links to a runbook job in Rundeck." |
| idempotent | /ˌaɪdemˈpəʊtənt/ | chạy nhiều lần cho cùng kết quả | "Our playbooks are idempotent, so reruns are safe." |
| self-service | /ˌself ˈsɜːvɪs/ | người dùng tự làm, không cần nhờ | "Developers restart their apps through a self-service job." |
| audit trail | /ˈɔːdɪt treɪl/ | dấu vết ai làm gì, khi nào | "Rundeck gives us an audit trail for every production change." |
