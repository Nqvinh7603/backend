---
title: "Ngoài B-tree, PostgreSQL có những loại index nào (Hash, GIN, GiST, BRIN) và dùng khi nào?"
level: senior
access: pro
order: 350
tags: [index, postgresql]
posts: [explain-analyze-postgres-thuc-hanh]
related: [how-database-index-works-btree, why-index-not-used-sargable-query, table-partitioning-pitfalls]
---

## Trả lời ngắn

B-tree là mặc định cho so sánh bằng, khoảng và sắp xếp. Hash chỉ cho `=`; GIN cho giá trị "chứa nhiều phần tử" như JSONB, mảng, full-text, trigram; GiST cho dữ liệu không gian, khoảng thời gian và ràng buộc exclusion; BRIN cho bảng cực lớn mà dữ liệu tự nhiên có thứ tự theo vị trí lưu (log, time series). Chọn theo toán tử mà truy vấn dùng.

## Giải thích sâu

| Loại | Toán tử | Ví dụ | Đánh đổi |
|---|---|---|---|
| B-tree | `= < > BETWEEN ORDER BY` | id, ngày, email | Đa dụng |
| Hash | `=` | token dài | Không range/sort; từ PG 10 mới WAL-safe; hiếm khi hơn B-tree đáng kể |
| GIN | `@> ? && @@`, `LIKE '%x%'` (pg_trgm) | `jsonb`, `text[]`, `tsvector` | Đọc nhanh, ghi chậm (dùng fastupdate/pending list), to |
| GiST | `&& <-> @>` | PostGIS, `tstzrange`, nearest neighbor | Lossy, cần recheck |
| SP-GiST | phân hoạch không cân bằng | IP, quadtree | Ngách |
| BRIN | khoảng theo block | `created_at` của bảng log append-only | Siêu nhỏ (KB cho hàng trăm GB), chỉ hiệu quả khi tương quan vật lý cao |

```sql
CREATE INDEX ON product USING gin (attributes jsonb_path_ops);   -- attributes @> '{"color":"red"}'
CREATE INDEX ON users USING gin (name gin_trgm_ops);             -- name ILIKE '%nguyen%'
CREATE INDEX ON events USING brin (created_at);                  -- bảng 2 tỉ dòng
ALTER TABLE booking ADD EXCLUDE USING gist (room_id WITH =, stay WITH &&);  -- chống đặt trùng
```

Ví dụ exclusion constraint với GiST (cần extension `btree_gist`) là cách database chặn hai booking chồng thời gian cho cùng một phòng — điều unique index không làm được.

BRIN hỏng nếu dữ liệu bị update/chèn lộn xộn làm mất tương quan vật lý; khi đó quay về B-tree hoặc partition.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Tìm kiếm toàn văn trong PostgreSQL đủ chưa hay cần Elasticsearch?" → `tsvector` + GIN đủ cho nhiều trường hợp; cần ranking/fuzzy phức tạp, đa ngôn ngữ thì mới tách.
- Nêu exclusion constraint là điểm ghi điểm senior.
- MySQL: InnoDB chủ yếu B-tree, có FULLTEXT, spatial (R-tree), adaptive hash index nội bộ.
- **Hiểu lầm thường gặp:** "Hash index nhanh hơn B-tree cho `=`" — khác biệt thường không đáng kể, mà mất range và sort.
