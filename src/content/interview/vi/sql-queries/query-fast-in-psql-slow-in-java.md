---
title: "Query chạy nhanh trong psql nhưng chậm khi chạy từ ứng dụng Java. Nguyên nhân có thể là gì?"
level: senior
access: pro
order: 560
subtopic: query-tuning
tags: [performance, jdbc, prepared-statement]
posts: [sql-chay-the-nao-va-execution-plan]
related: [slow-query-investigation-sql, planner-row-estimate-statistics, why-index-not-used-sargable-query]
---

## Trả lời ngắn

Hai câu thường **không thật sự giống nhau**. Ba nghi phạm hàng đầu: **generic plan** của prepared statement (không tối ưu cho giá trị lệch), **kiểu tham số sai** làm mất index, và **môi trường khác** (transaction, setting, cache). Ngoài ra là thời gian **ngoài DB**: chờ pool, fetch và map hàng nghìn dòng.

## 1. Generic plan là gì?

pgjdbc chuyển sang **server-side prepared statement** sau `prepareThreshold = 5` lần. Từ lần thứ 6, nếu plan chung (generic) không đắt hơn nhiều so với plan riêng trung bình, PostgreSQL dùng **generic plan**: plan không biết giá trị tham số.

Với cột lệch (`status = 'PENDING'` chiếm 0,1%, `'DONE'` chiếm 99%), generic plan có thể chọn **Seq Scan cho mọi giá trị**.

```sql
PREPARE q(text) AS SELECT * FROM orders WHERE status = $1;
EXECUTE q('PENDING');   -- chạy 6 lần để thấy plan đổi
SET plan_cache_mode = force_custom_plan;   -- thử ép plan riêng
```

## 2. Kiểu tham số làm mất index thế nào?

- Hibernate bind `String` cho cột `uuid` hoặc `bigint`; MySQL so cột `varchar` với tham số số. Database **ép kiểu trên cột**, index bị bỏ.
- MySQL còn bẫy **charset/collation** khác nhau giữa connection và cột.
- Kiểm bằng log tham số, rồi chạy plan với `$1::type` đúng như driver gửi.

## 3. Môi trường khác nhau ở đâu?

| psql | Ứng dụng |
|---|---|
| Một câu riêng lẻ | Trong transaction dài, có thể chờ lock |
| Setting của bạn | `SET` theo role/database (`work_mem`, `statement_timeout`) |
| Cache đã nóng | Lần đầu cache lạnh |

## 4. Thời gian ngoài DB nằm ở đâu?

- Chờ `getConnection()` từ pool.
- Hibernate hydrate entity, **N+1** lazy loading.
- `fetchSize` mặc định của pgjdbc là **tải hết** kết quả vào bộ nhớ.

## Tóm tắt

- "Cùng câu SQL" thường khác tham số, kiểu và chế độ prepare.
- Sau 5 lần, PostgreSQL có thể dùng generic plan.
- Kiểu tham số sai làm ép kiểu trên cột, mất index.
- Kiểm môi trường: transaction, setting, cache.
- Đo trace để chắc thời gian nằm trong DB.

## Câu hỏi nối tiếp

- **Lấy plan thật của câu từ ứng dụng thế nào?** Bật `auto_explain` (với `log_analyze`), đối chiếu `pg_stat_statements`.
- **Sửa thế nào?** `plan_cache_mode` cho role/truy vấn, tách truy vấn theo giá trị lệch, partial index, bind đúng kiểu.
- **Bẫy:** "Cùng câu SQL thì cùng plan." Tham số, kiểu dữ liệu và chế độ prepare làm plan khác hẳn.
