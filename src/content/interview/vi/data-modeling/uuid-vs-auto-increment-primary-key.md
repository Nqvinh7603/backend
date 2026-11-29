---
title: "Chọn khoá chính: auto-increment, UUIDv4 hay UUIDv7/ULID? Vì sao UUIDv4 làm chậm InnoDB?"
level: senior
access: pro
order: 160
subtopic: schema-basics
tags: [primary-key, uuid, innodb]
posts: [database-phan-3, database, index-ben-trong-b-tree-clustered-heap]
related: [clustered-index-vs-heap-table, primary-key-vs-unique-key, how-database-index-works-btree]
---

## Trả lời ngắn

**UUIDv4 hoàn toàn ngẫu nhiên**, nên mỗi lần insert rơi vào **vị trí bất kỳ** của B+tree: page split liên tục, page chỉ đầy khoảng 50–70%, working set không vừa buffer pool, ghi đĩa ngẫu nhiên. **InnoDB còn tệ hơn** vì PK là clustered index và nằm trong mọi secondary index. Mặc định dùng **`bigint` identity**; cần id sinh phía client hoặc phân tán thì dùng **UUIDv7/ULID** (có tiền tố thời gian, gần như tăng dần).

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

## Tóm tắt

- UUIDv4 làm B+tree phân mảnh, chậm khi index vượt RAM.
- InnoDB chịu nặng nhất vì clustered PK.
- Mặc định `bigint`; phân tán thì UUIDv7/ULID.
- Lưu UUID nhị phân, không dùng `VARCHAR(36)`.
- UUIDv7 lộ thời điểm tạo.

## Câu hỏi nối tiếp

- **Sinh id trong hệ phân tán?** UUIDv7, Snowflake (timestamp + node + sequence), hoặc cấp dải id theo block.
- **`UuidGenerator.Style.TIME` có phải v7?** Không, đó là UUID v1.
- **Bẫy:** Lưu UUID dạng `VARCHAR(36)`: tốn hơn gấp đôi dung lượng, so sánh chậm hơn kiểu nhị phân.
