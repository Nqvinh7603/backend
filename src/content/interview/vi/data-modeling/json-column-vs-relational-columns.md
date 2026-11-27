---
title: "Khi nào đưa thuộc tính vào cột JSON, khi nào tách thành cột hoặc bảng thật?"
level: senior
access: pro
order: 1190
tags: [json, jsonb, schema, gin-index]
posts: [json-ddl-online-kieu-du-lieu-va-view, data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [sql-data-types-money-int-varchar, multi-language-content-schema, online-ddl-schema-migration-production]
---

## Trả lời ngắn

JSON hợp với thuộc tính thưa, khác nhau theo loại bản ghi, đọc cùng cả bản ghi và chỉ để hiển thị. Trường nào bắt đầu vào `WHERE`, JOIN, `ORDER BY`, cần ràng buộc, cập nhật riêng, hoặc hầu hết dòng đều có, thì tách thành cột thật hay bảng. Ở giữa, có thể dùng generated column hoặc expression/GIN index cho vài trường cần lọc thỉnh thoảng.

## Giải thích sâu

### Đường nâng cấp

```sql
-- lọc thỉnh thoảng: expression index
CREATE INDEX ON product ((attrs->>'brand'));
-- hoặc GIN cho truy vấn chứa
CREATE INDEX ON product USING gin (attrs jsonb_path_ops);
SELECT * FROM product WHERE attrs @> '{"color":"red"}';
-- thành điều kiện chính: cột sinh (MySQL 8 cũng có)
-- PostgreSQL 18 mặc định VIRTUAL, không index được: ghi rõ STORED
ALTER TABLE product ADD COLUMN brand text
  GENERATED ALWAYS AS (attrs->>'brand') STORED;
```

### Cái giá của JSON

- Không có kiểu, `NOT NULL`, FK cho từng trường; lỗi chính tả key không ai bắt.
- Planner không có thống kê bên trong JSON nên ước lượng số dòng kém.
- Cập nhật một trường vẫn ghi lại cả giá trị (và cả dòng ở PostgreSQL MVCC); document lớn bị TOAST.
- GIN làm ghi chậm hơn đáng kể.

### Mảng tag + GIN vs bảng N–N

`tags text[]` với GIN đọc nhanh, không JOIN; nhưng không có FK, đổi tên tag phải viết lại mọi dòng chứa nó (đo được ~300 ms so với 2 ms trên bảng N–N), ghi chậm hơn và gắn chặt với PostgreSQL. Hợp khi tag gần như bất biến và đọc chiếm đa số.

### Lý do cũ không còn đúng

"Dùng JSON để tránh ALTER TABLE" đã lỗi thời: thêm cột nullable hay có default hằng là thao tác metadata (`ALGORITHM=INSTANT` ở MySQL 8, PostgreSQL 11+), gần như tức thì.

## Mẹo trả lời / Câu hỏi nối tiếp

- `jsonb` (nhị phân, index được, bỏ key trùng) thay vì `json` (lưu nguyên văn) trong PostgreSQL.
- Validate cấu trúc ở ứng dụng (JSON Schema) hoặc `CHECK (jsonb_typeof(...))`.
- Ý Senior: theo dõi trường JSON nào xuất hiện trong query log — đó là tín hiệu nâng thành cột.
- **Hiểu lầm thường gặp:** PostgreSQL có `jsonb` nên không cần MongoDB và cũng không cần chuẩn hoá — JSON hợp cho phần thưa, không thay được mô hình quan hệ.
