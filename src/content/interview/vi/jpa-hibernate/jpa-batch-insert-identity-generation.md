---
title: "Insert hay xử lý hàng triệu dòng bằng JPA thế nào cho nhanh? Vì sao IDENTITY làm mất batch insert?"
level: senior
access: pro
order: 150
tags: [batch, performance, id-generation]
posts: [orm-va-jpa, jpa-persistence-context-va-n-plus-1]
related: [jpa-persistence-context-first-level-cache, jpa-dirty-checking-flush-commit]
---

## Trả lời ngắn

Bật JDBC batching (`hibernate.jdbc.batch_size=50`, `order_inserts=true`), dùng id `SEQUENCE` có `allocationSize` thay vì `IDENTITY`, và `flush()` + `clear()` theo từng lô để persistence context không phình to. `IDENTITY` buộc Hibernate INSERT ngay từng dòng để lấy id do DB sinh, nên batching bị tắt. Với hàng triệu dòng, bỏ ORM, dùng `JdbcTemplate.batchUpdate`, `COPY` (PostgreSQL) hoặc `LOAD DATA` (MySQL).

## Giải thích sâu

Batch job 1 triệu dòng bằng JPA bị OOM và chậm dần vì mọi entity đã load/persist nằm lại trong first-level cache; mỗi lần flush, dirty checking lại duyệt toàn bộ context, nên càng về sau càng chậm, rồi hết heap.

```java
for (int i = 0; i < rows.size(); i++) {
    em.persist(toEntity(rows.get(i)));
    if (i % 50 == 49) { em.flush(); em.clear(); }
}
```

Chọn chiến lược id:

- `IDENTITY` (auto increment): đơn giản, nhưng không batch insert được qua Hibernate.
- `SEQUENCE` + pooled optimizer (`allocationSize = 50`): một lần gọi sequence cấp 50 id, batch tốt. Mặc định trên PostgreSQL.
- UUID: sinh ở app, không cần round trip; dùng UUIDv7 (tăng dần theo thời gian) để tránh phân mảnh B-tree như UUIDv4.
- MySQL không có sequence: dùng `IDENTITY` cho đường ghi lẻ, còn import lớn đi qua JDBC batch với `rewriteBatchedStatements=true`.

Đọc lô lớn: dùng stream/cursor (`Stream<T>` kèm fetch size, `ScrollableResults`) hoặc phân trang keyset (`where id > :last order by id limit 1000`) thay vì `OFFSET`. Chia commit theo lô để transaction không quá dài.

## Mẹo trả lời / Câu hỏi nối tiếp

- Con số tham khảo: insert từng câu autocommit ~1–3 nghìn dòng/s; JDBC batch 10–50 nghìn dòng/s; `COPY` hàng trăm nghìn dòng/s (tuỳ phần cứng).
- Ý Senior: Spring Batch với chunk-oriented step cho restart/skip; tách job khỏi pool connection của API.
- **Hiểu lầm thường gặp:** `saveAll()` là batch insert. Nó chỉ gọi `save` trong vòng lặp; batch hay không do cấu hình JDBC và chiến lược id.
