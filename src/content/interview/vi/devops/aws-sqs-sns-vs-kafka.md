---
status: hidden
title: "SQS, SNS và Kafka (MSK) khác nhau thế nào? Visibility timeout và DLQ là gì?"
level: junior
access: pro
order: 1320
subtopic: aws-ops
tags: [aws, sqs, sns, messaging]
related: [logs-metrics-traces-incident-debug]
quiz:
  question: "Một event đơn hàng cần tới cả service email và service kho, mỗi bên xử lý độc lập. Mô hình nào hợp?"
  options:
    - "Một SQS queue, cả hai service cùng đọc"
    - "Gọi HTTP lần lượt từng service trong cùng request"
    - "SNS topic, mỗi service có một SQS queue riêng subscribe"
    - "Hai service cùng polling một bảng RDS"
  answer: 2
  why: "SNS fan-out: một message tới nhiều queue, mỗi service tự lấy và retry riêng. Chung một queue thì message chỉ tới một consumer; gọi HTTP đồng bộ làm service này kéo theo service kia."
  wrong:
    - "Mỗi message trong một queue chỉ tới một consumer, nên bên email nhận thì bên kho không nhận."
    - "Gọi đồng bộ buộc đơn hàng chờ cả hai service; một bên chậm hay lỗi là request đặt hàng lỗi theo."
    - "Hai service dính chung một bảng thì không còn độc lập, và polling tốn query liên tục dù không có event."
---

## Trả lời ngắn

**SQS** là hàng đợi: producer gửi, một consumer lấy ra xử lý. **SNS** là loa phát thanh: một message tới nhiều subscriber.

```mermaid
flowchart LR
  O["Order service"] --> T["SNS topic"]
  T --> Q1["SQS: email"]
  T --> Q2["SQS: kho"]
  Q2 -.->|"lỗi nhiều lần"| D["DLQ"]
```

**3 ý phải nói:**

1. SQS tách và làm đệm giữa hai service.
2. SNS phát một message tới nhiều SQS.
3. Kafka khi cần giữ lịch sử và đọc lại.

## 1. Cách SQS hoạt động

- Standard queue giao **at-least-once**, có thể trùng và sai thứ tự: consumer phải idempotent.
- FIFO queue giữ thứ tự trong cùng message group.
- **Visibility timeout**: message được lấy ra sẽ ẩn trong N giây. Xử lý xong phải `DeleteMessage`, nếu không nó hiện lại và bị xử lý lần nữa.
- **DLQ**: sau `maxReceiveCount` lần lỗi, message sang DLQ để xem lại.

## 2. SQS hay Kafka (MSK)?

| | SQS | Kafka (MSK) |
|---|---|---|
| Message sau khi xử lý | bị xoá | giữ theo retention |
| Đọc lại | không | có, theo offset |
| Vận hành | gần như không | nặng hơn |

## Câu hỏi nối tiếp

- **Spring Boot nhận SQS thế nào?** Spring Cloud AWS với `@SqsListener`.
- **Giảm request rỗng?** Bật long polling, `WaitTimeSeconds` 20 giây.
- **SNS đã publish mà queue không có message?** Queue thiếu access policy cho topic `sqs:SendMessage`. Bên publish không thấy lỗi nào.
- **Bẫy:** xử lý lâu hơn visibility timeout, message hiện lại và bị xử lý hai lần.
