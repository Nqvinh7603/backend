---
status: hidden
title: "Khi nào đưa thuộc tính vào cột JSON, khi nào tách thành cột hoặc bảng thật?"
level: senior
access: pro
order: 240
subtopic: schema-patterns
tier: extended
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
  why: "Trường vào `WHERE`, JOIN hay sort nên là cột có index và constraint. Thêm cột ngày nay không còn đắt; `json` còn chậm hơn `jsonb`, và DB không tự index key trong JSON."
  wrong:
    - "Thêm cột ngày nay thường rất rẻ, còn lọc và sort trên key trong JSON không có index thì đắt ở mỗi request."
    - "`json` lưu nguyên văn bản và phải parse lại mỗi lần đọc key, nên còn chậm hơn `jsonb`."
    - "DB không tự index key nào trong JSON; muốn có phải tự tạo index cho đúng key hoặc đúng biểu thức."
---

## Trả lời ngắn

**JSON** hợp với thuộc tính **thưa**, khác nhau theo từng loại bản ghi, đọc cùng cả bản ghi. Trường nào vào `WHERE`, JOIN, sort hay cần constraint thì **tách thành cột hoặc bảng thật**.

```mermaid
flowchart TD
  A["Thuộc tính mới"] --> J["Cột jsonb"]
  J -->|"thỉnh thoảng lọc"| X["Expression / GIN index<br/>generated column"]
  X -->|"WHERE, JOIN, sort,<br/>cần ràng buộc"| R["Cột hoặc bảng thật"]
```

**3 ý phải nói:**

1. JSON cho phần thưa, ít lọc.
2. Hay lọc, sort thì thành cột.
3. Thêm cột không còn đắt.

## 1. Khi nào JSON hợp?

Giống ngăn "ghi chú" trong hồ sơ: mỗi người ghi một kiểu, chỉ đọc khi mở hồ sơ. Ai hay hỏi "lọc theo trường này" thì nó xứng có ô riêng.

Ví dụ: sản phẩm điện thoại có `ram`, áo có `size`; gom vào `attrs jsonb` thay vì hàng trăm cột rỗng.

## 2. Từ JSON lên cột thế nào?

```sql
-- thỉnh thoảng lọc: index trên biểu thức
CREATE INDEX ON product ((attrs->>'brand'));
-- thành điều kiện chính: cột sinh (MySQL 8 cũng có)
ALTER TABLE product ADD COLUMN brand text
  GENERATED ALWAYS AS (attrs->>'brand') STORED;   -- PostgreSQL viết lại cả bảng, giữ khoá độc quyền
```

PostgreSQL dùng **`jsonb`** (nhị phân, index được), không dùng `json`. DB **không tự index** key trong JSON.

## 3. JSON tốn gì?

- Không kiểu, không `NOT NULL`, không FK cho từng trường; gõ sai tên key không ai bắt.
- DB không có thống kê bên trong JSON nên ước lượng truy vấn kém.
- Sửa một trường là ghi lại cả giá trị.

Lý do cũ "dùng JSON để khỏi `ALTER TABLE`" đã lỗi thời: thêm cột nullable gần như tức thì ở MySQL 8 và PostgreSQL 11+.

## Câu hỏi nối tiếp

- **Validate cấu trúc JSON ở đâu?** Ở ứng dụng (JSON Schema) hoặc `CHECK` trong DB.
- **Khi nào biết phải nâng trường lên cột?** Khi nó xuất hiện thường xuyên trong log truy vấn chậm.
- **Bẫy:** "Có `jsonb` nên không cần normalize." JSON hợp phần thưa, không thay được mô hình quan hệ.
