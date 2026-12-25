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

**View** chỉ **lưu câu truy vấn**: mỗi lần đọc chạy lại trên bảng gốc, luôn mới nhưng **không nhanh hơn**. **Materialized view** **lưu sẵn kết quả**: đọc nhanh nhưng **trễ** tới lần `REFRESH` kế tiếp.

```mermaid
flowchart TD
  V["View"] -->|"mỗi lần đọc"| Q["Chạy lại câu<br/>luôn mới, không nhanh hơn"]
  M["Materialized view"] -->|"mỗi lần đọc"| S["Đọc kết quả lưu sẵn<br/>nhanh, có thể trễ"]
  M -->|"REFRESH"| B["Tính lại<br/>từ bảng gốc"]
```




**3 ý phải nói:**

1. View lưu câu, bản kia lưu kết quả.
2. `REFRESH` thường chặn người đọc.
3. Kiểm quyền theo chủ view.

## 1. Hai loại khác nhau thế nào?

Giống công thức nấu ăn và hộp cơm nấu sẵn: công thức mỗi lần phải nấu lại (luôn nóng), hộp cơm ăn ngay nhưng nấu từ sáng.

| | View | Materialized view |
|---|---|---|
| Lưu gì | câu truy vấn | kết quả |
| Độ mới | luôn mới | tới lần `REFRESH` gần nhất |
| Tốc độ đọc | như chạy câu gốc | nhanh, đánh index được |

## 2. Refresh có chặn ai không?

```sql
CREATE MATERIALIZED VIEW daily_revenue AS
  SELECT date_trunc('day', paid_at) AS day, sum(amount) AS total FROM payment GROUP BY 1;
CREATE UNIQUE INDEX ON daily_revenue(day);            -- bắt buộc cho CONCURRENTLY
REFRESH MATERIALIZED VIEW CONCURRENTLY daily_revenue;
```

- `REFRESH` thường **chặn cả người đọc**.
- `CONCURRENTLY` không chặn người đọc, nhưng cần unique index và chậm hơn.
- Không có refresh từng phần: dữ liệu lớn thì tự làm bảng tổng hợp cập nhật theo lô.

## 3. View làm lớp phân quyền có bẫy gì?

Mặc định view **kiểm quyền theo chủ view**: người chỉ có quyền trên view vẫn đọc được bảng gốc qua nó. PostgreSQL 15+ có `security_invoker = true` để kiểm quyền người gọi.

## Câu hỏi nối tiếp

- **View dùng tốt vào việc gì?** Giữ tên cũ trong lúc đổi cấu trúc bảng.
- **MySQL có materialized view không?** Không; tự làm bảng tổng hợp và cập nhật bằng job.
- **Bẫy:** "View lưu dữ liệu nên nhanh hơn." View thường chỉ chạy lại câu gốc.
