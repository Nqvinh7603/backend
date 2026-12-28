---
title: "CQRS là gì, khi nào đáng dùng và khi nào là thừa?"
level: mid
access: pro
order: 280
subtopic: communication
tier: extended
tags: [cqrs, read-model, eventual-consistency]
posts: [microservices-ranh-gioi-service, replication-primary-replica-va-tach-doc-ghi]
related: [event-driven-architecture-pros-cons, sync-vs-async-service-communication, read-your-writes-replica-routing-spring]
quiz:
  question: "Một app quản lý danh mục CRUD đơn giản, đọc và ghi cùng dạng dữ liệu, tải thấp. Áp CQRS kèm event sourcing thì sao?"
  options:
    - "Nên làm, vì CQRS luôn bắt buộc đi kèm event sourcing"
    - "Nên làm, vì tách đọc ghi làm dữ liệu luôn nhất quán ngay"
    - "Thừa: gấp đôi độ phức tạp và thêm eventual consistency mà không được gì"
    - "Nên làm, vì tách mô hình càng sớm thì càng dễ scale về sau"
  answer: 2
  why: "CQRS đáng khi đọc và ghi có nhu cầu lệch rõ rệt; với CRUD nó chỉ thêm đồng bộ, debug hai nơi và eventual consistency. CQRS cũng không bắt buộc event sourcing, nên chọn mức thấp nhất đủ dùng."
  wrong:
    - "CQRS và event sourcing là hai pattern độc lập. Dùng CQRS với hai bảng trong cùng một DB vẫn được."
    - "Ngược lại: mô hình đọc được cập nhật sau mô hình ghi, nên thường là eventual consistency."
    - "Tải thấp, đọc ghi cùng dạng thì chưa có gì để scale. Tách sớm là trả phí phức tạp ngay cho nhu cầu chưa có."
---

## Trả lời ngắn

CQRS tách mô hình ghi khỏi mô hình đọc (dữ liệu gộp sẵn cho màn hình). Nên dùng khi nhu cầu đọc và ghi khác nhau rõ rệt; CRUD đơn giản thì thừa.

```mermaid
flowchart TD
  U["Client"] -->|"command"| W["Mô hình ghi<br/>ràng buộc, transaction"]
  W -->|"event hoặc CDC"| R["Mô hình đọc<br/>gộp sẵn cho màn hình"]
  U -->|"query"| R
```

**3 ý phải nói:**

1. Không bắt buộc event sourcing.
2. Chọn mức thấp nhất đủ dùng.
3. Cái giá: đọc có thể trễ vài giây.

## 1. Màn hình đọc và lệnh ghi cần dữ liệu khác dạng

Danh sách đơn cần tên khách, tổng tiền và trạng thái giao hàng, nên câu `SELECT` phải join bốn bảng. Lệnh đặt đơn thì cần bảng chuẩn hoá, constraint và transaction để không bán quá tồn kho.

Dùng chung một bộ bảng thì thêm index cho màn hình đọc sẽ làm mỗi lần ghi chậm hơn. CQRS cho mỗi bên một mô hình riêng.

## 2. Tách class trước, tách database sau

Phần lớn dự án chỉ cần tách class đọc và class ghi trên cùng một DB. Báo cáo chậm thì thêm bảng hoặc view riêng để đọc, vẫn trong DB đó.

Ghi vào PostgreSQL và đọc từ Elasticsearch chỉ đáng khi đọc gấp nhiều lần ghi và cần search, vì phải đồng bộ qua Kafka và debug ở hai nơi. Event sourcing là lựa chọn riêng, khi cần audit hoặc dựng lại trạng thái cũ.

## 3. Đơn vừa đặt chưa hiện trong danh sách

Khi đồng bộ bằng event, phía đọc có thể trễ vài giây so với phía ghi. Đây là eventual consistency. Trả luôn đơn vừa tạo trong response, hoặc cho user đó đọc từ phía ghi trong vài giây. Nên đặt cảnh báo độ trễ.

## Câu hỏi nối tiếp

- **Khi nào không nên?** CRUD đơn giản, domain còn đổi liên tục, hoặc nghiệp vụ không chịu được đọc trễ.
- **Read model hỏng thì sao?** Phát lại event hoặc nạp lại từ DB ghi; nên có sẵn công cụ rebuild.
- **Bẫy:** Có read replica chưa phải là CQRS. Replica chép nguyên các bảng của primary, nên câu join chậm vẫn phải join.
