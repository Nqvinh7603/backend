---
title: "Hexagonal architecture (ports and adapters) là gì? Onion/clean khác layered ở điểm cốt lõi nào?"
level: mid
access: pro
order: 720
subtopic: architecture
tier: extended
tags: [architecture, hexagonal, clean-architecture]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [dependency-inversion-vs-injection, layered-architecture-entity-dto, domain-model-vs-jpa-entity, adapter-pattern-vs-facade-decorator]
quiz:
  question: "Trong hexagonal, interface `OrderRepository` mà use case dùng để lưu đơn là gì, và ai định nghĩa nó?"
  options:
    - "Adapter vào, do tầng JPA định nghĩa"
    - "Port vào, do REST controller định nghĩa"
    - "Port ra (driven), do lõi ứng dụng định nghĩa"
    - "Adapter ra, do Spring Data tự sinh ra"
  answer: 2
  why: "Port là interface do lõi định nghĩa; thứ lõi cần (lưu đơn) là port ra. Lớp JPA hiện thực nó là adapter ở rìa, nên phụ thuộc hướng vào trong."
  wrong:
    - "Interface là port, không phải adapter. Tầng JPA chỉ hiện thực nó, và lưu đơn là chiều ra, không phải chiều vào."
    - "Port vào là thứ bên ngoài gọi vào lõi, như use case. Controller là adapter gọi port, không định nghĩa port."
    - "Thứ Spring Data sinh ra là phần hiện thực, tức adapter. Interface mà use case dùng thuộc về lõi."
---

## Trả lời ngắn

**Hexagonal** đặt nghiệp vụ ở giữa, nói chuyện với bên ngoài qua **port** (interface do lõi định nghĩa) và **adapter** (hiện thực ở rìa). Khác layered: **phụ thuộc hướng vào trong**.

```mermaid
flowchart TD
  C["REST controller<br/>adapter vào"] --> I["Port vào: use case"]
  I --> D["Domain, application"]
  D --> O["Port ra: interface"]
  J["JPA, Kafka adapter"] -->|"implement"| O
```

**3 ý phải nói:**

1. Port là interface lõi định nghĩa.
2. Adapter vào gọi lõi, adapter ra phục vụ lõi.
3. Domain không biết DB hay framework.

## 1. Port và adapter là gì?

Giống ổ cắm USB của laptop: laptop (lõi) định nghĩa chuẩn cổng, chuột, ổ cứng (adapter) cắm vào theo chuẩn đó.
- **Port vào**: use case lõi cung cấp (`PlaceOrderUseCase`); REST controller, Kafka consumer gọi vào.
- **Port ra**: thứ lõi cần (`OrderRepository`, `PaymentPort`); JPA, HTTP client hiện thực.

```text
adapter.in.web   -> application.port.in   (PlaceOrderUseCase)
                    domain                 (Order, Money)
                    application.port.out  (OrderRepository)
adapter.out.jpa  -> implement OrderRepository
```

## 2. Layered khác hexagonal ở đâu?

| Tiêu chí | Layered | Hexagonal, onion, clean |
|---|---|---|
| Phụ thuộc | trên xuống, nghiệp vụ → DB | hướng vào domain |
| Domain biết DB? | thường có | không |
| Test lõi | cần DB hoặc mock JPA | dùng adapter giả thuần Java |

Hexagonal, onion, clean là **cùng một ý tưởng**; đừng cãi tên, nói về chiều phụ thuộc.

## 3. Lõi lưu dữ liệu mà không biết DB thế nào?

- Lõi định nghĩa `OrderRepository` bằng ngôn ngữ nghiệp vụ: `save(Order)`, không có annotation JPA.
- Adapter JPA hiện thực nó, map sang entity.
- Logic quyết định là hàm thuần ở lõi; phần I/O mỏng ở vỏ.

## Câu hỏi nối tiếp

- **Chi phí là gì?** Nhiều interface và mapping hơn; với CRUD đơn giản thì không đáng.
- **Giữ kỷ luật thế nào?** ArchUnit hoặc Spring Modulith chạy trong CI.
- **Bẫy:** "Hexagonal bắt buộc mỗi thứ một interface." Chỉ cần port ở chỗ có I/O hoặc cần thay thế.
