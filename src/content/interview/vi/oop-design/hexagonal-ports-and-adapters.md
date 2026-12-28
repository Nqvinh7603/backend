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

Hexagonal đặt nghiệp vụ ở lõi, còn JPA, REST là adapter ở rìa. Layered phụ thuộc xuống DB; ở đây mọi phụ thuộc hướng vào lõi.

```mermaid
flowchart TD
  C["REST controller<br/>adapter vào"] --> I["Port vào: use case"]
  I --> D["Domain, application"]
  D --> O["Port ra: interface"]
  J["JPA, Kafka adapter"] -->|"implement"| O
```

**3 ý phải nói:**

1. Port là interface do lõi định nghĩa.
2. Adapter vào gọi lõi, adapter ra phục vụ lõi.
3. Domain không biết DB hay framework.

## 1. Đường đi của một đơn hàng qua port và adapter

`OrderController` nhận JSON rồi gọi `PlaceOrderUseCase`. Đây là port vào, tức việc mà lõi cho bên ngoài gọi. Use case kiểm tra đơn, tính tiền, rồi gọi `OrderRepository.save(order)`. `OrderRepository` là port ra, tức thứ lõi cần bên ngoài làm giúp.

```text
adapter.in.web   -> application.port.in   (PlaceOrderUseCase)
                    domain                 (Order, Money)
                    application.port.out  (OrderRepository)
adapter.out.jpa  -> implement OrderRepository
```

Interface `OrderRepository` nằm trong package của lõi và nhận `Order`, không có annotation JPA nào. Class trong `adapter.out.jpa` hiện thực nó và map `Order` sang entity. Nhờ vậy lõi lưu được đơn mà không import JPA.

## 2. Layered phụ thuộc xuống DB, hexagonal phụ thuộc vào lõi

Trong layered, service thường gọi thẳng repository của Spring Data và dùng luôn entity JPA. Đổi cách lưu thì tầng nghiệp vụ phải sửa theo, và test nghiệp vụ cần DB hoặc mock repository. Trong hexagonal, test truyền vào một `OrderRepository` giả viết bằng `HashMap` là đủ.

Onion và clean architecture đặt tên các vòng khác đi nhưng giữ cùng quy tắc về chiều phụ thuộc.

Nên chọn layered cho service CRUD vì ít file và không phải map. Hexagonal đáng dùng khi có nhiều quy tắc nghiệp vụ, hoặc phải nối với nhiều hệ thống ngoài.

## Câu hỏi nối tiếp

- **Kafka consumer là adapter vào hay ra?** Vào, vì nó nhận message rồi gọi use case. Kafka producer là adapter ra.
- **Giữ chiều phụ thuộc thế nào khi đội đông lên?** Viết quy tắc bằng ArchUnit hoặc Spring Modulith và chạy trong CI.
- **Bẫy:** Tạo interface cho mọi class trong lõi chỉ làm code dài thêm. Port ra chỉ cần ở chỗ có I/O hoặc chỗ thật sự phải thay thế.
