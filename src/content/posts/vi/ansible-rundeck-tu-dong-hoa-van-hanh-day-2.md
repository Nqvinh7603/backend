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

Cuối tuần, một người trong team SSH vào vá hệ điều hành cho 10 máy web, reboot máy cuối cùng rồi gập laptop đi ngủ. Sáng thứ Hai cả cụm vẫn trả lời, chỉ chậm hơn mọi ngày. Dò một lúc mới thấy có một máy không phục vụ gì cả: máy đã lên, app trên đó thì không. Chẳng ai biết nó nằm im từ lúc nào.

Vá máy, restart app treo, dọn đĩa đầy, xoay chứng chỉ là những việc cứ lặp lại sau khi hệ thống đã chạy, dân vận hành gọi chung là day-2. Vì làm nhiều thành quen nên ít ai ghi lại các bước hay kiểm tra bước cuối.

## Playbook Ansible vá server theo từng đợt

Đây là toàn bộ việc vá máy hôm đó, viết lại bằng Ansible:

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

`serial: "25%"` chia 10 máy thành từng đợt hai máy. `max_fail_percentage: 0` nghĩa là chỉ cần một máy hỏng thì dừng, những máy chưa tới lượt vẫn chạy như cũ. Mỗi máy được rút khỏi load balancer, vá, reboot nếu cần, đợi app trả 200 rồi mới nhận khách lại. Hai địa chỉ `/drain` và `/enable` chỉ là ví dụ, load balancer của bạn có cách riêng. File `/var/run/reboot-required` là của Ubuntu và Debian, dòng RedHat thì hỏi bằng lệnh `needs-restarting -r`.

Đoạn hay bị bỏ quên là chỗ đợi `/readiness`. Thiếu nó thì job báo xanh trong khi app đang chết, và vì đã xanh nên không ai vào xem nữa. Playbook restart service cũng cần đúng đoạn đó.

Việc thứ ba nên đưa vào sớm là dọn log. Tìm file cũ hơn 14 ngày bằng `ansible.builtin.find`, xoá bằng `ansible.builtin.file` với `state: absent`, đừng viết `rm -rf`. Dùng module thì lần đầu chạy được với `--check --diff`: nó liệt kê những gì sẽ đổi mà chưa sửa gì trên máy. Vì sao log làm đầy đĩa thì xem [bài này](https://steelreed.com/interview/devops/log-disk-full-journald-logrotate-docker/).

Chạy lại playbook lần thứ hai mà kết quả vẫn như cũ gọi là [idempotent](https://steelreed.com/interview/devops/ansible-playbook-idempotency-vs-terraform/). Nhờ vậy đang chạy dở mà đứt mạng thì cứ chạy lại từ đầu. Khi playbook nhiều lên, đọc thêm cách [chia role và giấu mật khẩu bằng Vault](https://steelreed.com/interview/devops/ansible-inventory-roles-handlers-vault/).

## Phân quyền chạy playbook bằng Rundeck

Tới đây playbook chạy được từ laptop của bất cứ ai có khoá SSH vào production. Nghĩa là muốn cho dev tự restart app thì phải đưa khoá cho dev. Rundeck giữ khoá và chạy playbook thay cho họ, nên bạn không phải đưa khoá cho ai.

```mermaid
flowchart LR
  U["Người trực hoặc dev<br/>bấm job, chọn tham số"] --> R["Rundeck: ACL,<br/>Key Storage, lịch"]
  R --> A["ansible-playbook<br/>serial, check health"]
  A --> S["Các server<br/>Linux, Windows"]
  R --> H["Lịch sử chạy:<br/>ai, lúc nào, output"]
```

Mỗi playbook thành một job. Người bấm chọn `env` và `target` từ danh sách có sẵn, không được gõ tự do, vì gõ nhầm tên máy là lỗi dễ mắc nhất khi làm tay. Khoá SSH và mật khẩu Vault nằm trong Key Storage của Rundeck, người bấm không nhìn thấy.

Quyền thì chia theo mức nguy hiểm. Dev được restart app ở cả staging và prod. Vá máy và dọn đĩa ở prod để cho nhóm vận hành. Lịch vá mình sẽ đặt staging đêm thứ Ba, prod đêm thứ Năm, để có hai ngày xem bản vá có gây chuyện gì không. Job xong hay lỗi đều nhắn vào kênh chat của team.

Đổi lại, bạn phải vận hành thêm một server, mà server này giữ khoá vào mọi máy khác. Team hai ba người với vài playbook thì chạy từ CI là đủ. [Bài so sánh với cron và AWX](https://steelreed.com/interview/devops/rundeck-runbook-automation-acl-audit/) nói kỹ hơn chỗ này.

## Xem lịch sử chạy job trong Rundeck để audit

Rundeck lưu sẵn ai chạy job nào, lúc mấy giờ, tham số gì. Output của Ansible ghi task nào `changed`, tức là máy đã bị đổi ở đâu. Đẩy cả hai về Loki hoặc Elasticsearch thì vài tháng sau vẫn tìm ra.

Còn một chỗ hở: chính cái job cũng sửa được trên giao diện, và sửa xong thì lịch sử chạy không cho biết nó đã khác hôm trước. Export định nghĩa job ra YAML, để trong Git và sửa qua review như code.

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
