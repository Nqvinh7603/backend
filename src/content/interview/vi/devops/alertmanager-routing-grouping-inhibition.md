---
title: "Alertmanager làm gì? Route, group, inhibit và silence giúp giảm bão cảnh báo thế nào?"
level: mid
access: pro
order: 860
subtopic: sre
tags: [prometheus, alertmanager, alerting, on-call]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [prometheus-grafana-slo-alerting, small-team-alerting-uptime-on-call, slo-error-budget-policy]
quiz:
  question: "Một node hỏng, 40 pod trên đó cùng gửi cảnh báo, kèm cảnh báo `NodeDown`. Muốn người trực chỉ nhận `NodeDown`. Dùng gì?"
  options:
    - "Silence mọi cảnh báo pod vĩnh viễn"
    - "Tăng `for:` của mọi rule lên 1 giờ"
    - "Xoá rule cảnh báo pod"
    - "Inhibit rule: khi `NodeDown` đang firing thì chặn cảnh báo pod cùng nhãn `node`"
  answer: 3
  why: "Inhibition chặn cảnh báo hệ quả khi cảnh báo gốc đang firing và nhãn khớp nhau. Silence là tắt tay tạm thời; xoá rule thì mất cảnh báo khi pod lỗi thật."
  wrong:
    - "Silence là tắt tay có hạn cho lúc bảo trì; tắt mãi thì pod lỗi trên node khoẻ cũng không ai biết."
    - "`for:` dài chỉ làm mọi cảnh báo đến trễ 1 giờ, kể cả lỗi thật; node hỏng quá 1 giờ thì 40 cảnh báo vẫn được gửi."
    - "Xoá rule thì pod lỗi trên node còn sống cũng không còn cảnh báo."
---

## Trả lời ngắn

Prometheus phát hiện lỗi và gửi cảnh báo. Alertmanager quyết định gửi cho ai, gộp thế nào và chặn cái gì.

| Tính năng | Ví dụ |
|---|---|
| route | `severity=critical` → gọi điện người trực |
| group_by | gộp theo `alertname, cluster`: 40 pod thành 1 tin |
| group_wait, group_interval, repeat_interval | chờ 30s gom thêm, 5 phút mới báo thêm, nhắc lại sau 4h |
| inhibit | `NodeDown` chặn cảnh báo pod cùng node |
| silence | tắt 2 giờ lúc bảo trì DB |

**3 ý phải nói:**

1. Prometheus phát hiện, Alertmanager phân phối.
2. Gộp và chặn để tránh bão cảnh báo.
3. Critical gọi người, warning vào chat.

## 1. Inhibit rule chặn cảnh báo pod khi node chết

3 giờ sáng, `NodeDown` bắn ở mức critical, kèm 40 cảnh báo pod mức warning. Với cấu hình dưới đây, điện thoại người trực chỉ đổ chuông vì `NodeDown`. Cảnh báo pod có cùng nhãn `node` nên bị inhibit rule chặn.

```yaml
route:
  receiver: chat-warning
  group_by: [alertname, cluster]
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h
  routes:
    - matchers: [severity="critical"]
      receiver: oncall-phone
inhibit_rules:
  - source_matchers: [alertname="NodeDown"]
    target_matchers: [severity="warning"]
    equal: [node]
```

Hai bên cùng thiếu nhãn `node` vẫn tính là bằng nhau, nên warning không liên quan có thể bị chặn nhầm.

## 2. `group_wait`, `group_interval` và `repeat_interval` hoạt động thế nào

Giả sử node vẫn sống, 40 pod lỗi vì một bản deploy hỏng. Chúng cùng `alertname` và `cluster` nên vào một nhóm. Alertmanager gom trong 30 giây rồi gửi một tin. Thêm pod lỗi thì ít nhất 5 phút sau mới báo tiếp. Chưa ai sửa thì 4 giờ sau nhắc lại.

## 3. Nhãn `severity`, `team` và `runbook_url` trong rule

Rule phải gắn sẵn `severity` và `team` thì mới route đúng người. Thêm `for: 5m` để lỗi thoáng qua không gọi người trực, và `runbook_url` để người trực biết bước đầu tiên.

## Câu hỏi nối tiếp

- **Alertmanager chạy nhiều bản?** Các bản tạo cluster, tự bỏ tin trùng; Prometheus gửi tới tất cả.
- **Đã gộp mà 40 pod vẫn kêu riêng lẻ?** `group_by` có nhãn `pod` nên mỗi pod một nhóm. Bỏ nhãn đó đi.
- **Bẫy:** Gắn `critical` cho mọi cảnh báo. Người trực quen tay bỏ qua, tới sự cố thật thì không ai dậy.
