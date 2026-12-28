---
title: "Bounded context là gì? Hai bounded context giao tiếp thế nào mà không dính chặt?"
level: senior
access: pro_only
order: 830
subtopic: ddd
tags: [ddd, bounded-context, integration]
posts: [ddd-va-cau-truc-package]
related: [ddd-entity-value-object-aggregate, adapter-pattern-vs-facade-decorator, spring-eventlistener-vs-transactional]
quiz:
  question: "Context Billing cần thông tin sản phẩm từ context Catalog. Nên tích hợp theo cách nào?"
  options:
    - "Billing đọc thẳng bảng `product` trong DB của Catalog"
    - "Gọi API hoặc nghe event của Catalog, dịch qua anti-corruption layer"
    - "Dùng chung class `Product` của Catalog qua một thư viện chung"
    - "Gộp Catalog và Billing để chỉ còn một `Product` duy nhất"
  answer: 1
  why: "Context giao tiếp qua hợp đồng hẹp (API, integration event) có ACL dịch mô hình. Chung bảng hay chung entity làm hai context phụ thuộc chặt, đổi một bên là hỏng bên kia."
  wrong:
    - "Đọc thẳng bảng làm Billing phụ thuộc schema của Catalog: Catalog đổi cột là Billing lỗi."
    - "Chung class thì mọi thay đổi `Product` của Catalog kéo theo Billing, dù hai bên cần những field khác nhau."
    - "Sản phẩm ở Catalog và ở Billing mang nghĩa khác nhau; gộp lại thì một model quá lớn phải phục vụ cả hai."
---

## Trả lời ngắn

Bounded context là vùng mà mỗi từ và mô hình chỉ có một nghĩa. Các context nói chuyện qua API hoặc event, có lớp dịch ở giữa.

```mermaid
flowchart TD
  P["Từ Product"] --> C["Catalog: mô tả, ảnh"]
  P --> I["Inventory: tồn theo kho"]
  P --> B["Billing: giá, thuế"]
  C -->|"integration event"| A["ACL dịch mô hình"]
  A --> B
```

**3 ý phải nói:**

1. Cùng một từ có nghĩa khác ở mỗi context.
2. Giao tiếp qua API hoặc event, không chung DB.
3. Bounded context chưa chắc là một service.

## 1. `Product` của Catalog khác `Product` của Billing

Đội Catalog đổi field `imageUrl` thành danh sách ảnh, Billing build lỗi theo, dù nó chỉ cần giá và thuế. Nguyên nhân là hai bên dùng chung một class `Product` 15 field.

Chia theo bounded context thì mỗi bên có `Product` riêng: Catalog giữ mô tả và ảnh, Inventory giữ tồn theo kho, Billing giữ giá và thuế. Ba bên nối với nhau bằng product id.

## 2. Chọn REST hay integration event giữa hai context

Gọi REST thì đơn giản và đọc được bản mới, nhưng Catalog dừng là Billing bị ảnh hưởng. Nếu Catalog phát `ProductUpdated` và Billing lưu bản sao, Billing vẫn chạy khi Catalog dừng. Dữ liệu trễ một chút; chấp nhận được thì nên chọn event.

Cách nào cũng cần anti-corruption layer (ACL) dịch dữ liệu sang mô hình của Billing. Bên phát dùng outbox, ghi event cùng transaction với dữ liệu để không mất event.

## 3. Chung bảng hoặc chung thư viện entity làm hai context dính chặt

Billing đọc thẳng bảng `product` thì Catalog không dám đổi tên cột nữa. Thư viện entity dùng chung cũng vậy: sửa một field là mọi service phải nâng version.

Event cũng chỉ nên chứa field bên nhận cần, đừng gửi nguyên entity.

## Câu hỏi nối tiếp

- **Domain event khác integration event?** Domain event dùng trong context; integration event là hợp đồng công khai giữa các context.
- **Tìm ranh giới thế nào?** Chỗ từ ngữ đổi nghĩa, cách chia đội, buổi event storming với nghiệp vụ.
- **Bẫy:** Coi mỗi bounded context là một microservice thì dễ tách quá sớm. Nó có thể chỉ là một module trong monolith.
