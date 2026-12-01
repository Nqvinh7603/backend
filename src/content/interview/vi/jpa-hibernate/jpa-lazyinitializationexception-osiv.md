---
title: "LazyInitializationException xảy ra khi nào? Open-session-in-view là gì và vì sao nên tắt?"
level: mid
access: free
order: 530
subtopic: queries-performance
tags: [lazy-loading, osiv, spring-boot]
posts: [jpa-persistence-context-va-n-plus-1, orm-va-jpa-phan-2, loi-thuong-gap-spring-boot-va-cach-debug]
related: [jpa-fetch-type-lazy-vs-eager, jpa-n-plus-one-problem, jpa-entity-vs-dto-api-response]
quiz:
  question: "Tắt OSIV xong, API trả `Order` gặp `LazyInitializationException` ở `items`. Cách sửa đúng là gì?"
  options:
    - "Load đủ `items` trong service bằng `JOIN FETCH` rồi map sang DTO"
    - "Đổi `items` sang `FetchType.EAGER`"
    - "Bật `hibernate.enable_lazy_load_no_trans`"
    - "Bật lại `spring.jpa.open-in-view` cho endpoint đó"
  answer: 0
  why: "Sửa đúng là nạp đủ dữ liệu trong transaction. EAGER gây N+1 ở mọi chỗ, còn `enable_lazy_load_no_trans` và OSIV chỉ che lỗi bằng query ẩn ngoài transaction."
---

## Trả lời ngắn

**`LazyInitializationException`** xảy ra khi code chạm quan hệ LAZY chưa load **sau khi persistence context đã đóng**, thường lúc Jackson serialize. **OSIV** giữ context mở suốt request nên lỗi "biến mất", đổi lại là **N+1 ẩn** và **giữ connection lâu**; nên tắt.

```mermaid
flowchart TD
  R["request vào"] --> S["service mở transaction"]
  S --> Q{"Đã load đủ<br/>quan hệ LAZY?"}
  Q -->|"có: JOIN FETCH, DTO"| OK["trả JSON an toàn"]
  Q -->|"không"| J["Jackson chạm LAZY<br/>sau khi context đóng"]
  J --> E["LazyInitializationException"]
```

**3 ý phải nói:**

1. Sửa đúng là **load đủ trong transaction**: `JOIN FETCH`, `@EntityGraph`, projection DTO, hoặc map sang DTO trong service.
2. **OSIV** che lỗi bằng **N+1 ẩn** và giữ connection suốt request (HikariCP mặc định chỉ 10); EAGER hay `enable_lazy_load_no_trans` cũng là sửa sai.
3. Spring Boot **bật OSIV mặc định**; tắt bằng **`spring.jpa.open-in-view=false`**.

## 1. Lỗi xảy ra thế nào?

```java
@Transactional
public Order find(Long id) { return repo.findById(id).orElseThrow(); }   // context đóng khi return

// controller
order.getItems().size();   // LazyInitializationException
```

## 2. Sửa đúng là gì?

**Load đủ dữ liệu trong transaction**, theo từng use case:

- **`JOIN FETCH`** hoặc **`@EntityGraph`** cho truy vấn cần quan hệ.
- **Projection DTO**: query thẳng ra DTO.
- **Map sang DTO trong service**, bên trong transaction.
- **`@BatchSize`/`default_batch_fetch_size`** khi duyệt collection của nhiều cha.

## 3. Những cách sửa sai?

- **Đổi sang EAGER**: N+1 khắp nơi.
- **`hibernate.enable_lazy_load_no_trans=true`**: mỗi lần lazy load mở session và connection mới, ngoài transaction.
- **`Hibernate.initialize`** rải rác khắp code.

## 4. Vì sao OSIV có hại?

- **N+1 ẩn**: lazy query chạy trong serializer, ngoài tầm service, không ai thấy.
- **Cạn pool**: connection có thể bị giữ suốt request, cả lúc gọi API ngoài hay render chậm; HikariCP mặc định chỉ 10 connection.
- **Không nhất quán**: lazy load ngoài transaction chạy autocommit, có thể thấy dữ liệu khác lúc đọc trước đó.

## Câu hỏi nối tiếp

- **Tắt OSIV ở dự án cũ thế nào?** Bật log hoặc test đếm query, sửa từng endpoint lỗi, rồi mới tắt.
- **Ranh giới transaction nằm đâu?** Ở tầng service; dữ liệu ra khỏi service phải là DTO đã đầy đủ.
- **`enable_lazy_load_no_trans` có lúc nào ổn?** Gần như không; nó là anti-pattern.
- **Bẫy:** "Bật OSIV là sửa được LazyInitializationException." Nó chỉ dời vấn đề thành hiệu năng.
