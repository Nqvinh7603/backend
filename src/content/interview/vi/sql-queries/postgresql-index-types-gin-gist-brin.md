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

Chọn loại index **theo toán tử** truy vấn dùng: **B-tree** cho `=`, khoảng, sắp xếp; **GIN** cho JSONB, mảng; **GiST** cho khoảng thời gian, toạ độ; **BRIN** cho bảng cực lớn có thứ tự.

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

## 1. Mỗi loại hợp với gì?

Giống chọn cách sắp tủ: theo số thứ tự (B-tree), theo từng món bên trong hộp (GIN), theo vùng trên bản đồ (GiST), ghi nhãn "từ ngày… đến ngày…" cho mỗi kệ (BRIN).

| Loại | Ví dụ truy vấn | Đánh đổi |
|---|---|---|
| B-tree | `id = 5`, `created_at > ...` | đa dụng |
| GIN | `tags @> ARRAY['sale']`, `jsonb @> ...` | đọc nhanh, ghi chậm |
| GiST | khoảng thời gian chồng nhau, toạ độ | phải kiểm lại kết quả |
| BRIN | `created_at` trên bảng log chỉ chèn thêm | rất nhỏ |

## 2. Viết ra thế nào?

```sql
CREATE INDEX ON product USING gin (attributes jsonb_path_ops);  -- attributes @> '{"color":"red"}'
CREATE INDEX ON users   USING gin (name gin_trgm_ops);          -- name ILIKE '%nguyen%'
CREATE INDEX ON events  USING brin (created_at);                -- bảng hàng tỉ dòng
```

## 3. GiST chặn được gì mà unique không chặn được?

Unique chỉ chặn giá trị **bằng nhau**. GiST chặn **hai khoảng chồng nhau**, ví dụ hai lượt đặt cùng một phòng trùng giờ:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- để GiST so được room_id bằng =
ALTER TABLE booking ADD EXCLUDE USING gist (room_id WITH =, stay WITH &&);
```

## Câu hỏi nối tiếp

- **Khi nào BRIN hỏng?** Dữ liệu chèn lộn xộn, mất thứ tự theo vị trí lưu; mỗi dải phủ gần hết giá trị.
- **Full-text PostgreSQL có đủ không?** `tsvector` + GIN đủ cho nhiều trường hợp; cần xếp hạng phức tạp thì dùng Elasticsearch.
- **Bẫy:** "Hash index nhanh hơn B-tree cho `=`." Khác biệt thường không đáng kể, mà mất tìm khoảng và sắp xếp.
