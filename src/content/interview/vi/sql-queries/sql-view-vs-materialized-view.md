---
title: "View và materialized view khác nhau thế nào, dùng view làm lớp phân quyền cần chú ý gì?"
level: mid
access: pro
order: 1100
tags: [view, materialized-view, postgresql, mysql]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [atomic-counters-and-aggregated-metrics, online-ddl-schema-migration-production]
---

## Trả lời ngắn

View thường chỉ lưu câu truy vấn; mỗi lần đọc, DB chạy lại câu đó trên bảng gốc nên luôn mới nhưng không nhanh hơn. Materialized view (PostgreSQL có, MySQL không) lưu sẵn kết quả, đọc nhanh nhưng trễ tới lần `REFRESH` kế tiếp. Dùng view để phân quyền thì nhớ view mặc định chạy với quyền của chủ view, nên người chỉ có quyền trên view vẫn đọc được bảng gốc qua nó.

## Giải thích sâu

### MySQL: MERGE và TEMPTABLE

- **MERGE**: gộp câu của người dùng vào định nghĩa view và chạy trên bảng gốc, dùng được index.
- **TEMPTABLE**: tính view vào bảng tạm trước rồi mới lọc; bắt buộc khi view có `GROUP BY`, `DISTINCT`, hàm tổng hợp, `LIMIT`, `UNION`. Điều kiện `WHERE` bên ngoài có thể không được đẩy vào (từ 8.0.22 đẩy được cho cột nhóm, nhưng không qua JOIN), nên view tổng hợp trên bảng lớn có thể rất chậm.

### PostgreSQL materialized view

```sql
CREATE MATERIALIZED VIEW daily_revenue AS
  SELECT date_trunc('day', paid_at) AS day, sum(amount) AS total
  FROM payment GROUP BY 1;
CREATE UNIQUE INDEX ON daily_revenue(day);       -- bắt buộc cho CONCURRENTLY
REFRESH MATERIALIZED VIEW CONCURRENTLY daily_revenue;
```

`REFRESH` thường khoá `ACCESS EXCLUSIVE`, chặn người đọc. `CONCURRENTLY` không chặn người đọc nhưng cần unique index không có `WHERE`, và chậm hơn vì so từng dòng cũ/mới. Không có refresh tăng dần; dữ liệu lớn thì tự làm bảng tổng hợp cập nhật theo batch hoặc dùng TimescaleDB continuous aggregate.

### View làm lớp phân quyền

- Mặc định view kiểm quyền theo chủ view — đây là cơ chế cố ý, nhưng thành lỗ hổng nếu không chủ đích.
- PG 15+: `security_invoker = true` để kiểm quyền người gọi.
- `security_barrier` ngăn hàm do người dùng viết (rẻ, chạy trước điều kiện lọc) nhìn thấy dòng bị lọc.
- Lọc theo dòng (multi-tenant) cân nhắc Row-Level Security.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "View có làm query nhanh hơn không?" — không, trừ materialized view.
- Ý Senior: view hữu ích làm lớp tương thích khi đổi schema (giữ tên cũ trong lúc migrate).
- Lên lịch refresh và giám sát thời gian refresh; refresh quá lâu là dấu hiệu nên chuyển sang bảng tổng hợp tăng dần.
- **Hiểu lầm thường gặp:** view lưu dữ liệu, hoặc `REFRESH` không ảnh hưởng người đọc.
