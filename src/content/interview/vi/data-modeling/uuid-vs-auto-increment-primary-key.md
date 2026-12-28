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

Mặc định dùng `bigint` tự tăng. Cần sinh id ở nhiều nơi thì dùng UUIDv7. UUIDv4 ngẫu nhiên nên insert rơi vào chỗ bất kỳ trong index, gây tách page và ghi đĩa ngẫu nhiên.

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

## 1. Vì sao UUIDv4 gây page split trong InnoDB

InnoDB xếp cả bảng theo thứ tự primary key (clustered index). Id tự tăng luôn lớn nhất, nên dòng mới vào page cuối, đang nằm sẵn trong RAM.

Với UUIDv4, dòng mới có thể thuộc bất kỳ page nào. Page đầy phải tách đôi, nên về lâu dài mỗi page chỉ đầy khoảng 70% và index to hơn hẳn. Khi index vượt RAM, insert thường phải đọc page từ đĩa lên trước, có thể chậm đi vài lần.

PostgreSQL nhẹ hơn vì chỉ index của key bị vậy, bảng thì không.

## 2. Khi nào dùng UUIDv7 thay `bigint`

`bigint` chỉ 8 byte, nhưng phải đợi DB cấp số và người ngoài đoán được id kế tiếp. Nhiều service cần tự sinh id trước khi insert thì UUIDv7 đáng giá 16 byte của nó: phần đầu là thời gian nên id mới vẫn vào gần cuối cây. ULID cũng vậy. Cả hai để lộ thời điểm tạo.

Muốn id công khai khó đoán thì giữ `bigint` làm primary key, thêm cột `public_id` kiểu UUID có unique index.

## 3. Khai báo cột UUID và sinh UUIDv7

PostgreSQL có kiểu `uuid`, MySQL dùng `BINARY(16)`. Hàm `uuidv7()` có sẵn từ PostgreSQL 18. Bên Hibernate 7 thì đặt `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)` lên field id.

## Câu hỏi nối tiếp

- **Sinh id trong hệ phân tán còn cách nào?** Snowflake: ghép thời gian, mã máy và số thứ tự vào 64 bit.
- **`UuidGenerator.Style.TIME` có phải v7 không?** Không, đó là UUID v1.
- **Bẫy:** Lưu UUID bằng `VARCHAR(36)`. 36 ký tự thay cho 16 byte, và ở InnoDB mỗi index phụ lại chép thêm một bản key đó.
