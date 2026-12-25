---
title: "Thiết kế schema lưu nội dung đa ngôn ngữ thế nào?"
level: mid
access: pro
order: 210
subtopic: schema-patterns
tier: extended
tags: [data-modeling, i18n]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [json-column-vs-relational-columns, data-modeling-process-new-feature]
quiz:
  question: "Cần constraint bản dịch và tìm sản phẩm theo tên ở từng ngôn ngữ, có index riêng. Thiết kế nào hợp hơn?"
  options:
    - "Bảng dịch riêng, primary key `(product_id, locale)`, index theo ngôn ngữ"
    - "Cột JSON `{vi, en}`, vì dễ đặt constraint và tìm theo locale nhất"
    - "Mỗi ngôn ngữ một bảng `products_vi`, `products_en` chép mọi cột"
    - "Dịch mọi cột, kể cả giá và tồn kho, để dữ liệu nhất quán"
  answer: 0
  why: "Bảng dịch cho đủ constraint và index theo từng ngôn ngữ. JSON gọn nhưng khó constraint và tìm theo locale; chỉ dịch trường hiển thị, không dịch giá hay số lượng."
  wrong:
    - "JSON gọn và không cần JOIN, nhưng đặt constraint cho từng bản dịch và index theo từng locale thì khó hơn bảng dịch."
    - "Chép mọi cột thì giá, tồn kho bị nhân đôi và dễ lệch; thêm một ngôn ngữ là thêm một bảng và sửa code."
    - "Giá và tồn kho không đổi theo ngôn ngữ; chép chúng vào từng bản dịch mới chính là nguồn gây lệch."
---

## Trả lời ngắn

Hai cách: **cột JSON** chứa bản dịch, gọn, không JOIN; hoặc **bảng dịch riêng**, đủ constraint và index theo ngôn ngữ. Cách nào cũng cần **dự phòng** khi thiếu bản dịch.

```mermaid
flowchart TD
  P["product<br/>id, price"] --> T["product_translation<br/>PK product_id, locale"]
  R["Request locale = en"] --> T
  T -->|"thiếu bản en"| F["Fallback: vi"]
```

**3 ý phải nói:**

1. Lọc theo ngôn ngữ: bảng dịch.
2. Thiếu bản dịch thì lấy ngôn ngữ mặc định.
3. Chỉ dịch trường hiển thị.

## 1. Bảng dịch viết thế nào?

Giống thực đơn song ngữ: món ăn và giá chỉ có một, chỉ tên món là có nhiều bản.

```sql
CREATE TABLE product_translation (
  product_id BIGINT NOT NULL REFERENCES product(id),
  locale     VARCHAR(10) NOT NULL,      -- 'vi', 'en'
  name       TEXT NOT NULL,
  PRIMARY KEY (product_id, locale));

SELECT p.id, COALESCE(t.name, d.name) AS name    -- thiếu 'en' thì lấy 'vi'
FROM product p
LEFT JOIN product_translation t ON t.product_id = p.id AND t.locale = 'en'
JOIN      product_translation d ON d.product_id = p.id AND d.locale = 'vi';
```

## 2. Chọn JSON hay bảng dịch?

| Tiêu chí | Cột JSON | Bảng dịch |
|---|---|---|
| JOIN | không | có |
| Constraint từng bản dịch | khó | `NOT NULL`, FK |
| Index, tìm theo ngôn ngữ | khó | dễ |

Chỉ hiển thị thì JSON đủ; cần tìm theo tên ở từng ngôn ngữ thì bảng dịch.

## 3. Còn lưu ý gì?

- **Chỉ dịch trường hiển thị**: mã, giá, tồn kho giữ ở bảng gốc.
- Danh mục ít đổi (quốc gia, tiền tệ): để ở file i18n của ứng dụng.
- Tìm kiếm đa ngôn ngữ: Elasticsearch, mỗi ngôn ngữ một field và bộ phân tích riêng.

## Câu hỏi nối tiếp

- **Dự phòng `en-US` → `en` → mặc định làm ở đâu?** Một hàm dùng chung ở ứng dụng, hoặc `COALESCE`.
- **Thêm ngôn ngữ có phải đổi schema?** Không, với cả hai cách.
- **Bẫy:** Thêm cột `name_vi`, `name_en`...: mỗi ngôn ngữ mới là một migration và bảng phình theo số ngôn ngữ.
