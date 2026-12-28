---
title: "Đã validate ở tầng Java rồi, có cần NOT NULL, CHECK, FK, UNIQUE trong database nữa không?"
level: mid
access: pro
order: 140
subtopic: schema-basics
tags: [constraints, data-integrity]
posts: [database-bai-tap-thu-vien, database-erd-join-group-by, bai-tap-sql-e-learning]
related: [primary-key-vs-unique-key, why-index-not-used-sargable-query, sql-ddl-dml-delete-truncate-drop, check-then-act-race-get-or-create]
quiz:
  question: "Service kiểm `existsByEmail` rồi mới insert user. Hai request cùng email đến đồng thời, DB không có `UNIQUE`. Kết quả?"
  options:
    - "Chỉ một request thành công vì đã kiểm tồn tại trước khi insert"
    - "`@Transactional` mặc định khiến hai request chạy tuần tự nên không trùng"
    - "JPA phát hiện trùng email trong persistence context và báo lỗi"
    - "Cả hai có thể cùng qua bước kiểm và insert trùng; chỉ `UNIQUE` trong DB chặn được"
  answer: 3
  why: "Check-then-insert có khe hở giữa lúc kiểm và lúc ghi; hai request cùng thấy chưa có. Transaction mặc định không tuần tự hoá việc này, chỉ constraint mới chặn nguyên tử."
  wrong:
    - "Hai request kiểm cùng lúc, đều thấy chưa có email, rồi cả hai cùng insert."
    - "`@Transactional` không xếp hàng các request: mỗi request một transaction, chạy song song trên connection riêng."
    - "Persistence context là riêng của từng transaction và theo dõi entity theo id; nó không thấy request kia sắp insert gì."
---

## Trả lời ngắn

Có. Validation Java chỉ canh một đường vào. Constraint trong database canh mọi đường vào, kể cả hai request ghi cùng lúc.

```mermaid
sequenceDiagram
  participant A as Request A
  participant B as Request B
  participant DB as Database
  A->>DB: email đã có? không
  B->>DB: email đã có? không
  A->>DB: INSERT ok
  B->>DB: INSERT bị UNIQUE chặn
```

**3 ý phải nói:**

1. Java cho lỗi thân thiện, DB giữ luật thật.
2. Kiểm rồi mới insert hỏng khi chạy song song.
3. `CASCADE` chỉ trong cùng một khối dữ liệu.

## 1. `UNIQUE` chặn dữ liệu trùng khi request chạy đồng thời

Hai request cùng email tới server gần như đồng thời. Cả hai gọi `existsByEmail`, cả hai nhận "chưa có", rồi cả hai insert. Không có `UNIQUE` thì bảng có hai user trùng email. Câu [check-then-act và get-or-create](https://steelreed.com/interview/transactions/check-then-act-race-get-or-create/) đi sâu hơn vào khe hở này.

Script sửa tay và service khác ghi thẳng vào database cũng không đi qua validation Java. Luật phức tạp hơn vẫn giao cho database được:

```sql
-- "một cuốn sách chỉ có một phiếu mượn đang mở" (PostgreSQL)
CREATE UNIQUE INDEX uq_open_loan ON loan(book_id) WHERE returned_at IS NULL;
```

MySQL không có index có điều kiện, nên dùng cột sinh (generated column) rồi đặt unique lên cột đó.

## 2. Đổi lỗi constraint thành 409

Cứ insert, trùng thì Spring ném `DataIntegrityViolationException`, bắt lại và trả 409 kèm câu dễ hiểu. Exception này cũng bao cả lỗi `NOT NULL` và FK, nên xem tên constraint trước khi báo "email đã dùng". Validation Java vẫn giữ, để email sai định dạng bị báo ngay mà chưa cần chạm database.

## 3. Chọn `ON DELETE CASCADE` hay `RESTRICT`

Đặt `ON DELETE CASCADE` ở `user → payment` thì xoá user là mất luôn lịch sử thanh toán. Chỗ này dùng `RESTRICT` để database chặn lệnh xoá. `CASCADE` hợp với `order → order_item`, nơi dòng con vô nghĩa khi thiếu cha.

## Câu hỏi nối tiếp

- **Có bỏ FK cho nhanh không?** Chỉ ở hệ rất lớn hoặc đã chia shard, và phải bù bằng job đối soát.
- **Lưu trạng thái bằng gì?** `varchar` kèm `CHECK (status IN (...))`. Trạng thái cần thêm thuộc tính thì làm bảng tham chiếu và FK.
- **Bẫy:** Bọc bước kiểm và insert trong `@Transactional` vẫn trùng. Ở READ COMMITTED, hai transaction không thấy dòng chưa commit của nhau.
