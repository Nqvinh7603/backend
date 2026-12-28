---
title: "Ngoài B-tree, PostgreSQL có những loại index nào (Hash, GIN, GiST, BRIN) và dùng khi nào?"
level: mid
access: pro
order: 480
subtopic: indexes
tier: extended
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
  wrong:
    - "B-tree chỉ so cả giá trị mảng (bằng, lớn hơn, nhỏ hơn), không nhìn vào từng phần tử để trả lời `@>`."
    - "BRIN chỉ lưu tóm tắt min/max cho từng dải block, hợp cột tăng dần theo vị trí lưu như thời gian, không tìm được phần tử mảng."
    - "Hash index chỉ phục vụ phép `=` trên cả giá trị, không biết mảng chứa phần tử nào."
---

## Trả lời ngắn

Chọn theo toán tử trong truy vấn. B-tree cho `=`, khoảng và sắp xếp; GIN cho JSONB, mảng; GiST cho khoảng chồng nhau, toạ độ; BRIN cho bảng rất lớn ghi theo thứ tự thời gian.

```mermaid
flowchart TD
  Q["Truy vấn dùng<br/>toán tử nào?"] -->|"=, khoảng, ORDER BY"| B["B-tree"]
  Q -->|"JSONB, mảng, full-text"| G["GIN"]
  Q -->|"khoảng chồng, không gian"| S["GiST"]
  Q -->|"log, time series khổng lồ"| R["BRIN"]
```

**3 ý phải nói:**

1. B-tree là mặc định.
2. GIN cho JSONB, mảng, tìm chữ.
3. BRIN nhỏ, cần thứ tự tự nhiên.

## 1. Toán tử trong `WHERE` quyết định loại index

Cột `tags text[]` có B-tree mà `WHERE tags @> ARRAY['sale']` vẫn quét cả bảng. B-tree chỉ biết so nguyên mảng này với nguyên mảng kia. GIN tách từng phần tử ra làm mục tra, nên tìm được mọi dòng có `sale`. Đổi lại, ghi một dòng phải cập nhật nhiều mục.

| Loại | Ví dụ truy vấn | Đánh đổi |
|---|---|---|
| B-tree | `id = 5`, `created_at > ...` | đa dụng |
| GIN | `tags @> ARRAY['sale']`, `jsonb @> ...` | đọc nhanh, ghi chậm |
| GiST | khoảng thời gian chồng nhau, toạ độ | có khi phải kiểm lại dòng tìm được |
| BRIN | `created_at` trên bảng log chỉ chèn thêm | rất nhỏ, lọc thô |

BRIN chỉ ghi giá trị nhỏ nhất và lớn nhất của từng dải block, rồi bỏ qua dải nào chắc chắn không khớp.

## 2. Cú pháp tạo index GIN và BRIN

```sql
CREATE INDEX ON product USING gin (attributes jsonb_path_ops);  -- attributes @> '{"color":"red"}'
CREATE INDEX ON users   USING gin (name gin_trgm_ops);          -- name ILIKE '%nguyen%'
CREATE INDEX ON events  USING brin (created_at);                -- bảng hàng tỉ dòng
```

`gin_trgm_ops` cần extension `pg_trgm`.

## 3. GiST chặn hai lượt đặt phòng trùng giờ

Unique thường chỉ chặn hai giá trị bằng nhau. Lượt 9h–11h và lượt 10h–12h khác giá trị nên lọt qua. Exclusion constraint dùng GiST để từ chối hai khoảng chồng nhau trong cùng một phòng:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- để GiST so được room_id bằng =
ALTER TABLE booking ADD EXCLUDE USING gist (room_id WITH =, stay WITH &&);
```

Từ PostgreSQL 18 có thể viết `UNIQUE (room_id, stay WITHOUT OVERLAPS)`, bên dưới vẫn là GiST.

## Câu hỏi nối tiếp

- **Khi nào BRIN mất tác dụng?** Khi dữ liệu chèn lộn xộn, dải nào cũng phủ gần hết các giá trị.
- **Full-text của PostgreSQL có đủ không?** `tsvector` với GIN đủ cho nhiều trường hợp; cần xếp hạng phức tạp thì dùng Elasticsearch.
- **Bẫy:** Chọn hash index cho nhanh vì chỉ cần `=`. Chênh lệch với B-tree thường không đáng kể, mà lại mất tìm khoảng và sắp xếp.
