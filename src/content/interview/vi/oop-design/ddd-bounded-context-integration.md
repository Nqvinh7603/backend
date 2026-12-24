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
  question: "Context Billing cần thông tin sản phẩm từ context Catalog. Cách tích hợp nào page khuyên?"
  options:
    - "Billing đọc thẳng bảng `product` trong DB của Catalog"
    - "Gọi API hoặc nghe event của Catalog, dịch qua anti-corruption layer"
    - "Dùng chung class `Product` của Catalog qua một thư viện chung"
    - "Gộp Catalog và Billing để chỉ còn một `Product` duy nhất"
  answer: 1
  why: "Context giao tiếp qua hợp đồng hẹp (API, integration event) có ACL dịch mô hình. Chung bảng hay chung entity làm hai context dính chặt, đổi một bên là vỡ bên kia."
  wrong:
    - "Đọc thẳng bảng làm Billing phụ thuộc schema của Catalog: Catalog đổi cột là Billing vỡ."
    - "Chung class thì mọi thay đổi `Product` của Catalog kéo theo Billing, dù hai bên cần những field khác nhau."
    - "Sản phẩm ở Catalog và ở Billing mang nghĩa khác nhau; gộp lại cho một model phình to phục vụ cả hai."
---

## Trả lời ngắn

**Bounded context** là vùng mà **từ ngữ và mô hình có một nghĩa duy nhất**. Các context nói chuyện qua **API hoặc event**, **không chung bảng DB**.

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

## 1. Vì sao cùng một từ lại khác nghĩa?

Giống từ "khách" ở khách sạn: lễ tân cần tên và giấy tờ, nhà bếp cần món ăn kiêng, kế toán cần hoá đơn. Ép mọi thứ vào một class `Product` 15 field thì đổi một field là mọi đội phải họp.

## 2. Tích hợp đồng bộ hay bất đồng bộ?

| Cách | Hoạt động | Đánh đổi |
|---|---|---|
| Đồng bộ (REST) | A gọi API của B, dịch DTO qua ACL | đơn giản; B chết thì A ảnh hưởng |
| Bất đồng bộ (event) | B phát `ProductUpdated`, A lưu bản sao cần dùng | lỏng, chịu lỗi tốt; dữ liệu trễ một chút |

Phát event cùng transaction với thay đổi dữ liệu bằng **outbox**.

## 3. Những gì không nên làm?

- **Đọc thẳng bảng DB của context khác**: bảng thành API ngầm, không ai dám đổi.
- **Dùng chung thư viện entity** giữa các service.
- **Event chứa nguyên entity nội bộ**: chỉ gửi dữ liệu bên kia cần.

## Câu hỏi nối tiếp

- **Domain event khác integration event?** Domain event dùng trong context; integration event là hợp đồng công khai giữa các context.
- **Tìm ranh giới thế nào?** Chỗ từ ngữ đổi nghĩa, cách chia đội, buổi event storming với nghiệp vụ.
- **Bẫy:** "Một bounded context = một microservice." Nó là ranh giới mô hình; có thể chỉ là một module trong monolith.
