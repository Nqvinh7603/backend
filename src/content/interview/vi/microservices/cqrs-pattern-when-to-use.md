---
title: "CQRS là gì, khi nào đáng dùng và khi nào là thừa?"
level: mid
access: free
order: 230
subtopic: communication
tags: [cqrs, read-model, eventual-consistency]
posts: [microservices-ranh-gioi-service, replication-primary-replica-va-tach-doc-ghi]
related: [event-driven-architecture-pros-cons, sync-vs-async-service-communication, read-your-writes-replica-routing-spring]
---

## Trả lời ngắn

**CQRS** (Command Query Responsibility Segregation) tách **mô hình ghi** (command: tạo, huỷ đơn; tối ưu cho ràng buộc và transaction) khỏi **mô hình đọc** (query: dữ liệu gộp sẵn, tối ưu cho màn hình). Hai bên có thể chung DB hoặc khác DB, đồng bộ qua **event hoặc CDC**. Đáng dùng khi đọc và ghi có nhu cầu **rất khác nhau**; với CRUD đơn giản thì nó **gấp đôi độ phức tạp** mà không đổi được gì.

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

## Tóm tắt

- Tách mô hình ghi (ràng buộc) và mô hình đọc (tốc độ).
- Bốn mức, từ tách class tới event sourcing; chọn mức thấp nhất đủ dùng.
- Giá phải trả: đồng bộ, eventual consistency, debug ở hai nơi.
- Đọc lệch ghi rõ rệt và truy vấn phức tạp thì đáng; CRUD thì thừa.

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
