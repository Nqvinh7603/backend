---
title: "Thiết kế schema lưu nội dung đa ngôn ngữ thế nào?"
level: mid
access: free
order: 210
subtopic: schema-patterns
tags: [data-modeling, i18n]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [json-column-vs-relational-columns, data-modeling-process-new-feature]
quiz:
  question: "Cần ràng buộc bản dịch và tìm sản phẩm theo tên ở từng ngôn ngữ, có index riêng. Thiết kế nào hợp hơn?"
  options:
    - "Bảng dịch riêng, khoá chính `(product_id, locale)`, index theo ngôn ngữ"
    - "Cột JSON `{vi, en}`, vì nó ràng buộc và tìm theo locale dễ nhất"
    - "Mỗi ngôn ngữ một bảng `products_vi`, `products_en` chép mọi cột"
    - "Dịch mọi cột, kể cả giá và tồn kho, để dữ liệu nhất quán"
  answer: 0
  why: "Bảng dịch cho đủ ràng buộc và index theo từng ngôn ngữ. JSON gọn nhưng khó ràng buộc và tìm theo locale; chỉ dịch trường hiển thị, không dịch giá hay số lượng."
---

## Trả lời ngắn

Hai cách: **cột JSON** chứa bản dịch (`{"vi": "...", "en": "..."}`) gọn, không JOIN; hoặc **bảng dịch riêng** có đủ **ràng buộc, index, tìm theo ngôn ngữ**. Cách nào cũng cần **fallback** khi thiếu bản dịch.

```mermaid
flowchart TD
  P["product<br/>id, price"] --> T["product_translation<br/>PK product_id, locale"]
  R["Request locale = en"] --> T
  T -->|"thiếu bản en"| F["Fallback: vi"]
```

**3 ý phải nói:**

1. **JSON**: gọn, không JOIN, thêm ngôn ngữ không đổi schema; nhưng **khó ràng buộc và tìm theo locale**.
2. **Bảng dịch**: PK **`(entity_id, locale)`**, đủ ràng buộc và index theo từng ngôn ngữ.
3. Luôn có **fallback** khi thiếu bản dịch; **chỉ dịch trường hiển thị**.

## 1. Bảng dịch viết thế nào?

```sql
CREATE TABLE product_translation (
  product_id  BIGINT      NOT NULL REFERENCES product(id),
  locale      VARCHAR(10) NOT NULL,          -- 'vi', 'en', 'en-US'
  name        TEXT        NOT NULL,
  description TEXT,
  PRIMARY KEY (product_id, locale)
);

SELECT p.id, COALESCE(t.name, d.name) AS name      -- thiếu 'en' thì lấy 'vi'
FROM product p
LEFT JOIN product_translation t ON t.product_id = p.id AND t.locale = 'en'
JOIN      product_translation d ON d.product_id = p.id AND d.locale = 'vi';
```

## 2. Cột JSON viết thế nào?

```sql
SELECT COALESCE(name->>'en', name->>'vi') FROM product;
ALTER TABLE product ADD CHECK (name ? 'vi');   -- bắt buộc có bản 'vi'
```

## 3. Chọn cách nào?

| Tiêu chí | Cột JSON | Bảng dịch |
|---|---|---|
| JOIN | Không | Có (hai lần nếu fallback) |
| Thêm ngôn ngữ | Không đổi schema | Không đổi schema |
| Ràng buộc từng bản dịch | Khó | `NOT NULL`, độ dài, FK |
| Index/full-text theo locale | Khó | Dễ |
| Tìm sản phẩm thiếu bản dịch | Khó | Một truy vấn |

**Chọn theo truy vấn**: cần lọc/tìm theo ngôn ngữ thì bảng dịch; chỉ hiển thị thì JSON.

## 4. Còn lưu ý gì?

- **Chỉ dịch trường hiển thị**; mã, giá, trạng thái giữ ở bảng gốc.
- **Danh mục ít đổi** (quốc gia, tiền tệ): để bản dịch ở file i18n của ứng dụng.
- **Tìm kiếm đa ngôn ngữ**: Elasticsearch với một field/analyzer cho mỗi ngôn ngữ.
- **Cache theo `(entity, locale)`** vì nội dung dịch ít đổi.

## Câu hỏi nối tiếp

- **Fallback `en-US` → `en` → mặc định làm ở đâu?** Ở ứng dụng hoặc bằng `COALESCE`; nên có một hàm dùng chung.
- **Danh mục nhỏ có cần bảng dịch?** Thường không, file i18n là đủ.
- **Bẫy:** Thêm cột `name_vi`, `name_en`...: mỗi ngôn ngữ mới là một migration và bảng phình theo số ngôn ngữ.
