---
title: "Rundeck dùng để làm gì? Job runbook, self-service cho team, ACL và audit khác gì cron hay Ansible AWX?"
level: mid
order: 1540
subtopic: iac
access: pro
tags: [rundeck, automation, runbook, ansible, operations]
posts: [ansible-rundeck-tu-dong-hoa-van-hanh-day-2]
related: [ansible-inventory-roles-handlers-vault, ansible-playbook-idempotency-vs-terraform, cron-vs-systemd-timer, incident-response-first-15-minutes]
quiz:
  question: "Dev hay nhờ DevOps SSH vào server để restart app. Muốn dev tự làm mà không cấp SSH, vẫn biết ai làm lúc nào. Chọn gì?"
  options:
    - "Cho dev quyền sudo trên mọi server"
    - "Viết cron restart app mỗi giờ"
    - "Job Rundeck có tham số chọn từ danh sách, ACL cho nhóm dev, lưu lịch sử mỗi lần chạy"
    - "Gửi dev file script để tự chạy trên laptop"
  answer: 2
  why: "Rundeck biến thao tác thành job có nút bấm: người dùng chọn tham số và chạy, không cần SSH. ACL giới hạn ai chạy job nào; mỗi lần chạy lưu người, giờ, tham số và output."
  wrong:
    - "Sudo vẫn cần SSH vào server, và cho dev làm mọi thứ chứ không riêng restart."
    - "Restart mỗi giờ gây gián đoạn vô cớ, còn lúc cần restart ngay thì vẫn phải nhờ DevOps."
    - "Script chạy từ laptop vẫn cần SSH tới server, và không có nơi chung ghi lại ai chạy lúc nào."
---

## Trả lời ngắn

Rundeck biến thao tác vận hành (restart, dọn log, chạy playbook) thành job có nút bấm. So với script trần, nó có thêm self-service, ACL và audit.

| | cron | Rundeck | Ansible AWX |
|---|---|---|---|
| Chạy theo lịch | có | có | có |
| Người bấm, chọn tham số | không | có | có |
| ACL, lịch sử chạy | không | có | có |
| Hợp với | việc định kỳ trên một máy | runbook đủ loại: script, SSH, playbook | team đã làm mọi thứ bằng playbook |

**3 ý phải nói:**

1. Runbook thành job, bớt SSH tay.
2. ACL theo nhóm và môi trường.
3. Mỗi lần chạy đều có dấu vết.

## 1. Job Rundeck restart lần lượt từng máy

Dev chỉ định restart một máy `order-api`. Job lại cho gõ tự do tên máy, chạy song song và không kiểm health, nên khi dev gõ `order-*` thì cả 6 máy sập cùng lúc. Bản sửa cho chọn môi trường từ danh sách, đi lần lượt từng máy, máy này sẵn sàng mới sang máy kế:

```yaml
- name: restart-order-api
  options:
    - { name: env, values: [staging, prod], enforced: true, required: true }
  nodefilters:
    filter: "tags: order-api environment: ${option.env}"
    dispatch: { threadcount: 1, keepgoing: false }   # từng máy một, lỗi là dừng
  sequence:
    commands:
      - exec: sudo systemctl restart order-api
      - exec: curl -fsS --retry 30 --retry-delay 2 --retry-connrefused localhost:8080/actuator/health/readiness
```

`curl` phải thử lại vì `systemctl restart` thường trả về trước khi Spring Boot mở cổng.

## 2. Phân quyền job bằng ACL và lưu lịch sử chạy

Nhóm `dev` chạy được job restart nhưng không sửa được job, nhóm `ops` thì sửa được. Khoá SSH nằm trong Key Storage, người bấm không nhìn thấy. Mỗi lần chạy lưu người, giờ, tham số và output; đẩy lịch sử này về log tập trung. Định nghĩa job thì export ra YAML và để trong Git.

## Câu hỏi nối tiếp

- **Rundeck và Ansible chia việc thế nào?** Ansible lo làm gì trên máy, Rundeck lo ai bấm và khi nào. Job Rundeck gọi playbook.
- **Khi nào chọn AWX?** Khi gần như mọi thứ của team đã là playbook.
- **Bẫy:** Job chỉ gọi `ssh` với một script dài, không kiểm kết quả, thì vẫn báo xanh khi app không lên. Xem [Ansible cho nhiều môi trường](https://steelreed.com/interview/devops/ansible-inventory-roles-handlers-vault/).
