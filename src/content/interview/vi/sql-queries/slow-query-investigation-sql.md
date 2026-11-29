---
title: "Một API đột nhiên chậm, bạn điều tra phần SQL thế nào?"
level: mid
access: pro
order: 550
subtopic: query-tuning
tags: [performance, troubleshooting, explain]
posts: [database-phan-3, sql-chay-the-nao-va-execution-plan]
related: [explain-vs-explain-analyze, planner-row-estimate-statistics, query-fast-in-psql-slow-in-java]
---

## Trả lời ngắn

Đi **từ triệu chứng tới nguyên nhân**: xác nhận chậm thật ở DB (trace), tìm câu tốn nhất theo **tổng thời gian**, kiểm tra **N+1**, rồi `EXPLAIN (ANALYZE, BUFFERS)` với tham số thật. Song song hỏi **"gần đây có gì thay đổi?"**: deploy, dữ liệu tăng, lock, thống kê, tài nguyên.

## 1. Chậm thật sự nằm ở đâu?

Trace (OpenTelemetry, APM) tách thời gian thành:

- **DB**: câu SQL chạy lâu.
- **Chờ connection pool**: HikariCP `pending` cao, là vấn đề khác hẳn.
- **Code**: map dữ liệu, gọi dịch vụ khác.

## 2. Có phải N+1 không?

Một request sinh **1 truy vấn danh sách + N truy vấn chi tiết**, thường do lazy loading của JPA. Dấu hiệu: hàng trăm câu giống nhau mỗi request. Sửa bằng `JOIN FETCH`, `@EntityGraph`, batch fetching, hoặc một câu `IN (...)`.

## 3. Tìm câu tốn nhất thế nào?

```sql
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
```

Trong plan, tìm: **Seq Scan** bảng lớn, `rows` ước lượng lệch, nested loop `loops` khổng lồ, `Sort` tràn đĩa (`external merge`), `Heap Fetches` cao.

## 4. Nếu plan không có lỗi thì sao?

| Nguyên nhân | Cách thấy |
|---|---|
| Lock | `pg_stat_activity` với `wait_event_type = 'Lock'`, `pg_blocking_pids()`; MySQL `performance_schema.data_lock_waits` |
| Bộ nhớ thiếu | Cache hit ratio < 99%, `Innodb_buffer_pool_reads` tăng so với `read_requests` |
| Bloat, autovacuum chậm | `pg_stat_user_tables`, kích thước bảng tăng bất thường |
| Tài nguyên bão hoà | CPU, I/O của server DB |

Một transaction quên commit có thể chặn cả bảng.

## 5. Sửa xong thì làm gì?

**Đổi một thứ mỗi lần**, đo lại p95, thêm test hiệu năng hoặc cảnh báo để lần sau phát hiện sớm.

## Tóm tắt

- Trace trước: DB, pool hay code?
- Kiểm N+1.
- Xếp truy vấn theo tổng thời gian, đọc `EXPLAIN (ANALYZE, BUFFERS)`.
- Không phải plan: lock, bộ nhớ, bloat, tài nguyên.
- Đổi từng thứ, đo lại.

## Câu hỏi nối tiếp

- **Bắt plan thật ở production thế nào?** `auto_explain` với ngưỡng, ví dụ 500 ms.
- **Buffer pool InnoDB nên lớn cỡ nào?** Đủ chứa working set, thường 50–75% RAM của server DB chuyên dụng.
- **Bẫy:** "Chậm thì thêm index." Nguyên nhân có thể là lock, N+1, pool cạn hay thống kê, không liên quan index.
