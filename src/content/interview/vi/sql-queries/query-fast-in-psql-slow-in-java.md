---
title: "Query chạy nhanh trong psql nhưng chậm khi chạy từ ứng dụng Java. Nguyên nhân có thể là gì?"
level: senior
access: pro
order: 430
tags: [performance, jdbc, prepared-statement]
posts: [sql-chay-the-nao-va-execution-plan]
related: [slow-query-investigation-sql, planner-row-estimate-statistics, why-index-not-used-sargable-query]
---

## Trả lời ngắn

Hai câu thường *không thực sự giống nhau*. Nghi phạm hàng đầu: prepared statement với plan generic (PostgreSQL chuyển sang generic plan sau 5 lần thực thi, không tối ưu cho giá trị lệch), ép kiểu tham số làm mất index (JDBC gửi `varchar`/`numeric` khác kiểu cột), và môi trường khác (transaction, `search_path`, timezone, `work_mem`, cache nóng hay lạnh). Ngoài ra là độ trễ ngoài DB: chờ connection pool, fetch và map hàng nghìn dòng.

## Giải thích sâu

**Generic plan:** JDBC PostgreSQL dùng server-side prepared statement sau `prepareThreshold = 5` lần. Từ lần thứ 6, nếu chi phí generic plan không tệ hơn nhiều custom plan trung bình, PostgreSQL dùng generic — plan không biết giá trị tham số. Với cột lệch (`status = 'PENDING'` chiếm 0.1%, `'DONE'` chiếm 99%), generic plan có thể chọn Seq Scan cho mọi giá trị. Tái hiện trong psql bằng `PREPARE` + `EXECUTE` 6 lần, hoặc đặt `plan_cache_mode = force_custom_plan` để thử.

**Kiểu dữ liệu tham số:** Hibernate bind `String` cho cột `uuid`/`bigint`, hoặc MySQL so `varchar` cột với tham số số → ép kiểu trên cột, index bị bỏ. Kiểm tra log tham số và plan với `$1::type` đúng như driver gửi. MySQL còn có bẫy charset/collation khác nhau giữa connection và cột.

**Môi trường:**

- psql chạy một câu riêng lẻ; ứng dụng chạy trong transaction dài, có thể chờ lock.
- `SET` khác nhau theo role/database (`work_mem`, `statement_timeout`).
- Lần đầu chạy từ app cache lạnh; lần thử trong psql cache đã nóng.

**Ngoài DB:** thời gian chờ `getConnection()`, Hibernate hydrate entity, N+1 lazy loading, `fetchSize` mặc định của PostgreSQL JDBC là tải *hết* kết quả vào bộ nhớ.

Cách điều tra chính xác: bật `auto_explain` (với `log_analyze`) để lấy plan *thật* của câu từ ứng dụng, đối chiếu `pg_stat_statements`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu được ngưỡng 5 lần và generic plan là điểm phân biệt senior.
- Hỏi tiếp: "Sửa thế nào?" → `plan_cache_mode` cho role/query, tách query theo giá trị lệch, partial index, đúng kiểu tham số.
- Đo trace để chắc chắn thời gian thực sự nằm trong DB.
- **Hiểu lầm thường gặp:** "cùng câu SQL thì cùng plan" — tham số, kiểu dữ liệu và chế độ prepare làm plan khác hẳn.
