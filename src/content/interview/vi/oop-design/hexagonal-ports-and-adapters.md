---
title: "Hexagonal architecture (ports and adapters) là gì? Onion/clean khác layered ở điểm cốt lõi nào?"
level: mid
access: free
order: 620
subtopic: architecture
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
---

## Trả lời ngắn

**Hexagonal** đặt domain/application ở giữa, nói chuyện với bên ngoài qua **port** (interface do lõi định nghĩa) và **adapter** (hiện thực ở rìa). Khác layered ở chỗ **chiều phụ thuộc hướng vào trong**: domain không biết DB hay framework.

```mermaid
flowchart TD
  C["REST controller<br/>adapter vào"] --> I["Port vào: use case"]
  I --> D["Domain, application"]
  D --> O["Port ra: interface"]
  J["JPA, Kafka adapter"] -->|"implement"| O
```

**3 ý phải nói:**

1. **Port = interface do lõi định nghĩa**; **adapter** = hiện thực ở rìa (REST controller, Kafka consumer, JPA repository, HTTP client).
2. **Port vào** (driving) là use case lõi cung cấp; **port ra** (driven) là thứ lõi cần (lưu đơn, gửi mail).
3. **Phụ thuộc hướng vào trong**; logic thuần ở lõi, I/O ở vỏ (functional core, imperative shell).

## 1. Cấu trúc package trông thế nào?

```text
adapter.in.web     -> application.port.in  (PlaceOrderUseCase)
                      application.service  (PlaceOrderService)
                      domain               (Order, Money)
                      application.port.out (OrderRepository, PaymentPort)
adapter.out.jpa    -> implement OrderRepository
adapter.out.stripe -> implement PaymentPort
```

## 2. Layered khác hexagonal ở đâu?

| Tiêu chí | Layered | Hexagonal/onion/clean |
|---|---|---|
| Phụ thuộc | trên xuống, business → persistence | hướng vào domain |
| Domain biết DB? | thường có (entity JPA) | không |
| Test lõi | cần DB hoặc mock JPA | fake adapter thuần Java |

Hexagonal, onion, clean là **các biến thể của cùng ý tưởng**; đừng tranh luận tên, hãy nói về **dependency rule**.

## 3. Domain lưu dữ liệu mà không phụ thuộc DB bằng cách nào?

- Lõi định nghĩa `OrderRepository` **bằng ngôn ngữ nghiệp vụ** (`save(Order)`, `findById(OrderId)`), không có `Pageable` hay annotation JPA.
- **Adapter persistence** implement nó, ánh xạ sang entity JPA.
- Đây chính là **Dependency Inversion**: interface ở lõi, implementation ở rìa.
- Repository interface đặt cạnh aggregate nó lưu, **không đặt trong package infrastructure**.

## 4. Functional core, imperative shell là gì?

- **Lõi chức năng**: logic quyết định là hàm thuần (nhận dữ liệu, trả kết quả/quyết định). Test bằng unit test nhanh, không cần mock.
- **Vỏ mệnh lệnh**: phần mỏng làm I/O (đọc DB, gọi API, ghi). Test bằng vài integration test (Testcontainers).

## Câu hỏi nối tiếp

- **Chi phí là gì?** Nhiều interface và mapping hơn; với CRUD đơn giản thì không đáng.
- **Giữ kỷ luật thế nào?** ArchUnit/Spring Modulith trong CI thay vì chỉ dựa vào review.
- **Bẫy:** "Hexagonal bắt buộc mỗi thứ một interface." Chỉ cần port ở ranh giới có I/O hoặc cần thay thế.
