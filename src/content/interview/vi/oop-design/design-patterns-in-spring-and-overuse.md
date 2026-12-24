---
title: "Spring và JDK dùng những design pattern nào? Khi nào dùng pattern thành over-engineering?"
level: senior
access: pro_only
order: 570
subtopic: behavioral-patterns
tags: [design-patterns, spring, over-engineering, trade-off]
posts: []
related: [proxy-vs-decorator-pattern, avoid-overengineering-ddd-clean, singleton-pattern-java-spring]
quiz:
  question: "Đồng nghiệp đề xuất `PaymentServiceFactoryProvider` cho một `PaymentService` có đúng một implementation, \"để sau này dễ mở rộng\". Phản hồi tốt nhất?"
  options:
    - "Đồng ý, vì factory luôn giúp code tuân thủ Open/Closed"
    - "Chưa cần: viết class cụ thể, tách abstraction khi có use case thứ hai thật"
    - "Đồng ý, nhưng đổi thành Abstract Factory để chuẩn GoF hơn"
    - "Bỏ factory nhưng bắt buộc thêm interface vì Spring cần nó để tạo proxy"
  answer: 1
  why: "Abstraction trước use case thứ hai là đoán tương lai; trích interface sau rất rẻ nhờ IDE. Spring tạo proxy được cho class nhờ CGLIB nên không cần interface chỉ để AOP."
  wrong:
    - "Factory không tự làm code Open/Closed; với một implementation, nó chỉ là thêm một tầng không ai cần."
    - "Abstract Factory dành cho cả họ sản phẩm đi cùng nhau. Ở đây chỉ có một class, nên càng thừa."
    - "Spring proxy được class cụ thể bằng CGLIB, nên không cần interface chỉ để có `@Transactional` hay AOP."
---

## Trả lời ngắn

Spring dùng đầy pattern: Singleton (bean), Factory (`BeanFactory`), Proxy (`@Transactional`), Template Method (`JdbcTemplate`), Observer (event). Pattern là **từ vựng để gọi tên giải pháp**, dùng khi **vấn đề đã có**.

```mermaid
flowchart TD
  P["Định thêm pattern"] --> Q{"Đã có use case<br/>thứ hai thật?"}
  Q -->|"Chưa"| S["Viết thẳng, đơn giản"]
  Q -->|"Có, lặp lần 3"| R["Tách abstraction"]
  S -->|"khi lặp lại"| R
```

**3 ý phải nói:**

1. Gắn pattern với class Spring cụ thể.
2. Không tạo abstraction trước use case thứ hai.
3. Lặp lần ba mới tách.

## 1. Spring và JDK dùng pattern nào?

| Pattern | Ở đâu |
|---|---|
| Proxy | `@Transactional`, `@Cacheable`, `@Async` |
| Template Method | `JdbcTemplate`, `HttpServlet.service` |
| Observer | `ApplicationEventPublisher` + `@EventListener` |
| Chain | Servlet filter, `SecurityFilterChain` |
| Decorator | `new BufferedInputStream(new FileInputStream(f))` |
| Builder | `RestClient.builder()`, `UriComponentsBuilder` |

## 2. Dấu hiệu over-engineering là gì?

Giống mua cả bộ dụng cụ 100 món chỉ để vặn một con vít.
- Interface chỉ có **một implementation mãi mãi**.
- **Factory của factory**, `XxxManager` chỉ chuyển tiếp lời gọi.
- Mở một tính năng phải nhảy qua 5 file mới thấy logic thật.

Ngoại lệ: interface ở **ranh giới** (cửa ra hệ ngoài) vì đổi sau rất đắt.

## 3. Nói gì khi phỏng vấn?

> "Phí vận chuyển có ba hãng, `if/else` ngày càng dài, tôi tách Strategy. Service chỉ có một cách làm thì tôi viết class cụ thể, tách interface khi có use case thứ hai."

Kể **vấn đề trước, pattern sau**; abstraction sai đắt hơn code lặp.

## Câu hỏi nối tiếp

- **Singleton của Spring khác GoF?** Một instance mỗi container, không chặn `new`; xem [Singleton thread-safe và singleton của Spring](https://steelreed.com/interview/oop-design/singleton-pattern-java-spring/).
- **`RestTemplate` còn dùng không?** Deprecated từ Spring Framework 7.1, sẽ bị xoá ở 8.0; code mới dùng `RestClient`.
- **Bẫy:** "Biết nhiều pattern là thiết kế tốt." Người phỏng vấn chấm phần **khi nào không dùng**.
