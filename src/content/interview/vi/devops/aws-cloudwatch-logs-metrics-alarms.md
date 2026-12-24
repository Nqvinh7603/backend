---
status: hidden
title: "CloudWatch dùng để làm gì? Logs, metrics và alarm khác nhau thế nào?"
level: junior
access: pro
order: 1310
subtopic: aws-ops
tags: [aws, cloudwatch, observability]
related: [logs-metrics-traces-incident-debug, logging-levels-stdout-structured]
quiz:
  question: "Bạn muốn được báo khi tỷ lệ 5xx của ALB cao liên tục 5 phút. Nên dùng gì?"
  options:
    - "Logs Insights chạy tay mỗi sáng"
    - "CloudWatch alarm trên metric 5xx, gửi thông báo qua SNS"
    - "Tăng retention của log group"
    - "Bật thêm log level DEBUG"
  answer: 1
  why: "Alarm theo dõi một metric theo ngưỡng và số điểm liên tiếp, rồi gửi SNS tới email hoặc Slack. Logs Insights để điều tra, retention và log level không tạo ra cảnh báo."
  wrong:
    - "Logs Insights là công cụ truy vấn để điều tra; chạy tay mỗi sáng thì lỗi lúc 2 giờ đêm đến sáng mới biết."
    - "Retention chỉ quyết định log được giữ bao lâu, không theo dõi hay báo gì."
    - "DEBUG chỉ làm log nhiều hơn và tốn tiền hơn, vẫn không ai được báo khi 5xx tăng."
---

## Trả lời ngắn

CloudWatch là nơi AWS gom log và số đo của hệ thống, rồi báo động khi có vấn đề. **Logs** là chữ, **metrics** là số, **alarm** theo dõi metric.

```mermaid
flowchart LR
  A["App stdout"] --> L["Logs"]
  E["EC2 / ALB / RDS"] --> M["Metrics"]
  M --> W["Alarm"]
  W --> S["SNS: email / Slack"]
```

**3 ý phải nói:**

1. App ghi log ra stdout, agent đẩy vào Logs.
2. Metric có sẵn (CPU) và custom (Micrometer).
3. Alarm gửi SNS tới email hoặc Slack.

## 1. Logs

- Log group theo app, log stream theo instance hoặc task.
- Retention mặc định là không bao giờ xoá: nhớ đặt, vì tính tiền theo dung lượng.
- **Logs Insights** để query log, ví dụ lọc theo `traceId`.

## 2. Metrics

- Có sẵn: CPU của EC2, request count và 5xx của ALB.
- Memory không có sẵn, cần CloudWatch agent.
- Số đo riêng (đơn hàng mỗi phút) đẩy từ Micrometer.

## 3. Alarm

Đặt ngưỡng cùng số điểm liên tiếp để tránh báo nhảy. Trạng thái: OK, ALARM, INSUFFICIENT_DATA. Metric thưa như 5xx chỉ có điểm khi có lỗi: đặt `TreatMissingData` là `notBreaching`, nếu không alarm kẹt ở INSUFFICIENT_DATA hoặc không tự về OK.

## Câu hỏi nối tiếp

- **Trace request qua nhiều service?** X-Ray hoặc OpenTelemetry.
- **Log tốn tiền vì đâu?** Tính theo GB ghi vào, nên đừng bật DEBUG trên production.
- **Bẫy:** chỉ đặt alarm CPU mà không có alarm 5xx và latency. CPU thấp vẫn có thể hỏng.
