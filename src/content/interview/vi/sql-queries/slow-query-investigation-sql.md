---
title: "Một API đột nhiên chậm, bạn điều tra phần SQL thế nào?"
level: mid
access: pro
order: 550
subtopic: query-tuning
tags: [performance, troubleshooting, explain]
posts: [database-phan-3, sql-chay-the-nao-va-execution-plan]
related: [explain-vs-explain-analyze, planner-row-estimate-statistics, query-fast-in-psql-slow-in-java]
quiz:
  question: "Một API đột nhiên chậm. Bước đầu tiên hợp lý nhất khi điều tra phần SQL là gì?"
  options:
    - "Thêm index cho mọi cột trong `WHERE` của các query liên quan"
    - "Xem trace để chắc thời gian nằm ở DB, không phải ở pool hay code"
    - "Tăng kích thước connection pool rồi theo dõi tiếp"
    - "Chạy `VACUUM FULL` cho mọi bảng mà API đó đọc"
  answer: 1
  why: "Trace trước để biết chậm ở DB, chờ pool hay code; sau đó mới kiểm N+1 và đọc `EXPLAIN (ANALYZE, BUFFERS)`. Thêm index hay tăng pool khi chưa biết nguyên nhân là đoán mò, có thể làm tệ hơn."
  wrong:
    - "Đây là đoán mò khi chưa biết thời gian có nằm ở DB không. Index thừa còn làm mọi lệnh ghi chậm thêm."
    - "Nếu gốc là query chậm hay code giữ connection lâu, pool to hơn chỉ dồn thêm tải vào DB."
    - "`VACUUM FULL` khoá hẳn bảng, chặn cả đọc lẫn ghi, nên API ngừng phục vụ hẳn. Và chưa có gì cho thấy bảng bị phình."
---

## Trả lời ngắn

Xem trace để biết thời gian nằm ở DB, ở chỗ chờ pool hay ở code. Kiểm N+1, tìm câu tốn nhất theo tổng thời gian, rồi đọc `EXPLAIN ANALYZE`. Hỏi thêm gần đây đã đổi gì.

```mermaid
flowchart TD
  T["Trace: DB,<br/>pool hay code?"] --> N["Kiểm N+1"]
  N --> S["Xếp query theo<br/>tổng thời gian"]
  S --> E["EXPLAIN ANALYZE, BUFFERS<br/>tham số thật"]
  E -->|"plan ổn"| L["Lock, bộ nhớ,<br/>bloat, tài nguyên"]
  E -->|"plan lỗi"| F["Sửa từng thứ,<br/>đo lại"]
```

**3 ý phải nói:**

1. Trace trước, rồi kiểm N+1.
2. Xếp theo tổng thời gian.
3. Đổi từng thứ, đo lại.

## 1. Đọc trace để tách thời gian SQL, chờ pool và code

Mở trace của đúng request chậm (OpenTelemetry, APM) và xem span nào dài nhất. Span SQL dài thì đi tiếp vào database. Request chờ lâu trước câu SQL đầu tiên và HikariCP báo `pending` cao là đang đợi connection. Cả hai đều ngắn thì thời gian nằm ở code.

## 2. N+1 làm một request sinh hàng trăm câu SQL giống nhau

Dấu hiệu là một câu lấy danh sách, theo sau là hàng loạt câu chỉ khác `id`. Thường do JPA lazy loading. Từng câu đều nhanh nên log slow query không bắt được. Gộp lại bằng `JOIN FETCH`, `@EntityGraph` hoặc một câu `IN (...)`.

## 3. Tìm câu tốn nhất bằng `pg_stat_statements`

```sql
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
```

Xếp theo tổng vì câu 2 ms chạy 500.000 lần tốn 1.000 giây, còn câu 3 giây chạy 10 lần chỉ tốn 30 giây. Lấy câu đứng đầu chạy `EXPLAIN (ANALYZE, BUFFERS)` với tham số thật, rồi tìm chỗ quét cả bảng lớn, `rows` ước lượng lệch xa, `loops` rất cao hoặc sort tràn ra đĩa.

## 4. Plan tốt mà vẫn chậm thì kiểm tra lock

Lọc `pg_stat_activity` với `wait_event_type = 'Lock'`. Một transaction quên commit giữ lock, `ALTER TABLE` chờ nó, các truy vấn đến sau lại xếp hàng sau `ALTER`. Không có lock thì xem bảng phình, CPU và I/O.

## Câu hỏi nối tiếp

- **Lấy plan thật ở production thế nào?** Bật `auto_explain` với ngưỡng, ví dụ 500 ms.
- **Sửa xong làm gì?** Đo lại p95 và đặt cảnh báo.
- **Bẫy:** Thêm index ngay khi thấy chậm. Nếu nguyên nhân là lock hay cạn pool, API vẫn chậm mà lệnh ghi còn tốn thêm.
