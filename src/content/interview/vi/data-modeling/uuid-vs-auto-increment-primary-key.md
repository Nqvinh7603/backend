---
title: "Chọn primary key: auto-increment, UUIDv4 hay UUIDv7/ULID? Vì sao UUIDv4 làm chậm InnoDB?"
level: mid
access: pro
order: 150
subtopic: schema-basics
tags: [primary-key, uuid, innodb]
posts: [database-phan-3, database, index-ben-trong-b-tree-clustered-heap]
related: [clustered-index-vs-heap-table, primary-key-vs-unique-key, how-database-index-works-btree]
quiz:
  question: "Bảng InnoDB lớn dùng UUIDv4 làm primary key; insert chậm dần khi index vượt RAM. Vì sao?"
  options:
    - "So sánh UUID 16 byte chậm hơn số nên CPU thành bottleneck"
    - "InnoDB lock cả bảng khi primary key không tăng dần"
    - "Khoá ngẫu nhiên rơi vào vị trí bất kỳ của B+tree: page split, ghi đĩa ngẫu nhiên"
    - "UUIDv4 hay bị trùng nên DB phải kiểm unique nhiều lần"
  answer: 2
  why: "PK của InnoDB là clustered index, nên insert ngẫu nhiên phải nạp và tách page khắp cây. Khoá tăng dần (bigint, UUIDv7) luôn ghi vào cuối cây; chi phí so sánh CPU không phải vấn đề chính."
  wrong:
    - "So sánh 16 byte có đắt hơn một chút, nhưng không giải thích được việc chậm dần đúng lúc index vượt RAM; đó là I/O đĩa."
    - "InnoDB khoá theo dòng dù khoá tăng dần hay ngẫu nhiên; không có chuyện khoá cả bảng vì thứ tự của primary key."
    - "UUIDv4 có 122 bit ngẫu nhiên nên trùng gần như không thể xảy ra; mỗi insert chỉ kiểm unique một lần."
---

## Trả lời ngắn

**UUIDv4 ngẫu nhiên** nên mỗi insert rơi vào **vị trí bất kỳ** trong cây index: tách trang liên tục, ghi đĩa ngẫu nhiên. Mặc định dùng **`bigint` tự tăng**; cần sinh id ở nhiều nơi thì **UUIDv7**.

```mermaid
flowchart TD
  I["INSERT id mới"] --> T{"Loại id?"}
  T -->|"bigint, UUIDv7"| E["Ghi vào page cuối<br/>page đầy, tuần tự"]
  T -->|"UUIDv4"| R["Page bất kỳ"]
  R --> S["Page split liên tục<br/>page chỉ đầy khoảng 70%"]
```

**3 ý phải nói:**

1. UUIDv4 làm index phân mảnh.
2. UUIDv7 tăng dần theo thời gian.
3. Lưu UUID dạng nhị phân.

## 1. Vì sao UUIDv4 làm chậm InnoDB?

Giống xếp sách lên kệ theo thứ tự: sách mới luôn đặt cuối kệ thì nhanh; sách mới chèn vào giữa thì phải dịch cả dãy, kệ đầy thì tách kệ.

InnoDB lưu cả bảng theo thứ tự primary key (clustered index). Khoá ngẫu nhiên phải nạp và tách trang khắp cây; khi index vượt RAM, insert có thể **chậm vài lần**, và page chỉ đầy khoảng 70% nên index **to hơn hẳn**. PostgreSQL bị nhẹ hơn nhưng index primary key vẫn chịu.

## 2. So sánh ba loại id?

| Tiêu chí | `bigint` tự tăng | UUIDv4 | UUIDv7 |
|---|---|---|---|
| Kích thước | 8 byte | 16 byte | 16 byte |
| Thứ tự chèn | tăng dần | ngẫu nhiên | tăng theo thời gian |
| Sinh ở client | không | có | có |
| Lộ thông tin | đoán được id kế | không | lộ thời điểm tạo |

## 3. Lưu và sinh UUID thế nào?

- **Lưu nhị phân**: `uuid` ở PostgreSQL, `BINARY(16)` ở MySQL; `VARCHAR(36)` tốn hơn gấp đôi.
- **Sinh v7**: PostgreSQL 18 có `uuidv7()`; Hibernate 7 có `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)`.
- Muốn id công khai khó đoán: primary key `bigint` nội bộ + cột `public_id` UUID có unique index.

## Câu hỏi nối tiếp

- **Sinh id trong hệ phân tán?** UUIDv7, hoặc Snowflake (thời gian + mã máy + số thứ tự).
- **`UuidGenerator.Style.TIME` có phải v7?** Không, đó là UUID v1.
- **Bẫy:** Lưu UUID dạng `VARCHAR(36)`: tốn hơn gấp đôi dung lượng, so sánh chậm hơn kiểu nhị phân.
