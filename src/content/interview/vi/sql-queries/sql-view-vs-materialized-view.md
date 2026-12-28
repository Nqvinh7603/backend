---
title: "View và materialized view khác nhau thế nào, dùng view làm lớp phân quyền cần chú ý gì?"
level: mid
access: pro
order: 160
subtopic: sql-basics
tier: extended
tags: [view, materialized-view, postgresql, mysql]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [atomic-counters-and-aggregated-metrics, online-ddl-schema-migration-production]
quiz:
  question: "PostgreSQL: dashboard đọc một báo cáo nặng, chấp nhận số liệu trễ vài phút. Nên chọn gì, và đổi lại điều gì?"
  options:
    - "View thường: lưu sẵn kết quả nên đọc nhanh mà luôn mới"
    - "View thường: database tự cache kết quả giữa các lần đọc"
    - "Materialized view: đọc nhanh, nhưng chỉ mới tới lần `REFRESH` gần nhất"
    - "Materialized view: tự cập nhật ngay mỗi khi bảng gốc đổi"
  answer: 2
  why: "Materialized view lưu sẵn kết quả, nên đọc nhanh nhưng trễ tới lần `REFRESH` kế tiếp. View thường chỉ lưu câu truy vấn, mỗi lần đọc chạy lại trên bảng gốc nên không nhanh hơn."
  wrong:
    - "View thường chỉ lưu câu truy vấn, không lưu kết quả. Mỗi lần đọc là chạy lại cả báo cáo nặng."
    - "Database không cache kết quả của view. Số liệu luôn mới chính vì lần nào cũng tính lại từ bảng gốc."
    - "Ở PostgreSQL, materialized view chỉ đổi khi chạy `REFRESH MATERIALIZED VIEW`, bằng tay hoặc theo lịch."
---

## Trả lời ngắn

View chỉ lưu câu truy vấn, mỗi lần đọc chạy lại nên luôn mới mà không nhanh hơn. Materialized view lưu kết quả, đọc nhanh nhưng trễ tới lần `REFRESH` kế tiếp.

```mermaid
flowchart TD
  V["View"] -->|"mỗi lần đọc"| Q["Chạy lại câu<br/>luôn mới, không nhanh hơn"]
  M["Materialized view"] -->|"mỗi lần đọc"| S["Đọc kết quả lưu sẵn<br/>nhanh, có thể trễ"]
  M -->|"REFRESH"| B["Tính lại<br/>từ bảng gốc"]
```

**3 ý phải nói:**

1. View không làm query nhanh hơn.
2. `REFRESH` thiếu `CONCURRENTLY` chặn người đọc.
3. View kiểm quyền theo chủ view.

## 1. View tính lại doanh thu mỗi lần dashboard mở

Dashboard đọc doanh thu theo ngày từ bảng `payment`. Đặt câu `GROUP BY` đó trong view thì code gọn hơn, nhưng mỗi lần mở trang PostgreSQL vẫn cộng lại từ đầu.

Materialized view cất kết quả ra đĩa như một bảng và đánh index được. Dashboard chỉ đọc vài dòng đã tính sẵn, số liệu dừng ở lần `REFRESH` gần nhất. Báo cáo nặng mà trễ vài phút không sao thì chọn cách này. Cần số mới tới từng giao dịch thì dùng view.

## 2. `REFRESH` chặn người đọc, thêm `CONCURRENTLY` thì không

```sql
CREATE MATERIALIZED VIEW daily_revenue AS
  SELECT date_trunc('day', paid_at) AS day, sum(amount) AS total FROM payment GROUP BY 1;
CREATE UNIQUE INDEX ON daily_revenue(day);            -- bắt buộc cho CONCURRENTLY
REFRESH MATERIALIZED VIEW CONCURRENTLY daily_revenue;
```

Khi chạy `REFRESH` không kèm `CONCURRENTLY`, mọi `SELECT` vào `daily_revenue` phải chờ. Bản `CONCURRENTLY` để người đọc dùng tiếp dữ liệu cũ, đổi lại cần unique index và thường chậm hơn.

Cả hai đều tính lại toàn bộ. Khi `payment` quá lớn, hãy tự tạo bảng tổng hợp và chỉ cập nhật ngày có thay đổi.

## 3. View kiểm quyền bảng gốc theo chủ view

Nhân viên được cấp quyền trên một view đã giấu cột lương sẽ đọc được view dù không có quyền trên bảng gốc. PostgreSQL kiểm quyền bảng gốc bằng tài khoản chủ view, và row-level security cũng áp theo tài khoản đó. Muốn kiểm theo người gọi thì đặt `security_invoker = true`, có từ PostgreSQL 15.

## Câu hỏi nối tiếp

- **View còn dùng tốt vào việc gì?** Giữ tên cũ trong lúc đổi cấu trúc bảng.
- **MySQL có materialized view không?** Không; tự làm bảng tổng hợp và cập nhật bằng job.
- **Bẫy:** Bọc câu chậm vào view để nó nhanh lên. View chạy lại đúng câu đó nên vẫn chậm.
