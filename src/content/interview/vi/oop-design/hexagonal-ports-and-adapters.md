---
title: "Hexagonal architecture (ports and adapters) là gì? Onion/clean khác layered ở điểm cốt lõi nào?"
level: mid
access: free
order: 290
tags: [architecture, hexagonal, clean-architecture]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [dependency-inversion-vs-injection, layered-architecture-entity-dto, domain-model-vs-jpa-entity, adapter-pattern-vs-facade-decorator]
---

## Trả lời ngắn

Hexagonal đặt domain/application ở trung tâm và giao tiếp với thế giới bên ngoài qua **port** (interface do lõi định nghĩa) và **adapter** (hiện thực cụ thể: REST controller, Kafka consumer, JPA repository, HTTP client). Port vào (driving) là use case lõi cung cấp; port ra (driven) là thứ lõi cần (lưu đơn, gửi mail). Điểm cốt lõi của onion/clean so với layered: chiều phụ thuộc hướng **vào trong** — domain không phụ thuộc DB hay framework; DB là chi tiết ở vòng ngoài.

## Giải thích sâu

```text
adapter.in.web   -> application.port.in  (PlaceOrderUseCase)
                    application.service  (PlaceOrderService)
                    domain               (Order, Money)
                    application.port.out (OrderRepository, PaymentPort)
adapter.out.jpa  -> implement OrderRepository
adapter.out.stripe -> implement PaymentPort
```

### Domain cần lưu dữ liệu mà không phụ thuộc DB
Domain/application định nghĩa `OrderRepository` bằng ngôn ngữ nghiệp vụ (`save(Order)`, `findById(OrderId)`), không có `Pageable` hay annotation JPA. Adapter persistence implement nó, ánh xạ sang entity JPA. Đây chính là Dependency Inversion: interface nằm ở lõi, implementation nằm ở rìa. Repository interface đặt cạnh domain/aggregate mà nó lưu, không đặt trong package infrastructure.

| | Layered | Hexagonal/onion/clean |
|---|---|---|
| Phụ thuộc | Trên xuống, business → persistence | Hướng vào domain |
| Domain biết DB? | Thường có (entity JPA) | Không |
| Test lõi | Cần DB hoặc mock JPA | Fake adapter thuần Java |

### Functional core, imperative shell
Đẩy logic quyết định vào hàm thuần (nhận dữ liệu, trả kết quả/quyết định), để phần vỏ làm I/O (đọc DB, gọi API, ghi). Lõi test bằng unit test nhanh không cần mock; vỏ mỏng test bằng vài integration test (Testcontainers).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hexagonal, onion, clean là các biến thể của cùng ý tưởng; đừng tranh luận tên, nói về dependency rule.
- Chi phí: nhiều interface và mapping hơn; với CRUD đơn giản thì không đáng.
- Senior: giữ kỷ luật bằng ArchUnit/Spring Modulith thay vì chỉ dựa vào review.
- **Hiểu lầm thường gặp:** "Hexagonal bắt buộc mỗi thứ một interface". Chỉ cần port ở ranh giới có I/O hoặc cần thay thế.
