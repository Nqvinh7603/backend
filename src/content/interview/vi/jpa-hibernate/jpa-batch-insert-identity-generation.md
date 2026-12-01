---
title: "Insert hay xử lý hàng triệu dòng bằng JPA thế nào cho nhanh? Vì sao IDENTITY làm mất batch insert?"
level: senior
access: pro
order: 550
subtopic: queries-performance
tags: [batch, performance, id-generation]
posts: [orm-va-jpa, jpa-persistence-context-va-n-plus-1]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
quiz:
  question: "Đã đặt `hibernate.jdbc.batch_size=50`, entity dùng `GenerationType.IDENTITY`. `saveAll()` 10.000 entity thì INSERT được gửi thế nào?"
  options:
    - "200 lô, mỗi lô 50 câu INSERT"
    - "Từng INSERT một, vì phải INSERT ngay mới biết id"
    - "Một câu INSERT nhiều dòng duy nhất"
    - "Lỗi khởi động vì `IDENTITY` không hợp với `batch_size`"
  answer: 1
  why: "Với `IDENTITY`, id chỉ có sau khi INSERT, nên Hibernate phải INSERT ngay từng dòng và tắt batching. Dùng `SEQUENCE` có `allocationSize` thì batch mới có hiệu lực."
---

## Trả lời ngắn

Bật **JDBC batching** (`hibernate.jdbc.batch_size=50`, `order_inserts=true`), dùng id **`SEQUENCE`** thay vì `IDENTITY`, và **`flush()` + `clear()` theo lô**. `IDENTITY` buộc Hibernate INSERT ngay từng dòng để lấy id, nên **batching bị tắt**.

```mermaid
flowchart TD
  P["persist từng entity"] --> I{"Chiến lược id?"}
  I -->|"IDENTITY"| N["INSERT ngay từng dòng<br/>mất batch"]
  I -->|"SEQUENCE hoặc UUID"| B["gom 50 câu<br/>một JDBC batch"]
  B --> F["flush + clear mỗi lô"]
  F --> C["context không phình"]
```

**3 ý phải nói:**

1. Bật **`batch_size`** + **`order_inserts`**; `saveAll()` tự nó **không phải** batch insert.
2. Dùng **`SEQUENCE`** có `allocationSize` hoặc **UUIDv7**, không `IDENTITY`; **`flush()` + `clear()`** mỗi lô để tránh OOM.
3. Hàng triệu dòng thì bỏ ORM: **`JdbcTemplate.batchUpdate`**, **`COPY`** (PostgreSQL) hoặc `LOAD DATA` (MySQL).

## 1. Vì sao job 1 triệu dòng bị OOM và chậm dần?

Mọi entity đã persist **nằm lại trong first-level cache**. Mỗi lần flush, dirty checking lại duyệt toàn bộ context: càng về sau càng chậm, rồi hết heap.

```java
for (int i = 0; i < rows.size(); i++) {
    em.persist(toEntity(rows.get(i)));
    if (i % 50 == 49) { em.flush(); em.clear(); }   // context luôn nhỏ
}
```

## 2. Chọn chiến lược id thế nào?

| Chiến lược | Batch insert | Ghi chú |
|---|---|---|
| `IDENTITY` (auto increment) | Không, qua Hibernate | Đơn giản |
| `SEQUENCE` + pooled (`allocationSize = 50`) | Có | Một lần gọi sequence cấp 50 id; mặc định trên PostgreSQL |
| UUID sinh ở app | Có | Dùng UUIDv7 (tăng theo thời gian) để B-tree không phân mảnh như UUIDv4 |

MySQL không có sequence: `IDENTITY` cho ghi lẻ, import lớn đi qua JDBC batch với **`rewriteBatchedStatements=true`**.

## 3. Đọc lô lớn thì sao?

- **Stream/cursor**: `Stream<T>` kèm fetch size, `ScrollableResults`.
- **Keyset**: `where id > :last order by id limit 1000`, không dùng `OFFSET`.
- **Commit theo lô** để transaction không quá dài.

## 4. Nhanh tới mức nào?

Số tham khảo (tuỳ phần cứng):

| Cách | Tốc độ |
|---|---|
| Từng câu, autocommit | ~1–3 nghìn dòng/s |
| JDBC batch | 10–50 nghìn dòng/s |
| `COPY` | Hàng trăm nghìn dòng/s |

## Câu hỏi nối tiếp

- **Job batch cần restart, skip dòng lỗi?** Spring Batch với chunk-oriented step.
- **Job lớn có dùng chung pool với API được không?** Nên tách pool, để job không giành hết connection.
- **Kiểm tra batch có chạy thật không?** Log của JDBC driver hoặc datasource-proxy: thấy một lần gửi nhiều dòng.
- **Bẫy:** "`saveAll()` là batch insert." Nó chỉ gọi `save` trong vòng lặp; batch hay không do cấu hình JDBC và chiến lược id.

::::deep[UUIDv7 trong Hibernate và PostgreSQL]
Hibernate có `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)` để sinh UUIDv7 ở app. PostgreSQL 18 có thêm hàm `uuidv7()` nếu muốn DB sinh. UUIDv7 có phần đầu là timestamp, nên dòng mới luôn chèn vào cuối index, giống id tăng dần, trong khi UUIDv4 ngẫu nhiên làm page index bị tách liên tục.
::::
