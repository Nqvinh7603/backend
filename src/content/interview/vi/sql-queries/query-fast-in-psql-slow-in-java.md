---
title: "Query chạy nhanh trong psql nhưng chậm khi chạy từ ứng dụng Java. Nguyên nhân có thể là gì?"
level: senior
access: max
order: 570
subtopic: query-tuning
tier: extended
tags: [performance, jdbc, prepared-statement]
posts: [sql-chay-the-nao-va-execution-plan]
related: [slow-query-investigation-sql, planner-row-estimate-statistics, why-index-not-used-sargable-query]
quiz:
  question: "Cùng một query, psql chạy 5 ms; từ app Java vài lần đầu cũng nhanh rồi chậm hẳn từ khoảng lần thứ 10. Nghi phạm hàng đầu?"
  options:
    - "Prepared statement chuyển sang generic plan, không còn tối ưu theo tham số"
    - "JVM chưa JIT xong, các lần sau chạy lại bằng interpreter"
    - "Cache của database đầy sau 10 lần nên phải đọc đĩa"
    - "HikariCP đóng connection sau 10 lần dùng rồi mở lại"
  answer: 0
  why: "pgjdbc prepare server-side từ lần 5, PostgreSQL thử 5 custom plan rồi có thể chuyển sang generic plan quanh lần gọi ~10. Generic plan không biết giá trị tham số nên có thể chọn sai index hay kiểu join; JIT thì chỉ làm nhanh hơn."
  wrong:
    - "JIT chỉ làm code nhanh dần theo số lần chạy. Nó không giải thích được việc chậm hẳn đi từ lần thứ 10."
    - "Cache của database giữ lại các page hay đọc. Chạy lại cùng một query chỉ làm cache ấm hơn."
    - "HikariCP không đếm số lần dùng. Connection bị thay theo thời gian (`maxLifetime`), không phải sau 10 lần."
---

## Trả lời ngắn

Hai lần chạy thường không giống nhau: generic plan của prepared statement, tham số sai kiểu làm mất index, môi trường khác, hoặc thời gian nằm ngoài database.

```mermaid
flowchart TD
  J["Java chậm,<br/>psql nhanh"] --> G["Generic plan<br/>quanh lần gọi ~10"]
  J --> T["Kiểu tham số sai<br/>mất index"]
  J --> E["Môi trường khác<br/>transaction, setting, cache"]
  J --> O["Ngoài DB: chờ pool,<br/>fetch, map"]
```

**3 ý phải nói:**

1. Generic plan đến quanh lần gọi 10.
2. Sai kiểu tham số làm mất index.
3. Đo trace trước khi kết luận.

## 1. PostgreSQL chuyển sang generic plan quanh lần gọi thứ 10

Chín lần gọi đầu mất 5 ms, từ lần thứ 10 chậm hẳn. Mốc đó do hai bộ đếm cộng lại:

- Từ lần chạy thứ 5, pgjdbc chuyển câu lệnh sang prepared statement phía server.
- PostgreSQL lập plan riêng cho 5 lần chạy đầu của statement đó. Từ lần thứ 6, nó dùng generic plan nếu plan này không đắt hơn nhiều.

Generic plan không biết giá trị tham số. Cột `status` có 0,1% `'PENDING'` và 99% `'DONE'` thì nó có thể quét cả bảng ngay cả khi bạn hỏi `'PENDING'`. Ép plan riêng để kiểm chứng:

```sql
SET plan_cache_mode = force_custom_plan;   -- thử ép plan riêng
```

## 2. Gửi `BigDecimal` cho cột `bigint` làm mất index

`BigDecimal` sang PostgreSQL thành `numeric`. Để so sánh, database ép cột `bigint` sang `numeric`, nên không dùng được index trên cột đó. MySQL cũng vậy khi so cột `varchar` với một số. Xem log tham số, rồi chạy `EXPLAIN` với đúng kiểu driver gửi.

## 3. Thời gian chờ pool, chờ lock và map dòng

Psql chỉ đo một câu SQL, thường trên cache đã ấm. Trong ứng dụng, câu đó có thể nằm trong transaction dài, chờ lock. Ngoài ra còn lúc chờ connection từ pool và map dòng thành object, có khi kèm N+1. Trace chỉ ra phần nào lâu.

## Câu hỏi nối tiếp

- **Lấy plan thật của câu từ ứng dụng thế nào?** Bật `auto_explain`, đối chiếu với `pg_stat_statements`.
- **Sửa thế nào?** Gửi tham số đúng kiểu, đặt `plan_cache_mode` cho truy vấn đó, hoặc thêm partial index.
- **Bẫy:** Dán câu SQL vào psql thấy nhanh rồi loại trừ database. Tham số, kiểu dữ liệu và chế độ prepare có thể làm đổi plan.
