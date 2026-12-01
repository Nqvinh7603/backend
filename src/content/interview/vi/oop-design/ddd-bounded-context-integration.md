---
title: "Bounded context là gì? Hai bounded context giao tiếp thế nào mà không dính chặt?"
level: senior
access: pro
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
---

## Trả lời ngắn

**Bounded context** là ranh giới trong đó **một mô hình và ngôn ngữ chung có nghĩa nhất quán**. Các context giao tiếp qua **hợp đồng hẹp** (API hoặc integration event) có **anti-corruption layer**, **không chung bảng DB hay entity**.

```mermaid
flowchart TD
  P["Từ Product"] --> C["Catalog: mô tả, ảnh"]
  P --> I["Inventory: tồn theo kho"]
  P --> B["Billing: giá, thuế"]
  C -->|"integration event"| A["ACL dịch mô hình"]
  A --> B
```

**3 ý phải nói:**

1. Cùng một từ "Product" là **ba khái niệm** ở Catalog, Inventory, Billing; ép thành một class khổng lồ là nguồn coupling.
2. Giao tiếp qua **API công khai hoặc integration event**, có **ACL** dịch mô hình bên kia; **không chia sẻ DB**.
3. Bounded context là **ranh giới mô hình**, chưa chắc là ranh giới triển khai (một service).

## 1. Tích hợp đồng bộ hay bất đồng bộ?

| Cách | Hoạt động | Đánh đổi |
|---|---|---|
| Đồng bộ (REST/gRPC) | A gọi API của B; ACL/adapter của A dịch DTO của B | đơn giản; coupling về thời gian (B chết thì A chết) |
| Bất đồng bộ (event) | B phát `OrderPlaced` (integration event có version, chỉ dữ liệu cần thiết); A lưu bản sao cục bộ cần dùng | lỏng, chịu lỗi tốt; nhất quán cuối cùng |

Dùng **outbox** để phát event cùng transaction với thay đổi dữ liệu.

## 2. Context map mô tả những quan hệ nào?

| Quan hệ | Ý nghĩa |
|---|---|
| Customer/Supplier | upstream lắng nghe nhu cầu downstream |
| Conformist | downstream chấp nhận mô hình upstream (thường với hệ ngoài lớn) |
| Anti-corruption layer | downstream dịch để tự bảo vệ |
| Open host service / Published language | upstream cung cấp API/schema chuẩn cho nhiều client |
| Shared kernel | chia sẻ một phần mô hình nhỏ, phải phối hợp chặt |

## 3. Những gì không nên làm?

- **Chia sẻ database**: bảng của context khác thành API ngầm, không ai dám đổi.
- **Dùng chung thư viện entity** giữa các service.
- **Event chứa cả entity nội bộ**.

## 4. Một bounded context có phải một service?

Không bắt buộc. Bounded context là **ranh giới mô hình**, ứng viên tự nhiên cho module hoặc microservice. **Monolith module hoá** (Spring Modulith) với mỗi context một module là bước đầu tốt.

## Câu hỏi nối tiếp

- **Domain event khác integration event?** Domain event dùng trong context; integration event là hợp đồng công khai giữa các context.
- **Tìm ranh giới thế nào?** Event storming, nơi từ ngữ đổi nghĩa, cấu trúc đội (Conway).
- **Tiến hoá schema event?** Thêm field tuỳ chọn, schema registry, consumer chịu được field lạ.
- **Bẫy:** "Một bounded context = một microservice." Nó là ranh giới mô hình; triển khai có thể là module trong monolith.

::::deep[Ví dụ: một "Customer", ba mô hình, và ACL trông thế nào]
```java
// Sales context
record Customer(String id, String name, BigDecimal creditLimit, String discountTier) {}
// Support context
record Customer(String id, String name, String supportPlan, int priorityLevel) {}
// Shipping context
record Customer(String id, String name, Address shippingAddress, String preferredCarrier) {}
```

Chỉ `id` là chung; mỗi context giữ đúng những gì nghiệp vụ của nó cần. Gộp lại thành một class 15 field thì mọi đội phải phối hợp mỗi lần đổi một field.

Anti-corruption layer là một adapter nhỏ ở phía downstream:

```java
@Component
class OrderTranslator {                       // trong Shipping
    ShippingOrder from(OrderResponse o) {      // DTO của Order service
        return new ShippingOrder(o.id(), o.shippingAddress(), totalWeight(o.items()));
    }
}
```

Order đổi response thì chỉ sửa `OrderTranslator`, phần còn lại của Shipping không biết gì.
::::
