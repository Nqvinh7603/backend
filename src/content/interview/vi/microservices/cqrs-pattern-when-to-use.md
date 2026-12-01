---
title: "CQRS là gì, khi nào đáng dùng và khi nào là thừa?"
level: mid
access: free
order: 260
subtopic: communication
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
---

## Trả lời ngắn

**CQRS** tách **mô hình ghi** (command; ràng buộc, transaction) khỏi **mô hình đọc** (query; dữ liệu gộp sẵn cho màn hình), đồng bộ qua **event hoặc CDC**. Đáng dùng khi đọc và ghi có nhu cầu **rất khác nhau**; với CRUD đơn giản nó **gấp đôi độ phức tạp**.

```mermaid
flowchart TD
  U["Client"] -->|"command"| W["Mô hình ghi<br/>ràng buộc, transaction"]
  W -->|"event hoặc CDC"| R["Mô hình đọc<br/>gộp sẵn cho màn hình"]
  U -->|"query"| R
```

**3 ý phải nói:**

1. Tách **mô hình ghi** (chuẩn hoá, ACID) khỏi **mô hình đọc** (phi chuẩn hoá, nhanh); **không bắt buộc event sourcing**.
2. Có **bốn mức**, từ tách class cùng DB tới event sourcing; **chọn mức thấp nhất** đủ giải quyết vấn đề.
3. Giá phải trả: **eventual consistency**, đồng bộ, debug hai nơi; đáng khi đọc/ghi **lệch rõ rệt**, CRUD thì thừa.

## 1. Vì sao phải tách?

- **Ghi** cần chuẩn hoá, ràng buộc, transaction ACID.
- **Đọc** cần nhanh, lọc nhiều chiều, full-text, thường muốn **phi chuẩn hoá**.
- Một mô hình cho cả hai thì truy vấn dashboard JOIN 8 bảng **tranh tài nguyên** với transaction ghi.

## 2. Có những mức áp dụng nào?

| Mức | Cách làm | Hợp với |
|---|---|---|
| 1 | Cùng DB, tách class: entity JPA để ghi, DTO + SQL riêng để đọc | Phần lớn dự án |
| 2 | Cùng DB, bảng hoặc materialized view riêng cho đọc | Báo cáo, trang tổng hợp |
| 3 | Hai kho: PostgreSQL ghi, Elasticsearch/MongoDB đọc, đồng bộ qua Kafka/Debezium | Đọc gấp hàng trăm lần ghi, cần search |
| 4 | CQRS + event sourcing: kho ghi là chuỗi event, kho đọc là projection | Audit, cần dựng lại trạng thái |

Bắt đầu từ mức thấp nhất giải quyết được vấn đề.

## 3. Vừa đặt đơn xong mà danh sách chưa thấy?

Đó là **eventual consistency** giữa hai mô hình. Cách xử lý:

- Trả dữ liệu vừa ghi ngay trong response của command.
- **Read-your-writes**: vài giây sau khi ghi, đọc của chính user đó đi vào phía ghi.
- Cập nhật lạc quan trên UI.
- Theo dõi **độ trễ đồng bộ** (lag) như một metric có alert.

## 4. Khi nào không nên?

- CRUD đơn giản, tỉ lệ đọc/ghi gần nhau.
- Domain còn đang đổi liên tục: sửa hai mô hình cho mỗi thay đổi.
- Nghiệp vụ không chấp nhận đọc trễ dù vài giây.

## Câu hỏi nối tiếp

- **CQRS có bắt buộc event sourcing?** Không; đa số hệ thống CQRS lưu trạng thái hiện tại bình thường.
- **Read model hỏng thì sao?** Dựng lại bằng cách phát lại event hoặc snapshot + CDC; nên có sẵn công cụ rebuild.
- **Bẫy:** "Dùng read replica là đã làm CQRS." Replica cùng một mô hình dữ liệu; CQRS là **mô hình khác** cho phía đọc.

::::deep[Đồng bộ phía đọc: event hay CDC, và những lỗi hay gặp]
**Event từ ứng dụng** (qua outbox) mang ý nghĩa nghiệp vụ (`OrderShipped`), hợp khi nhiều service cùng dùng. **CDC** (Debezium đọc WAL/binlog) không cần sửa code ghi, nhưng event là "hàng X đổi cột Y", consumer phải tự hiểu nghiệp vụ.

Lỗi hay gặp khi dựng projection:

- Xử lý event **không idempotent**: event lặp làm cộng tổng hai lần. Lưu version hoặc id event đã áp dụng.
- **Lệch thứ tự** giữa các thực thể khác partition: bỏ qua event có version cũ hơn bản đang có.
- Đổi schema read model mà không có đường **rebuild song song** (dựng index mới, chuyển alias, xoá cũ).
::::
