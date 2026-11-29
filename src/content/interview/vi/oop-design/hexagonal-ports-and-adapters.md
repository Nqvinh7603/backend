---
title: "Hexagonal architecture (ports and adapters) là gì? Onion/clean khác layered ở điểm cốt lõi nào?"
level: mid
access: free
order: 620
subtopic: architecture
tags: [architecture, hexagonal, clean-architecture]
posts: [kien-truc-layered-hexagonal-clean, ddd-va-cau-truc-package]
related: [dependency-inversion-vs-injection, layered-architecture-entity-dto, domain-model-vs-jpa-entity, adapter-pattern-vs-facade-decorator]
---

## Trả lời ngắn

**Hexagonal** đặt domain/application ở trung tâm, giao tiếp với bên ngoài qua **port** (interface do lõi định nghĩa) và **adapter** (hiện thực cụ thể: REST controller, Kafka consumer, JPA repository, HTTP client). **Port vào** (driving) là use case lõi cung cấp; **port ra** (driven) là thứ lõi cần (lưu đơn, gửi mail). Điểm cốt lõi của onion/clean so với layered: **chiều phụ thuộc hướng vào trong**; domain không phụ thuộc DB hay framework.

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

## Tóm tắt

- Port = interface của lõi; adapter = hiện thực ở rìa.
- Port vào: use case; port ra: thứ lõi cần.
- Phụ thuộc hướng vào trong; domain không biết DB.
- Logic thuần ở lõi, I/O ở vỏ.

## Câu hỏi nối tiếp

- **Chi phí là gì?** Nhiều interface và mapping hơn; với CRUD đơn giản thì không đáng.
- **Giữ kỷ luật thế nào?** ArchUnit/Spring Modulith trong CI thay vì chỉ dựa vào review.
- **Bẫy:** "Hexagonal bắt buộc mỗi thứ một interface." Chỉ cần port ở ranh giới có I/O hoặc cần thay thế.
