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

Bật **JDBC batch** (`hibernate.jdbc.batch_size=50`), dùng id **`SEQUENCE`** thay vì `IDENTITY`, và **`flush()` + `clear()` theo lô**. `IDENTITY` bắt Hibernate INSERT ngay từng dòng để lấy id nên **batch bị tắt**.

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
3. Hàng triệu dòng thì dùng `COPY` hoặc `JdbcTemplate.batchUpdate`.

## 1. Vì sao job 1 triệu dòng chậm dần rồi hết bộ nhớ?

Giống gom thư vào một cái túi mà không bao giờ đổ: mọi entity đã lưu **nằm lại trong persistence context** (bộ nhớ đệm của phiên làm việc), và mỗi lần flush Hibernate lại duyệt cả túi.

```java
for (int i = 0; i < rows.size(); i++) {
    em.persist(toEntity(rows.get(i)));
    if (i % 50 == 49) { em.flush(); em.clear(); }   // đổ túi mỗi 50 dòng
}
```

## 2. Chọn kiểu id thế nào?

| Kiểu id | Batch insert | Ghi chú |
|---|---|---|
| `IDENTITY` (tự tăng) | Không | đơn giản |
| `SEQUENCE`, `allocationSize = 50` | Có | một lần gọi lấy 50 id |
| UUIDv7 sinh ở app | Có | tăng theo thời gian, index không bị phân mảnh |

MySQL không có sequence: import lớn đi thẳng JDBC batch với `rewriteBatchedStatements=true`. Insert xen kẽ nhiều loại entity thì thêm `hibernate.order_inserts=true`, không thì lô bị cắt vụn.

## 3. Nhanh tới mức nào?

| Cách | Tốc độ tham khảo |
|---|---|
| Từng câu, tự commit | 1–3 nghìn dòng/giây |
| JDBC batch | 10–50 nghìn dòng/giây |
| `COPY` (PostgreSQL) | hàng trăm nghìn dòng/giây |

## Câu hỏi nối tiếp

- **Đọc lô lớn thì sao?** Đọc theo keyset (`where id > :last limit 1000`), không dùng `OFFSET`, commit theo lô.
- **Biết batch có chạy thật không?** Bật log driver hoặc datasource-proxy: một lần gửi nhiều dòng.
- **Bẫy:** "`saveAll()` là batch insert." Nó chỉ gọi `save` trong vòng lặp; batch do cấu hình và kiểu id quyết định.
