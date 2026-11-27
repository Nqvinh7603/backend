---
title: "Chọn khoá chính: auto-increment, UUIDv4 hay UUIDv7/ULID? Vì sao UUIDv4 làm chậm InnoDB?"
level: senior
access: pro
order: 360
tags: [primary-key, uuid, innodb]
posts: [database-phan-3, database, index-ben-trong-b-tree-clustered-heap]
related: [clustered-index-vs-heap-table, primary-key-vs-unique-key, how-database-index-works-btree]
---

## Trả lời ngắn

UUIDv4 hoàn toàn ngẫu nhiên, nên mỗi lần insert rơi vào một vị trí bất kỳ của B+tree: page split liên tục, page chỉ đầy ~50–70%, working set không vừa buffer pool và ghi đĩa ngẫu nhiên. Trong InnoDB còn tệ hơn vì PK là clustered index và bị nhân vào mọi secondary index. Mặc định tôi dùng `bigint` identity; cần id sinh phía client hoặc phân tán thì dùng UUIDv7/ULID — có tiền tố thời gian nên gần như tăng dần.

## Giải thích sâu

| | `bigint` auto-increment | UUIDv4 | UUIDv7 / ULID |
|---|---|---|---|
| Kích thước | 8 byte | 16 byte (36 nếu lưu `char`) | 16 byte |
| Thứ tự chèn | Tăng dần | Ngẫu nhiên | Tăng theo thời gian |
| Sinh ở client | Không | Có | Có |
| Lộ thông tin | Đoán được số lượng, id kế tiếp | Không | Lộ thời điểm tạo |
| Merge giữa DB/shard | Đụng | Không | Không |

Với bảng nhỏ, khác biệt không đáng kể. Khi index vượt buffer pool (hàng chục triệu dòng), UUIDv4 có thể làm tốc độ insert giảm vài lần và index to gấp ~2 lần do fragmentation; PostgreSQL bị ảnh hưởng ít hơn (heap không có thứ tự) nhưng index PK vẫn chịu cùng vấn đề.

Lựa chọn thực tế:

- Lưu UUID ở dạng nhị phân: `uuid` ở PostgreSQL, `BINARY(16)` ở MySQL (`UUID_TO_BIN(uuid, 1)` cho v1 hoán vị bit thời gian).
- Muốn id công khai khó đoán mà vẫn giữ PK gọn: PK `bigint` nội bộ + cột `public_id` UUID có unique index.
- PostgreSQL 18 có `uuidv7()` sẵn; trên Java dùng thư viện như `uuid-creator`, Hibernate 7 có `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)` (còn `TIME` là kiểu UUID v1, không phải v7).

## Mẹo trả lời / Câu hỏi nối tiếp

- Giải thích cơ chế (page split, buffer pool) thay vì chỉ nói "UUID chậm" là ý senior.
- Hỏi tiếp: "Sinh id trong hệ phân tán?" → UUIDv7, Snowflake (timestamp + node + sequence), hoặc cấp dải id theo block.
- Nhắc rủi ro lộ thời điểm tạo của UUIDv7 nếu id là công khai.
- **Hiểu lầm thường gặp:** lưu UUID dạng `VARCHAR(36)` — tốn hơn gấp đôi dung lượng và so sánh chậm hơn kiểu nhị phân.
