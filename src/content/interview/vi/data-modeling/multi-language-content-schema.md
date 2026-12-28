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

Tách bản dịch sang bảng riêng, khoá chính `(product_id, locale)`, khi cần tìm kiếm hay ràng buộc theo ngôn ngữ. Chỉ để hiển thị thì một cột JSON là đủ.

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

## 1. Bảng dịch: mỗi ngôn ngữ một dòng

Sản phẩm 42 mới có tên tiếng Việt, chưa ai dịch sang tiếng Anh, mà trang tiếng Anh vẫn phải hiện được tên. Câu SELECT dưới đây tìm dòng `en` trước, không thấy thì dùng dòng `vi`.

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

`JOIN` cuối là inner join, nên sản phẩm thiếu cả dòng `vi` sẽ mất khỏi kết quả. Khi tạo sản phẩm, hãy lưu dòng `vi` trong cùng transaction.

## 2. Cột JSON gọn hơn nhưng khó tìm theo tên

Cột `name` chứa `{"vi": "...", "en": "..."}` thì đọc một dòng là có đủ, khỏi JOIN. Đổi lại, khó bắt buộc từng bản dịch phải có tên, và muốn tìm nhanh thì phải tạo index cho từng ngôn ngữ.

Bảng dịch có sẵn `NOT NULL`, foreign key, và một index `(locale, name)` dùng cho mọi ngôn ngữ. Màn hình có ô tìm theo tên thì nên chọn bảng dịch.

## 3. Giá và tồn kho ở lại bảng gốc

Giá không đổi theo ngôn ngữ. Chép nó vào từng bản dịch thì sớm muộn hai bản cũng lệch nhau. Danh mục ít đổi như quốc gia, tiền tệ có thể để trong file i18n của ứng dụng.

Cần tìm toàn văn thì đưa sang Elasticsearch, mỗi ngôn ngữ một field với bộ phân tích riêng.

## Câu hỏi nối tiếp

- **Dự phòng `en-US` → `en` → mặc định làm ở đâu?** Một hàm dùng chung ở ứng dụng, hoặc `COALESCE`.
- **Thêm ngôn ngữ có phải đổi bảng không?** Không, với cả hai cách.
- **Bẫy:** Tạo cột `name_vi`, `name_en` thì lúc đầu nhanh, nhưng mỗi ngôn ngữ mới lại cần một migration và sửa mọi câu query.
