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
  question: "Một node chết, 40 pod trên đó cùng bắn cảnh báo, kèm cảnh báo `NodeDown`. Muốn người trực chỉ nhận `NodeDown`. Dùng gì?"
  options:
    - "Silence mọi cảnh báo pod vĩnh viễn"
    - "Tăng `for:` của mọi rule lên 1 giờ"
    - "Xoá rule cảnh báo pod"
    - "Inhibit rule: khi `NodeDown` đang bắn thì chặn cảnh báo pod cùng nhãn `node`"
  answer: 3
  why: "Inhibition chặn cảnh báo hệ quả khi cảnh báo gốc đang bắn và nhãn khớp nhau. Silence là tắt tay tạm thời; xoá rule thì mất cảnh báo khi pod lỗi thật."
  wrong:
    - "Silence là tắt tay có hạn cho lúc bảo trì; tắt mãi thì pod lỗi trên node khoẻ cũng không ai biết."
    - "`for:` dài chỉ làm mọi cảnh báo đến trễ 1 giờ, kể cả lỗi thật; node chết quá 1 giờ thì 40 cảnh báo vẫn bắn."
    - "Xoá rule thì pod lỗi trên node còn sống cũng không còn cảnh báo."
---

## Trả lời ngắn

Prometheus **phát hiện** và gửi cảnh báo; **Alertmanager** quyết định **gửi cho ai, gộp thế nào, chặn cái gì**. **Inhibit** chặn cảnh báo hệ quả, **silence** tắt tạm lúc bảo trì.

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

## 1. Cấu hình mẫu

Như tổng đài: một sự cố có 40 cuộc gọi báo, tổng đài gom lại và chỉ chuyển một cuộc cho kỹ sư.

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

Nhãn trong `equal` mà cả hai alert đều thiếu vẫn tính là bằng nhau: thiếu `node` là chặn nhầm warning khác.

## 2. Rule tốt trông thế nào?

- Có `for: 5m` để không bắn vì gai ngắn.
- Có nhãn `severity`, `team` để route đúng người.
- Có `runbook_url`: người trực biết bước đầu tiên phải làm gì.

## Câu hỏi nối tiếp

- **Xoay ca trực, leo thang?** Alertmanager gửi sang PagerDuty hoặc Grafana IRM để lo lịch trực.
- **Alertmanager chạy nhiều bản?** Các bản tạo cluster, tự bỏ tin trùng; Prometheus gửi tới tất cả.
- **Đã gộp mà 40 pod vẫn kêu riêng lẻ?** `group_by` có nhãn `pod` nên mỗi pod một nhóm: gộp theo `alertname, cluster`.
- **Bẫy:** cảnh báo nào cũng `critical`: người trực quen bỏ qua, đến lúc có sự cố thật thì không ai dậy.
