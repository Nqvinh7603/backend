---
title: "Khi nào đưa thuộc tính vào cột JSON, khi nào tách thành cột hoặc bảng thật?"
level: senior
access: pro
order: 240
subtopic: schema-patterns
tags: [json, jsonb, schema, gin-index]
posts: [json-ddl-online-kieu-du-lieu-va-view, data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [sql-data-types-money-int-varchar, multi-language-content-schema, online-ddl-schema-migration-production]
quiz:
  question: "Thuộc tính `brand` nằm trong cột JSON, nay được lọc ở `WHERE` và sort trên trang danh sách gọi rất nhiều. Nên làm gì?"
  options:
    - "Giữ trong JSON, vì thêm cột cần `ALTER TABLE` rất đắt"
    - "Đổi sang kiểu `json` thay vì `jsonb` để đọc nhanh hơn"
    - "Giữ nguyên, vì DB tự index mọi key bên trong JSON"
    - "Tách `brand` thành cột thật (hoặc generated column) có index"
  answer: 3
  why: "Trường vào `WHERE`, JOIN hay sort nên là cột có index và ràng buộc. Thêm cột ngày nay không còn đắt; `json` còn chậm hơn `jsonb`, và DB không tự index key trong JSON."
---

## Trả lời ngắn

**JSON** hợp với thuộc tính **thưa**, khác nhau theo loại bản ghi, **đọc cùng cả bản ghi**. Trường nào vào `WHERE`, JOIN, `ORDER BY` hay cần ràng buộc thì **tách thành cột hoặc bảng thật**.

```mermaid
flowchart TD
  A["Thuộc tính mới"] --> J["Cột jsonb"]
  J -->|"thỉnh thoảng lọc"| X["Expression / GIN index<br/>generated column"]
  X -->|"WHERE, JOIN, sort,<br/>cần ràng buộc"| R["Cột hoặc bảng thật"]
```

**3 ý phải nói:**

1. **JSON** cho thuộc tính thưa, đọc cùng bản ghi; trường vào `WHERE`/JOIN/sort hay cần ràng buộc thì **thành cột**.
2. Ở giữa: **expression index, GIN, generated column**; PostgreSQL dùng **`jsonb`**, không dùng `json`.
3. "Dùng JSON để khỏi `ALTER TABLE`" đã lỗi thời: **thêm cột không còn đắt**.

## 1. Đường nâng cấp từ JSON lên cột?

```sql
-- Lọc thỉnh thoảng: expression index
CREATE INDEX ON product ((attrs->>'brand'));

-- Truy vấn "chứa": GIN
CREATE INDEX ON product USING gin (attrs jsonb_path_ops);
SELECT * FROM product WHERE attrs @> '{"color":"red"}';

-- Thành điều kiện chính: cột sinh (MySQL 8 cũng có)
ALTER TABLE product ADD COLUMN brand text
  GENERATED ALWAYS AS (attrs->>'brand') STORED;   -- PG 18 mặc định VIRTUAL, ghi rõ STORED
```

## 2. JSON tốn gì?

- **Không kiểu, không `NOT NULL`, không FK** cho từng trường; gõ sai tên key không ai bắt.
- **Planner không có thống kê** bên trong JSON, ước lượng số dòng kém.
- **Sửa một trường ghi lại cả giá trị** (cả dòng ở PostgreSQL MVCC); document lớn bị TOAST.
- **GIN làm ghi chậm** đáng kể.

## 3. Mảng tag + GIN hay bảng N–N?

| Tiêu chí | `tags text[]` + GIN | Bảng N–N |
|---|---|---|
| Đọc | Nhanh, không JOIN | Cần JOIN |
| FK | Không | Có |
| Đổi tên tag | Viết lại mọi dòng (~300 ms đo được) | Sửa một dòng (~2 ms) |
| Ghi, tính di động | Chậm hơn, gắn với PostgreSQL | Chuẩn |

Mảng hợp khi tag **gần như bất biến** và đọc chiếm đa số.

## 4. "Dùng JSON để khỏi `ALTER TABLE`" còn đúng không?

**Không.** Thêm cột nullable hay có default hằng là **thao tác metadata**, gần như tức thì: `ALGORITHM=INSTANT` ở MySQL 8, PostgreSQL 11+.

## Câu hỏi nối tiếp

- **`jsonb` khác `json` thế nào?** `jsonb` lưu nhị phân, index được, bỏ key trùng; `json` lưu nguyên văn.
- **Validate cấu trúc JSON ở đâu?** Ở ứng dụng (JSON Schema) hoặc `CHECK (jsonb_typeof(...))`.
- **Khi nào biết phải nâng trường lên cột?** Khi trường đó xuất hiện trong query log.
- **Bẫy:** "Có `jsonb` nên không cần chuẩn hoá." JSON hợp phần thưa, không thay được mô hình quan hệ.
