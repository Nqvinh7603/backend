---
title: "Một API đột nhiên chậm, bạn điều tra phần SQL thế nào?"
level: mid
access: pro
order: 420
tags: [performance, troubleshooting, explain]
posts: [database-phan-3, sql-chay-the-nao-va-execution-plan]
related: [explain-vs-explain-analyze, planner-row-estimate-statistics, query-fast-in-psql-slow-in-java]
---

## Trả lời ngắn

Đi từ triệu chứng đến nguyên nhân: xác nhận chậm ở database (APM, trace), tìm câu SQL tốn nhất theo tổng thời gian (`pg_stat_statements`, slow query log), kiểm tra số lượng query mỗi request (N+1), rồi `EXPLAIN (ANALYZE, BUFFERS)` câu đó với tham số thật. Song song xem có gì *thay đổi*: deploy mới, dữ liệu tăng, lock, thống kê, tài nguyên server.

## Giải thích sâu

**1. Khoanh vùng:** trace (OpenTelemetry, APM) cho biết thời gian nằm ở DB, ở chờ connection pool, hay ở code. Chờ pool (HikariCP `pending` cao) là vấn đề khác với query chậm.

**2. N+1:** một request sinh 1 query lấy danh sách + N query lấy chi tiết — thường do lazy loading của JPA. Dấu hiệu: hàng trăm query giống nhau mỗi request. Sửa: `JOIN FETCH`, `@EntityGraph`, batch fetching, hoặc một query `IN (...)`.

**3. Tìm query:**

```sql
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
```

**4. Phân tích plan:** Seq Scan trên bảng lớn, ước lượng rows lệch, nested loop với `loops` khổng lồ, `Sort` tràn đĩa (`external merge`), `Heap Fetches` cao.

**5. Không phải lỗi plan:**

- **Lock:** `pg_stat_activity` với `wait_event_type = 'Lock'`, `pg_blocking_pids()`; MySQL `performance_schema.data_lock_waits`. Một transaction quên commit có thể chặn cả bảng.
- **Bộ nhớ:** cache hit ratio giảm. Với InnoDB, buffer pool nên chứa được working set (thường 50–75% RAM của server DB chuyên dụng); dấu hiệu quá nhỏ: `Innodb_buffer_pool_reads` tăng so với `read_requests`, hit ratio < 99%, I/O đọc cao.
- **Bloat, autovacuum** không theo kịp, I/O hoặc CPU bão hoà.

**6. Sửa và xác minh:** đổi một thứ một lần, đo lại p95, thêm test hiệu năng hoặc cảnh báo.

## Mẹo trả lời / Câu hỏi nối tiếp

- Câu hỏi đầu tiên luôn là "gần đây có gì thay đổi?".
- Bật `auto_explain` với ngưỡng (ví dụ 500 ms) để bắt plan thật ở production.
- Nhắc xếp theo tổng thời gian thay vì query chậm nhất là ý senior.
- **Hiểu lầm thường gặp:** "chậm thì thêm index" — nguyên nhân có thể là lock, N+1, pool cạn, hoặc thống kê, không liên quan index.
