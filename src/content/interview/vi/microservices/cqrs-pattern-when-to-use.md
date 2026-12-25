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

**CQRS** tách **mô hình ghi** khỏi **mô hình đọc** (dữ liệu gộp sẵn cho màn hình). Đáng dùng khi đọc và ghi **lệch rõ rệt**; CRUD đơn giản thì **thừa**.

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

## 1. Vì sao phải tách?

Giống nhà hàng: bếp (ghi) cần quy trình chặt, thực đơn (đọc) cần dễ xem.

- **Ghi** cần normalization, constraint, transaction.
- **Đọc** cần nhanh, lọc nhiều chiều, thường muốn dữ liệu gộp sẵn.

## 2. Có những mức nào?

| Mức | Cách làm | Hợp với |
|---|---|---|
| 1 | Cùng DB, tách class đọc và ghi | Phần lớn dự án |
| 2 | Cùng DB, bảng hoặc view riêng cho đọc | Báo cáo, trang tổng hợp |
| 3 | Hai kho: PostgreSQL ghi, Elasticsearch đọc, đồng bộ qua Kafka | Đọc gấp trăm lần ghi, cần search |
| 4 | Thêm event sourcing | Cần audit, dựng lại trạng thái |

## 3. Vừa đặt đơn xong mà danh sách chưa thấy?

Đó là **eventual consistency**: phía đọc cập nhật sau vài giây. Cách xử lý:

- Trả dữ liệu vừa ghi ngay trong response.
- Vài giây sau khi ghi, đọc của chính user đó đi vào phía ghi.
- Theo dõi độ trễ đồng bộ như một metric có cảnh báo.

## Câu hỏi nối tiếp

- **Khi nào không nên?** CRUD đơn giản, domain còn đổi liên tục, hoặc nghiệp vụ không chịu được đọc trễ.
- **Read model hỏng thì sao?** Dựng lại bằng cách phát lại event; nên có sẵn công cụ rebuild.
- **Bẫy:** "Dùng read replica là đã làm CQRS." Replica cùng một mô hình dữ liệu; CQRS là **mô hình khác** cho phía đọc.
