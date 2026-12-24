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
    - "`VACUUM FULL` khoá hẳn bảng, chặn cả đọc lẫn ghi, nên API còn đứng luôn. Và chưa có gì cho thấy bảng bị phình."
---

## Trả lời ngắn

Đi **từ triệu chứng tới nguyên nhân**: **trace** để biết chậm ở DB, chờ pool hay code; kiểm **N+1**; tìm câu tốn nhất theo **tổng thời gian**; đọc `EXPLAIN ANALYZE`. Hỏi **"gần đây đổi gì?"**.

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

## 1. Chậm thật sự nằm ở đâu?

Giống xe chạy chậm: xem tắc đường, hết xăng hay hỏng máy trước khi thay lốp.

Trace (OpenTelemetry, APM) tách thời gian thành: **câu SQL** chạy lâu, **chờ connection pool** (HikariCP `pending` cao), hay **code** (map dữ liệu, gọi dịch vụ khác).

## 2. Có phải N+1 không?

Một request sinh **1 truy vấn danh sách + N truy vấn chi tiết**, thường do lazy loading của JPA. Dấu hiệu: hàng trăm câu giống nhau mỗi request. Sửa bằng `JOIN FETCH`, `@EntityGraph` hoặc một câu `IN (...)`.

## 3. Tìm câu tốn nhất thế nào?

```sql
SELECT query, calls, mean_exec_time, total_exec_time
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
```

Trong plan, tìm: quét cả bảng lớn, `rows` ước lượng lệch xa, `loops` khổng lồ, sắp xếp tràn ra đĩa.

## 4. Plan không có lỗi thì sao?

Xem **lock** (`pg_stat_activity` với `wait_event_type = 'Lock'`), bảng phình, CPU và I/O của DB. Một transaction quên commit có thể chặn cả bảng.

## Câu hỏi nối tiếp

- **Bắt plan thật ở production?** `auto_explain` với ngưỡng, ví dụ 500 ms.
- **Sửa xong làm gì?** Đo lại p95, thêm cảnh báo để lần sau phát hiện sớm.
- **Bẫy:** "Chậm thì thêm index." Nguyên nhân có thể là lock, N+1, pool cạn hay thống kê.
