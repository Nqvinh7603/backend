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

Cột JSON hợp với thuộc tính thưa, mỗi loại bản ghi một khác và đọc cùng cả bản ghi. Trường dùng để lọc, JOIN, sort hay cần constraint thì tách thành cột thật.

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

## 1. Cột `jsonb` cho thuộc tính khác nhau theo loại sản phẩm

Bảng `product` chứa cả điện thoại lẫn áo. Điện thoại có `ram`, áo có `size`; làm cột cho từng thứ thì phần lớn là `NULL`. Chúng chỉ được đọc cùng cả sản phẩm, nên gom vào `attrs jsonb`.

Ở PostgreSQL đừng dùng kiểu `json`, vì nó lưu nguyên văn bản và phải parse lại mỗi lần đọc.

## 2. Đưa `brand` từ JSON ra generated column có index

Rồi trang danh sách cần lọc theo `brand`. DB không tự index key trong JSON nên phải quét cả bảng. Lọc thỉnh thoảng thì index trên biểu thức là đủ; khi thành điều kiện chính thì tách ra cột rồi đánh index:

```sql
-- thỉnh thoảng lọc: index trên biểu thức
CREATE INDEX ON product ((attrs->>'brand'));
-- thành điều kiện chính: cột sinh (MySQL 8 cũng có)
ALTER TABLE product ADD COLUMN brand text
  GENERATED ALWAYS AS (attrs->>'brand') STORED;   -- PostgreSQL viết lại cả bảng, giữ khoá độc quyền
```

Câu `ALTER` này khoá bảng suốt lúc viết lại. Bảng lớn thì thêm cột nullable thường, gần như tức thì ở MySQL 8 và PostgreSQL 11+, rồi điền dữ liệu theo lô.

## 3. JSON thiếu constraint và thống kê cho từng key

Ghi nhầm `"brnad"` thì DB vẫn nhận, vì key trong JSON không có kiểu, `NOT NULL` hay foreign key. DB cũng không có thống kê từng key nếu thiếu index trên biểu thức, nên dễ chọn plan kém. Sửa một key trong PostgreSQL là ghi lại cả giá trị JSON.

## Câu hỏi nối tiếp

- **Kiểm cấu trúc JSON ở đâu?** Ở ứng dụng bằng JSON Schema, hoặc bằng `CHECK` trong DB.
- **Khi nào nên đưa một key ra cột?** Khi nó xuất hiện thường xuyên trong log truy vấn chậm.
- **Bẫy:** Bỏ luôn việc thiết kế bảng vì đã có `jsonb`. Id khách hàng nằm trong JSON thì không foreign key nào giữ cho nó đúng.
