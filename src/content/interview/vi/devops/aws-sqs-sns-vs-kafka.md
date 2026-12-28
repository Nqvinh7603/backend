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

SQS là hàng đợi, mỗi message được một consumer lấy ra xử lý. SNS gửi một message tới mọi subscriber. Kafka giữ message lại để đọc lại được.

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

## 1. Visibility timeout và dead-letter queue trong SQS

Worker lấy message ra, SQS chưa xoá mà chỉ giấu nó đi trong khoảng visibility timeout, mặc định 30 giây. Worker làm xong thì gọi `DeleteMessage`. Nếu nó chết ở giây thứ 10, hết 30 giây message hiện lại và worker khác nhận.

Có đơn lỗi hoài vì dữ liệu hỏng. Đặt `maxReceiveCount` là 5 thì sau 5 lần nhận không xong, message chuyển sang dead-letter queue (DLQ) để người xem.

Vì message có thể tới hai lần, consumer phải idempotent. Standard queue còn có thể sai thứ tự; FIFO queue giữ thứ tự trong cùng message group.

## 2. Gửi một message tới nhiều service bằng SNS

Email và kho đọc chung một queue thì đơn nào email lấy, kho sẽ không thấy. Cho order service publish vào một SNS topic, rồi mỗi service đăng ký một queue riêng. Email hỏng thì kho vẫn chạy và mỗi bên tự retry.

## 3. Đọc lại message cũ bằng Kafka

SQS xoá message sau khi xử lý nên không đọc lại được. Kafka giữ message theo retention, consumer lùi offset là đọc lại được. Đổi lại, MSK cần người lo partition và dung lượng, SQS gần như không. Chỉ cần giao việc cho worker thì chọn SQS.

## Câu hỏi nối tiếp

- **Spring Boot nhận SQS thế nào?** Spring Cloud AWS với `@SqsListener`.
- **Giảm request rỗng?** Bật long polling, `WaitTimeSeconds` 20 giây.
- **SNS đã publish mà queue không có message?** Queue thiếu access policy cho topic `sqs:SendMessage`. Bên publish không thấy lỗi nào.
- **Bẫy:** Việc chạy 45 giây mà visibility timeout để 30 thì message hiện lại giữa chừng, kho trừ hàng hai lần.
