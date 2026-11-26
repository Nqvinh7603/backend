---
title: "Thiết kế schema lưu nội dung đa ngôn ngữ thế nào?"
level: junior
access: free
order: 1050
tags: [data-modeling, i18n]
posts: [data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [json-column-vs-relational-columns, data-modeling-process-new-feature]
---

## Trả lời ngắn

Hai cách phổ biến: cột JSON chứa bản dịch ngay trong bảng (`name = {"vi": "...", "en": "..."}`), hoặc bảng dịch riêng `(entity_id, locale, field..)`. JSON đơn giản, không JOIN, thêm ngôn ngữ không đổi schema; bảng dịch có đủ ràng buộc, index và tìm kiếm theo từng ngôn ngữ tốt hơn. Cách nào cũng phải có ngôn ngữ dự phòng khi thiếu bản dịch.

## Giải thích sâu

### Bảng dịch

```sql
CREATE TABLE product_translation (
  product_id  BIGINT      NOT NULL REFERENCES product(id),
  locale      VARCHAR(10) NOT NULL,          -- 'vi', 'en', 'en-US'
  name        TEXT        NOT NULL,
  description TEXT,
  PRIMARY KEY (product_id, locale)
);

SELECT p.id, COALESCE(t.name, d.name) AS name
FROM product p
LEFT JOIN product_translation t ON t.product_id = p.id AND t.locale = 'en'
JOIN      product_translation d ON d.product_id = p.id AND d.locale = 'vi';
```

Ưu: `NOT NULL`, độ dài, FK cho từng bản dịch; index/full-text theo từng locale; biết ngay sản phẩm nào thiếu bản dịch. Nhược: thêm JOIN (hai lần nếu cần fallback).

### Cột JSON

`name jsonb` với `name->>'en'` hoặc `COALESCE(name->>'en', name->>'vi')`. Hợp khi ít trường cần dịch, đọc cả bản ghi một lần, không tìm kiếm theo ngôn ngữ. Khó ràng buộc "phải có bản `vi`" (cần `CHECK (name ? 'vi')`), khó tìm full-text theo locale.

### Lưu ý thực tế

- Chỉ dịch trường hiển thị; mã, giá, trạng thái giữ ở bảng gốc.
- Danh mục ít đổi (quốc gia, tiền tệ) có thể để bản dịch ở file i18n của ứng dụng thay vì DB.
- Tìm kiếm đa ngôn ngữ thường đẩy sang Elasticsearch với một field/analyzer cho mỗi ngôn ngữ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Fallback theo chuỗi `en-US` → `en` → mặc định làm ở đâu?" — ở tầng ứng dụng hoặc `COALESCE`, nên có một hàm dùng chung.
- Ý Senior: chọn theo truy vấn — cần lọc/tìm theo ngôn ngữ thì bảng dịch; chỉ hiển thị thì JSON.
- Cache theo `(entity, locale)` vì nội dung dịch ít đổi.
- **Hiểu lầm thường gặp:** thêm cột `name_vi`, `name_en`… — mỗi ngôn ngữ mới là một migration và bảng phình theo số ngôn ngữ.
