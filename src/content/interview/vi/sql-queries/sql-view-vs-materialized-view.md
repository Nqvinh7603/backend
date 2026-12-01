---
title: "View và materialized view khác nhau thế nào, dùng view làm lớp phân quyền cần chú ý gì?"
level: mid
access: pro
order: 160
subtopic: sql-basics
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
---

## Trả lời ngắn

**View** chỉ **lưu câu truy vấn**: mỗi lần đọc chạy lại trên bảng gốc, luôn mới nhưng **không nhanh hơn**. **Materialized view** (PostgreSQL có, MySQL không) **lưu sẵn kết quả**: đọc nhanh nhưng **trễ** tới lần `REFRESH` kế tiếp.

```mermaid
flowchart TD
  V["View"] -->|"mỗi lần đọc"| Q["Chạy lại câu<br/>luôn mới, không nhanh hơn"]
  M["Materialized view"] -->|"mỗi lần đọc"| S["Đọc kết quả lưu sẵn<br/>nhanh, có thể trễ"]
  M -->|"REFRESH"| B["Tính lại<br/>từ bảng gốc"]
```

**3 ý phải nói:**

1. **View lưu câu**, **materialized view lưu kết quả**; view thường **không nhanh hơn** câu gốc.
2. **`REFRESH` chặn người đọc**; `REFRESH ... CONCURRENTLY` cần **unique index**.
3. Mặc định view kiểm quyền theo **chủ view**; PostgreSQL 15+ có **`security_invoker`**.

## 1. Hai loại khác nhau thế nào?

| Tiêu chí | View | Materialized view |
|---|---|---|
| Lưu gì | Câu truy vấn | Kết quả |
| Độ mới | Luôn mới | Tới lần `REFRESH` gần nhất |
| Tốc độ đọc | Như chạy câu gốc | Nhanh, đánh index được |
| Có ở | PostgreSQL, MySQL | PostgreSQL |

## 2. MySQL chạy view ra sao?

- **MERGE**: gộp câu của người dùng vào định nghĩa view, chạy trên bảng gốc, dùng được index.
- **TEMPTABLE**: tính view ra bảng tạm rồi mới lọc. Bắt buộc khi view có `GROUP BY`, `DISTINCT`, aggregate, `LIMIT`, `UNION`. Điều kiện ngoài có thể không được đẩy vào, nên view tổng hợp trên bảng lớn có thể rất chậm.

## 3. Refresh materialized view có chặn ai không?

```sql
CREATE MATERIALIZED VIEW daily_revenue AS
  SELECT date_trunc('day', paid_at) AS day, sum(amount) AS total FROM payment GROUP BY 1;
CREATE UNIQUE INDEX ON daily_revenue(day);            -- bắt buộc cho CONCURRENTLY
REFRESH MATERIALIZED VIEW CONCURRENTLY daily_revenue;
```

- `REFRESH` thường khoá **`ACCESS EXCLUSIVE`**, chặn cả người đọc.
- `CONCURRENTLY` **không chặn người đọc**, nhưng cần unique index không có `WHERE`, và chậm hơn vì so từng dòng.
- **Không có refresh tăng dần**: dữ liệu lớn thì tự làm bảng tổng hợp cập nhật theo batch.

## 4. View làm lớp phân quyền có bẫy gì?

- Mặc định view **kiểm quyền theo chủ view**: người chỉ có quyền trên view vẫn đọc được bảng gốc qua nó.
- PostgreSQL 15+: `security_invoker = true` để kiểm quyền người gọi.
- `security_barrier` ngăn hàm do người dùng viết nhìn thấy dòng lẽ ra bị lọc.
- Lọc theo dòng (multi-tenant): cân nhắc **Row-Level Security**.

## Câu hỏi nối tiếp

- **View dùng tốt vào việc gì?** Lớp tương thích khi đổi schema: giữ tên cũ trong lúc migrate.
- **Refresh lâu dần thì sao?** Đó là dấu hiệu nên chuyển sang bảng tổng hợp cập nhật tăng dần (hoặc continuous aggregate của TimescaleDB).
- **Bẫy:** "View lưu dữ liệu" hoặc "`REFRESH` không ảnh hưởng người đọc." Cả hai đều sai.

::::deep[Đẩy điều kiện vào view TEMPTABLE]
Từ MySQL 8.0.22, optimizer có derived condition pushdown: điều kiện `WHERE` bên ngoài trên cột nhóm được đẩy vào trong bảng dẫn xuất hoặc view TEMPTABLE, nhưng không đẩy được qua JOIN hay vào view có `LIMIT`. Kiểm bằng `EXPLAIN` xem bảng tạm còn chứa toàn bộ nhóm hay không.
::::
