---
title: "Insert hay xử lý hàng triệu dòng bằng JPA thế nào cho nhanh? Vì sao IDENTITY làm mất batch insert?"
level: senior
access: max
order: 560
subtopic: queries-performance
tier: extended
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
  wrong:
    - "Đó là kết quả khi dùng `SEQUENCE`. Với `IDENTITY`, Hibernate tắt batching vì cần id ngay sau từng INSERT."
    - "Hibernate không tự gộp entity thành một INSERT nhiều dòng; batch của JDBC là gửi nhiều câu lệnh trong một lượt."
    - "App vẫn khởi động bình thường; `batch_size` chỉ lặng lẽ không có tác dụng với các INSERT dùng `IDENTITY`."
---

## Trả lời ngắn

Đặt `hibernate.jdbc.batch_size=50`, dùng id `SEQUENCE`, `flush()` và `clear()` sau mỗi lô. `IDENTITY` buộc Hibernate INSERT ngay từng dòng để lấy id nên mất batch.

```mermaid
flowchart TD
  P["persist từng entity"] --> I{"Chiến lược id?"}
  I -->|"IDENTITY"| N["INSERT từng dòng<br/>mất batch"]
  I -->|"SEQUENCE / UUID"| B["gom 50 câu<br/>một lần gửi"]
  B --> F["flush + clear mỗi lô"]
```

**3 ý phải nói:**

1. `saveAll()` tự nó không phải batch insert.
2. Dùng `SEQUENCE` hoặc UUIDv7, không dùng `IDENTITY`.
3. Hàng triệu dòng: `COPY` hoặc `JdbcTemplate.batchUpdate`.

## 1. Persistence context phình to làm job import chậm dần

Job import 1 triệu dòng chạy nhanh lúc đầu, càng về sau càng chậm rồi hết bộ nhớ. Mọi entity đã `persist` đều nằm lại trong persistence context, và mỗi lần flush Hibernate phải duyệt hết chúng để tìm thay đổi. Vì vậy cứ 50 dòng thì đẩy xuống DB rồi xoá context:

```java
for (int i = 0; i < rows.size(); i++) {
    em.persist(toEntity(rows.get(i)));
    if (i % 50 == 49) { em.flush(); em.clear(); }   // ghi xuống DB, bỏ 50 entity khỏi context
}
```

## 2. `IDENTITY` cần INSERT xong mới có id

Hibernate phải biết id ngay khi `persist`. Với cột tự tăng, chỉ DB biết số đó sau khi INSERT, nên từng câu phải đi riêng và `batch_size` không có tác dụng.

`SEQUENCE` với `allocationSize = 50` lấy trước 50 id trong một lần gọi, rồi gom được 50 câu INSERT. UUIDv7 sinh ở app cũng gom được, và vì tăng theo thời gian nên index ít phân mảnh. Trên PostgreSQL nên chọn `SEQUENCE`.

MySQL không có sequence, nên import lớn thì dùng thẳng JDBC batch với `rewriteBatchedStatements=true`. Insert xen kẽ nhiều loại entity thì bật thêm `hibernate.order_inserts=true` để lô không bị cắt nhỏ.

## 3. Khi nào bỏ JPA để dùng `COPY`

Số tham khảo, tuỳ máy: gửi từng câu tự commit được 1–3 nghìn dòng/giây, JDBC batch 10–50 nghìn, `COPY` của PostgreSQL hàng trăm nghìn. Dữ liệu chỉ cần đổ vào bảng, không cần logic của entity, thì dùng `COPY`.

## Câu hỏi nối tiếp

- **Đọc lô lớn thì sao?** Đọc theo keyset (`where id > :last limit 1000`), không dùng `OFFSET`, commit theo lô.
- **Biết batch có chạy thật không?** Bật log driver hoặc datasource-proxy, xem một lần gửi có nhiều dòng không.
- **Bẫy:** `saveAll()` chỉ gọi `save` trong vòng lặp. Thiếu `batch_size` hoặc dùng `IDENTITY` thì 10.000 entity vẫn là 10.000 lần gửi.
