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

Hai câu thường **không thật sự giống nhau**. Nghi phạm: **generic plan** của prepared statement, **kiểu tham số sai** làm mất index, **môi trường khác**, và thời gian **ngoài DB**.

```mermaid
flowchart TD
  J["Java chậm,<br/>psql nhanh"] --> G["Generic plan<br/>quanh lần gọi ~10"]
  J --> T["Kiểu tham số sai<br/>mất index"]
  J --> E["Môi trường khác<br/>transaction, setting, cache"]
  J --> O["Ngoài DB: chờ pool,<br/>fetch, map"]
```



**3 ý phải nói:**

1. Generic plan đến quanh lần gọi ~10.
2. Sai kiểu tham số làm mất index.
3. Đo trace trước khi kết luận.

## 1. Generic plan là gì?

Giống thợ may may sẵn một cỡ áo cho mọi khách: tiện, nhưng có khách mặc không vừa.

- pgjdbc chuyển sang **prepared statement phía server** từ lần chạy thứ 5.
- PostgreSQL lập plan riêng cho 5 lần đầu của statement đó; từ lần 6, nếu plan chung không đắt hơn nhiều, nó dùng **generic plan**: plan **không biết giá trị tham số**.
- Vì vậy từ Java, plan thường đổi quanh **lần gọi ~10**. Với cột lệch (`'PENDING'` 0,1%, `'DONE'` 99%), generic plan có thể quét cả bảng cho mọi giá trị.

```sql
SET plan_cache_mode = force_custom_plan;   -- thử ép plan riêng
```

## 2. Kiểu tham số làm mất index thế nào?

App gửi `BigDecimal` (`numeric`) cho cột `bigint`, hoặc MySQL so cột `varchar` với số: database **ép kiểu trên cột**, index bị bỏ. Kiểm bằng log tham số rồi chạy plan với đúng kiểu driver gửi.

## 3. Còn khác gì nữa?

| psql | Ứng dụng |
|---|---|
| Một câu riêng lẻ | trong transaction dài, có thể chờ lock |
| Cache đã nóng | cache lạnh |
| Chỉ đo câu SQL | cộng chờ pool, map dòng, N+1 |

## Câu hỏi nối tiếp

- **Lấy plan thật của câu từ ứng dụng?** Bật `auto_explain`, đối chiếu `pg_stat_statements`.
- **Sửa thế nào?** `plan_cache_mode` cho truy vấn đó, partial index, hoặc gửi tham số đúng kiểu.
- **Bẫy:** "Cùng câu SQL thì cùng plan." Tham số, kiểu dữ liệu và chế độ prepare làm plan khác hẳn.
