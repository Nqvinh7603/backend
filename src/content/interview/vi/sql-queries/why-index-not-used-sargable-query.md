---
title: "Vì sao có index mà truy vấn vẫn Seq Scan? Seq Scan có phải luôn xấu?"
level: junior
access: free
order: 310
tags: [index, query-optimization, explain]
posts: [explain-analyze-postgres-thuc-hanh, sql-chay-the-nao-va-execution-plan, bai-tap-sql-join-group-by]
related: [how-database-index-works-btree, composite-index-leftmost-prefix, planner-row-estimate-statistics]
---

## Trả lời ngắn

Hai nhóm lý do: hoặc index *không dùng được* (hàm hoặc phép tính bọc cột, ép kiểu ngầm, `LIKE '%abc'`, sai thứ tự cột composite), hoặc planner *chọn không dùng* vì điều kiện trả về quá nhiều dòng, bảng quá nhỏ, hoặc thống kê sai. Seq Scan không xấu khi cần đọc phần lớn bảng: đọc tuần tự rẻ hơn hàng triệu lần nhảy ngẫu nhiên qua index.

## Giải thích sâu

**Điều kiện không sargable** (không dùng được index):

```sql
-- Chậm dần theo thời gian: hàm trên cột
WHERE DATE(created_at) = CURDATE()
-- Sửa: so sánh khoảng trên chính cột, không bọc hàm
WHERE created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY
```

Các dạng tương tự: `WHERE amount * 1.1 > 100`, `WHERE lower(email) = ?`, `WHERE phone = 0912...` khi `phone` là `varchar` (ép kiểu ngầm), `WHERE a = ? OR b = ?` không có index trên `b`.

Khi buộc phải dùng hàm, tạo **expression index**: `CREATE INDEX ON users (lower(email))`. Khi chỉ truy vấn một phần nhỏ dữ liệu, dùng **partial index**: `CREATE INDEX ON orders (created_at) WHERE status = 'PENDING'` — nhỏ, rẻ khi ghi.

**LIKE trong PostgreSQL:** `LIKE 'abc%'` dùng B-tree chỉ khi collation là `C` hoặc index tạo với `text_pattern_ops`. `LIKE '%abc%'` cần GIN với `pg_trgm`.

**Planner chọn Seq Scan hợp lý khi:** điều kiện khớp > ~5–10% bảng, bảng vài page, hoặc cần mọi cột của nhiều dòng. Không hợp lý khi `rows` ước lượng lệch xa thực tế → chạy `ANALYZE`, xem lại thống kê.

## Mẹo trả lời / Câu hỏi nối tiếp

- Liệt kê nhanh: hàm trên cột, ép kiểu, wildcard đầu, leftmost prefix, độ chọn lọc thấp, thống kê cũ.
- Hỏi tiếp: "Ép planner dùng index được không?" → được để thử nghiệm, nhưng sửa nguyên nhân gốc mới đúng.
- Chạy `EXPLAIN ANALYZE` để so `rows` ước lượng và thực tế.
- **Hiểu lầm thường gặp:** thấy Seq Scan là thêm index — với truy vấn báo cáo đọc 60% bảng, index chỉ làm chậm hơn.
