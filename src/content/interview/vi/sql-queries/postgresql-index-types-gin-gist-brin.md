---
title: "Ngoài B-tree, PostgreSQL có những loại index nào (Hash, GIN, GiST, BRIN) và dùng khi nào?"
level: mid
access: pro
order: 470
subtopic: indexes
tags: [index, postgresql]
posts: [explain-analyze-postgres-thuc-hanh]
related: [how-database-index-works-btree, why-index-not-used-sargable-query, table-partitioning-pitfalls]
quiz:
  question: "PostgreSQL: cột `tags text[]`, truy vấn `WHERE tags @> ARRAY['sale']`. Nên dùng loại index nào?"
  options:
    - "B-tree trên `tags`"
    - "GIN trên `tags`"
    - "BRIN trên `tags`"
    - "Hash trên `tags`"
  answer: 1
  why: "GIN đánh index từng phần tử bên trong mảng hay JSONB, nên phục vụ được `@>`. B-tree và hash chỉ so cả giá trị mảng; BRIN chỉ hợp cột có thứ tự tự nhiên theo vị trí lưu."
---

## Trả lời ngắn

**Chọn theo toán tử** mà truy vấn dùng: **B-tree** mặc định cho `=`, khoảng, sắp xếp; **GIN** cho giá trị chứa nhiều phần tử; **GiST** cho không gian, khoảng thời gian; **BRIN** cho bảng cực lớn có thứ tự tự nhiên.

```mermaid
flowchart TD
  Q["Truy vấn dùng<br/>toán tử nào?"] -->|"=, khoảng, ORDER BY"| B["B-tree"]
  Q -->|"JSONB, mảng, full-text"| G["GIN"]
  Q -->|"khoảng chồng, không gian"| S["GiST"]
  Q -->|"log, time series khổng lồ"| R["BRIN"]
```

**3 ý phải nói:**

1. **B-tree** là mặc định cho `=`, khoảng, sắp xếp; hash index hiếm khi đáng.
2. **GIN** cho JSONB, mảng, full-text, trigram (đọc nhanh, ghi chậm); **GiST** cho khoảng, không gian và **exclusion constraint**.
3. **BRIN** siêu nhỏ, chỉ hợp bảng append-only có **thứ tự tự nhiên** theo vị trí lưu.

## 1. Mỗi loại hợp với gì?

| Loại | Toán tử | Ví dụ | Đánh đổi |
|---|---|---|---|
| B-tree | `= < > BETWEEN ORDER BY` | id, ngày, email | Đa dụng |
| Hash | `=` | token dài | Không range/sort; an toàn WAL từ PG 10 |
| GIN | `@> ? && @@`, `LIKE '%x%'` (pg_trgm) | `jsonb`, `text[]`, `tsvector` | Đọc nhanh, ghi chậm, to |
| GiST | `&& <-> @>` | PostGIS, `tstzrange`, láng giềng gần nhất | Lossy (xấp xỉ), phải recheck |
| SP-GiST | Phân hoạch không cân bằng | IP, quadtree | Ngách |
| BRIN | Min/max theo khối block | `created_at` bảng log chỉ chèn thêm | Rất nhỏ, chỉ tốt khi dữ liệu có tương quan vật lý |

## 2. Viết ra trông thế nào?

```sql
CREATE INDEX ON product USING gin (attributes jsonb_path_ops);  -- attributes @> '{"color":"red"}'
CREATE INDEX ON users   USING gin (name gin_trgm_ops);          -- name ILIKE '%nguyen%'
CREATE INDEX ON events  USING brin (created_at);                -- bảng 2 tỉ dòng
```

## 3. Exclusion constraint chặn gì mà unique không chặn được?

Unique chỉ chặn **giá trị bằng nhau**. GiST chặn được **hai khoảng chồng nhau**:

```sql
-- cần extension btree_gist
ALTER TABLE booking ADD EXCLUDE USING gist (room_id WITH =, stay WITH &&);
-- hai booking cùng phòng, thời gian chồng nhau: lỗi
```

## 4. Khi nào BRIN hỏng?

BRIN chỉ lưu min/max cho mỗi dải block. Dữ liệu bị **update hoặc chèn lộn xộn** làm mất tương quan vật lý, mỗi dải phủ gần hết khoảng giá trị, index vô dụng. Khi đó quay về B-tree hoặc partition.

## Câu hỏi nối tiếp

- **Full-text của PostgreSQL có đủ không, hay cần Elasticsearch?** `tsvector` + GIN đủ cho nhiều trường hợp; tách ra khi cần ranking, fuzzy phức tạp, đa ngôn ngữ.
- **MySQL có những loại nào?** InnoDB chủ yếu B-tree, có FULLTEXT, spatial (R-tree), và adaptive hash index nội bộ.
- **Bẫy:** "Hash index nhanh hơn B-tree cho `=`." Khác biệt thường không đáng kể, mà mất range và sort.

::::deep[GIN pending list và kích thước BRIN]
GIN ghi chậm vì một giá trị JSONB hay `tsvector` sinh ra nhiều entry. Tuỳ chọn `fastupdate` (mặc định bật) gom các entry mới vào pending list rồi gộp vào cây chính khi vacuum hoặc khi list vượt `gin_pending_list_limit`; đọc phải quét thêm list này. BRIN cho bảng hàng trăm GB thường chỉ vài chục đến vài trăm KB, vì mỗi dải 128 page chỉ lưu một cặp min/max.
::::
