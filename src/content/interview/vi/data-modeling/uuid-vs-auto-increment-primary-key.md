---
title: "Chọn khoá chính: auto-increment, UUIDv4 hay UUIDv7/ULID? Vì sao UUIDv4 làm chậm InnoDB?"
level: mid
access: pro
order: 150
subtopic: schema-basics
tags: [primary-key, uuid, innodb]
posts: [database-phan-3, database, index-ben-trong-b-tree-clustered-heap]
related: [clustered-index-vs-heap-table, primary-key-vs-unique-key, how-database-index-works-btree]
quiz:
  question: "Bảng InnoDB lớn dùng UUIDv4 làm khoá chính; insert chậm dần khi index vượt RAM. Vì sao?"
  options:
    - "So sánh UUID 16 byte chậm hơn số nên CPU thành nút cổ chai"
    - "InnoDB khoá cả bảng khi khoá chính không tăng dần"
    - "Khoá ngẫu nhiên rơi vào vị trí bất kỳ của B+tree: page split, ghi đĩa ngẫu nhiên"
    - "UUIDv4 hay bị trùng nên DB phải kiểm unique nhiều lần"
  answer: 2
  why: "PK của InnoDB là clustered index, nên insert ngẫu nhiên phải nạp và tách page khắp cây. Khoá tăng dần (bigint, UUIDv7) luôn ghi vào cuối cây; chi phí so sánh CPU không phải vấn đề chính."
---

## Trả lời ngắn

**UUIDv4 ngẫu nhiên** nên mỗi insert rơi vào **vị trí bất kỳ** của B+tree: page split liên tục, ghi đĩa ngẫu nhiên; **InnoDB tệ nhất** vì PK là clustered index. Mặc định **`bigint` identity**; cần id phân tán thì **UUIDv7/ULID**.

```mermaid
flowchart TD
  I["INSERT id mới"] --> T{"Loại id?"}
  T -->|"bigint, UUIDv7"| E["Ghi vào page cuối<br/>page đầy, tuần tự"]
  T -->|"UUIDv4"| R["Page bất kỳ"]
  R --> S["Page split liên tục<br/>index to gần gấp đôi"]
```

**3 ý phải nói:**

1. **UUIDv4 làm B+tree phân mảnh**, chậm khi index vượt RAM; **InnoDB** chịu nặng nhất vì clustered PK nằm trong mọi secondary index.
2. Mặc định **`bigint`**; sinh phía client hoặc phân tán thì **UUIDv7/ULID** (tiền tố thời gian, gần tăng dần), nhưng lộ thời điểm tạo.
3. Lưu UUID **nhị phân** (`BINARY(16)`/`uuid`), không dùng `VARCHAR(36)`.

## 1. So sánh ba loại id?

| Tiêu chí | `bigint` auto-increment | UUIDv4 | UUIDv7 / ULID |
|---|---|---|---|
| Kích thước | 8 byte | 16 byte (36 nếu lưu `char`) | 16 byte |
| Thứ tự chèn | Tăng dần | Ngẫu nhiên | Tăng theo thời gian |
| Sinh ở client | Không | Có | Có |
| Lộ thông tin | Đoán được số lượng, id kế | Không | Lộ thời điểm tạo |
| Gộp giữa DB/shard | Đụng nhau | Không | Không |

## 2. Khác biệt lớn cỡ nào?

- **Bảng nhỏ**: không đáng kể.
- **Index vượt buffer pool** (hàng chục triệu dòng): UUIDv4 có thể làm insert **chậm vài lần**, index **to khoảng gấp đôi** do phân mảnh.
- **PostgreSQL** bị ít hơn (heap không thứ tự), nhưng index PK vẫn chịu cùng vấn đề.

## 3. Lưu và sinh UUID thế nào?

- **Lưu nhị phân**: `uuid` ở PostgreSQL, `BINARY(16)` ở MySQL (`UUID_TO_BIN(uuid, 1)` hoán vị bit thời gian cho v1).
- **Sinh v7**: PostgreSQL 18 có `uuidv7()` sẵn; Java dùng thư viện như `uuid-creator`; Hibernate 7 có `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)`.
- **Id công khai khó đoán, PK vẫn gọn**: PK `bigint` nội bộ + cột `public_id` UUID có unique index.

## Câu hỏi nối tiếp

- **Sinh id trong hệ phân tán?** UUIDv7, Snowflake (timestamp + node + sequence), hoặc cấp dải id theo block.
- **`UuidGenerator.Style.TIME` có phải v7?** Không, đó là UUID v1.
- **Bẫy:** Lưu UUID dạng `VARCHAR(36)`: tốn hơn gấp đôi dung lượng, so sánh chậm hơn kiểu nhị phân.
