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

CloudWatch gom log và số đo của hệ thống trên AWS. Logs là chữ, metrics là số theo thời gian, alarm theo dõi metric và báo khi vượt ngưỡng.

```mermaid
flowchart LR
  A["App stdout"] --> L["Logs"]
  E["EC2 / ALB / RDS"] --> M["Metrics"]
  M --> W["Alarm"]
  W --> S["SNS: email / Slack"]
```

**3 ý phải nói:**

1. App ghi stdout, agent đẩy vào Logs.
2. Metric có sẵn hoặc tự gửi.
3. Alarm báo qua SNS.

## 1. Tìm log theo `traceId` bằng Logs Insights

Khách báo đơn hàng lỗi, bạn có `traceId` trong response. Mỗi app thường có một log group, bên trong mỗi instance hay task ghi một log stream. Mở Logs Insights trên group đó, lọc theo `traceId` là ra các dòng của đúng request ấy, dù nó chạy ở máy nào.

Log group mới tạo giữ log mãi mãi. Bạn trả tiền lưu theo dung lượng, nên đặt retention ngay từ đầu.

## 2. Metric có sẵn và metric phải tự gửi

CPU của EC2, số request và số lỗi 5xx của ALB có sẵn. Memory của EC2 thì không, phải cài CloudWatch agent mới thấy. Số riêng của nghiệp vụ, như đơn hàng mỗi phút, thì app gửi lên bằng Micrometer.

## 3. Alarm 5xx kẹt ở INSUFFICIENT_DATA

Alarm có ba trạng thái: OK, ALARM và INSUFFICIENT_DATA. Đặt ngưỡng kèm số điểm liên tiếp, chẳng hạn 5 điểm mỗi điểm một phút, để một phút lỗi lẻ không gửi cảnh báo.

Metric 5xx của ALB chỉ có điểm khi có lỗi. Lúc mọi thứ êm thì không có dữ liệu, alarm sẽ nằm ở INSUFFICIENT_DATA hoặc không tự về OK. Đặt `TreatMissingData` là `notBreaching` để coi khoảng trống đó là bình thường.

## Câu hỏi nối tiếp

- **Theo một request qua nhiều service?** Dùng X-Ray hoặc OpenTelemetry.
- **Log tốn tiền vì đâu?** Chủ yếu vì số GB ghi vào, nên đừng bật DEBUG trên production.
- **Bẫy:** Chỉ đặt alarm CPU thì lúc DB treo, request lỗi hàng loạt mà CPU vẫn thấp và không ai được báo. Cần thêm alarm 5xx và latency.
