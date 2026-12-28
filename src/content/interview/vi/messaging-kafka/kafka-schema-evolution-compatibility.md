---
title: "Producer thêm, bỏ hoặc đổi tên một field trong message Kafka. Làm sao không làm gãy consumer đang chạy?"
level: senior
access: max
order: 550
subtopic: reliable-processing
tier: extended
tags: [kafka, schema-registry, avro, compatibility]
posts: [spring-kafka-spring-amqp-thuc-chien]
related: [kafka-poison-pill-retry-dlq, kafka-dual-write-outbox, sync-vs-async-service-communication, contract-testing-vs-e2e-tests]
quiz:
  question: "Topic dùng Schema Registry, mode BACKWARD. Bạn thêm field `discount` vào schema Avro. Cách nào được chấp nhận, deploy theo thứ tự nào?"
  options:
    - "Thêm field bắt buộc không có default, deploy producer trước"
    - "Thêm field có default, nâng consumer trước rồi mới tới producer"
    - "Thêm kiểu gì cũng được vì Avro luôn tự bỏ qua field lạ"
    - "Phải tạo topic mới cho mỗi lần schema có thêm field"
  answer: 1
  why: "BACKWARD nghĩa là schema mới đọc được dữ liệu cũ: field mới cần default để điền cho message cũ. Consumer nâng trước đọc được cả message cũ lẫn mới."
  wrong:
    - "Registry từ chối schema này: field không có default thì schema mới không đọc được message cũ."
    - "Avro bỏ qua được field thừa, nhưng field thiếu trong message cũ thì phải có default. Registry cũng chặn thay đổi không tương thích."
    - "Thêm field có default là thay đổi tương thích, dùng tiếp topic cũ được. Topic mới chỉ cần khi thay đổi phá vỡ."
---

## Trả lời ngắn

Message cũ còn trong topic, service deploy lệch giờ, nên schema phải tương thích. Schema Registry từ chối thay đổi phá vỡ lúc đăng ký.

| Mode | Bảo đảm | Deploy trước |
|---|---|---|
| `BACKWARD` (mặc định) | schema mới đọc được dữ liệu cũ | consumer |
| `FORWARD` | schema cũ đọc được dữ liệu mới | producer |
| `FULL` | cả hai chiều | bên nào cũng được |

**3 ý phải nói:**

1. Chỉ thêm field có default; đổi tên là xoá cộng thêm.
2. Mode quyết định nâng consumer hay producer trước.
3. Phá vỡ thật thì sang topic `v2`.

## 1. Đổi tên field `amount` là xoá field cũ và thêm field mới

Producer đổi field `amount` của event `OrderCreated` thành `total` rồi deploy, trong khi consumer vẫn dùng schema cũ. Avro khớp field theo tên nên consumer không tìm thấy `amount`. Field này có default thì consumer nhận default và tính sai tiền, không có thì lỗi giải mã.

Thêm field có default thì an toàn: gặp message cũ thiếu `discount`, consumer mới tự điền default. Xoá field vốn có default cũng an toàn. Đổi kiểu `int` sang `string` thì phá vỡ.

## 2. Schema Registry so schema mới với bản trước

Producer đăng ký schema trước khi gửi. Registry so nó với bản trước theo mode đã đặt, không hợp thì trả lỗi và message không được ghi. Nên kiểm cả trong CI.

Mỗi message chỉ mang schema id. Consumer dùng id để lấy đúng schema lúc ghi.

## 3. Thay đổi phá vỡ cần topic `orders.v2`

Cho producer ghi cả hai topic trong lúc consumer chuyển dần sang `v2`. Không còn ai đọc topic cũ thì bỏ nó.

## Câu hỏi nối tiếp

- **Chỉ có JSON, không có registry?** Consumer bỏ qua field lạ, field mới luôn optional, thêm contract test.
- **`BACKWARD` khác `BACKWARD_TRANSITIVE`?** `TRANSITIVE` so với mọi bản cũ thay vì chỉ bản ngay trước. Cần khi topic giữ dữ liệu lâu.
- **Bẫy:** Đổi tên field như refactor nội bộ thì consumer kẹt ở message không giải mã được; xem [poison pill và DLQ](https://steelreed.com/interview/messaging-kafka/kafka-poison-pill-retry-dlq/).
