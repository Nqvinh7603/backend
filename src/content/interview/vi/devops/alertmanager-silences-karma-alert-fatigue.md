---
title: "Silence khác inhibition thế nào? Karma dashboard giúp gì khi có nhiều Alertmanager, và cắt alert fatigue ra sao?"
level: mid
order: 870
subtopic: sre
access: pro
tags: [alertmanager, karma, alerting, on-call, observability]
posts: [observability-stack-prometheus-grafana-loki-tempo-hay-efk, spring-boot-actuator-va-giam-sat-production]
related: [alertmanager-routing-grouping-inhibition, small-team-alerting-uptime-on-call, slo-error-budget-policy]
quiz:
  question: "Tối nay bảo trì database từ 22h đến 23h, biết trước sẽ có cảnh báo `PostgresDown`. Làm gì cho đúng?"
  options:
    - "Tạo silence 1 giờ, matcher `alertname=PostgresDown, instance=db-1`, ghi lý do và người tạo"
    - "Thêm inhibit rule vĩnh viễn cho `PostgresDown`"
    - "Tắt Alertmanager trong một giờ"
    - "Xoá rule `PostgresDown` rồi thêm lại sau"
  answer: 0
  why: "Silence là tắt tay, có hạn, cho việc biết trước. Inhibit rule là luật cố định chặn cảnh báo hệ quả. Tắt Alertmanager hay xoá rule thì mất luôn cảnh báo khác."
  wrong:
    - "Inhibit rule chặn cảnh báo hệ quả khi một cảnh báo nguồn đang kêu, và nằm cố định trong config chứ không tự hết sau 1 giờ."
    - "Trong giờ đó mọi cảnh báo khác cũng không được gửi đi, kể cả sự cố thật ở service khác."
    - "Dễ quên thêm lại, và không còn dấu vết ai tắt, vì sao, tới mấy giờ. Silence thì tự hết hạn."
---

## Trả lời ngắn

Inhibition là luật cố định trong config. Silence là tắt tay, có hạn. Karma gom cảnh báo từ nhiều Alertmanager vào một màn hình.

| | Inhibition | Silence |
|---|---|---|
| Ai tạo | viết trong config, review qua Git | người trực, qua UI hoặc `amtool` |
| Thời hạn | khi cảnh báo gốc còn bắn | có giờ hết hạn |
| Ví dụ | `NodeDown` chặn cảnh báo pod cùng node | bảo trì DB 22h–23h |

**3 ý phải nói:**

1. Inhibit cho gốc → hệ quả, silence cho việc tạm.
2. Silence hẹp, có hạn, ghi lý do.
3. Cảnh báo không ai xử lý thì sửa hoặc xoá.

## 1. Silence hẹp, có hạn khi bảo trì

22h bắt đầu bảo trì DB, người trực tắt luôn `severity=critical` trong 12 giờ cho đỡ ồn. 2 giờ sáng service thanh toán lỗi. Cảnh báo vẫn bắn, nhưng cũng là critical nên bị chặn, tới sáng mới biết.

Bảo trì chỉ đụng một DB trong một giờ, vậy silence cũng chỉ rộng chừng đó:

```bash
amtool silence add alertname=PostgresDown instance=db-1 \
  --duration=1h --author=oncall --comment="Bảo trì DB, ticket OPS-123"
```

Inhibit rule không hợp ở đây: nó cần một cảnh báo gốc đang bắn, và nằm lại trong config sau khi bảo trì xong.

## 2. Karma gom cảnh báo từ nhiều Alertmanager

Mỗi cluster một Alertmanager, nhưng trên Karma cảnh báo của chúng nằm cạnh nhau nên dễ nhận ra sự cố chung. Karma cũng hiện silence đang chạy và người tạo.

## 3. Rà soát cảnh báo để giảm alert fatigue

Mỗi tuần lọc cảnh báo bắn nhiều mà không ai làm gì, rồi sửa ngưỡng, hạ xuống warning hoặc xoá. Cái giữ lại nên báo theo thứ người dùng thấy, như tỉ lệ lỗi hay độ trễ, kèm `runbook_url`.

## Câu hỏi nối tiếp

- **Silence hết hạn khi sự cố chưa xong?** Cảnh báo bắn lại, buộc người trực phải xem.
- **Nhiều bản Alertmanager có chung silence không?** Có, các bản trong một cluster đồng bộ silence với nhau.
- **Bẫy:** Gia hạn silence hết tuần này qua tuần khác thay vì sửa rule, tới lúc lỗi thật thì không ai nghe. Xem [route, group, inhibit](https://steelreed.com/interview/devops/alertmanager-routing-grouping-inhibition/).
