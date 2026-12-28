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

Spring dùng nhiều pattern: bean là Singleton, `BeanFactory` là Factory, `@Transactional` là Proxy, `JdbcTemplate` là Template Method. Chỉ thêm pattern khi vấn đề đã có.

```mermaid
flowchart TD
  P["Định thêm pattern"] --> Q{"Đã có use case<br/>thứ hai thật?"}
  Q -->|"Chưa"| S["Viết thẳng, đơn giản"]
  Q -->|"Có, lặp lần 3"| R["Tách abstraction"]
  S -->|"khi lặp lại"| R
```

**3 ý phải nói:**

1. Gắn pattern với class Spring cụ thể.
2. Chưa có use case thứ hai thì chưa tách.
3. Code lặp lần ba mới gom.

## 1. Các design pattern có sẵn trong Spring và JDK

Đặt breakpoint trong một method `@Transactional`, bạn thấy `TransactionInterceptor` chạy trước code của mình, và bean được gọi có tên class đuôi `$$SpringCGLIB$$0`. Spring đã bọc bean trong một proxy để mở và đóng transaction. Các pattern khác cũng nằm ở những chỗ cụ thể:

| Pattern | Ở đâu |
|---|---|
| Proxy | `@Transactional`, `@Cacheable`, `@Async` |
| Template Method | `JdbcTemplate`, `HttpServlet.service` |
| Observer | `ApplicationEventPublisher` + `@EventListener` |
| Chain | Servlet filter, `SecurityFilterChain` |
| Decorator | `new BufferedInputStream(new FileInputStream(f))` |
| Builder | `RestClient.builder()`, `UriComponentsBuilder` |

## 2. Factory thừa khi chỉ có một implementation

Để tìm dòng trừ tiền, bạn mở `PaymentServiceFactoryProvider`, sang factory, sang interface, sang một `PaymentManager` chỉ chuyển tiếp lời gọi, rồi mới tới class làm việc thật. Cả dãy phục vụ đúng một implementation.

Viết thẳng class cụ thể. Khi có cách làm thứ hai, IDE trích interface giúp bạn, rất rẻ. Spring cũng không đòi interface để tạo proxy, vì CGLIB bọc được class. Riêng chỗ gọi ra hệ ngoài thì nên có interface từ sớm, vì đổi về sau đắt.

## 3. Cách trình bày design pattern khi phỏng vấn

Nói vấn đề trước, tên pattern sau:

> "Phí vận chuyển có ba hãng, `if/else` ngày càng dài, tôi tách Strategy. Service chỉ có một cách làm thì tôi viết class cụ thể."

## Câu hỏi nối tiếp

- **Singleton của Spring khác GoF?** Một instance mỗi container, không chặn `new`; xem [Singleton thread-safe và singleton của Spring](https://steelreed.com/interview/oop-design/singleton-pattern-java-spring/).
- **`RestTemplate` còn dùng không?** Deprecated từ Spring Framework 7.1, sẽ bị xoá ở 8.0; code mới dùng `RestClient`.
- **Bẫy:** Kể một mạch mười pattern mà không nói được lúc nào mình bỏ qua chúng thì dễ mất điểm senior. Chuẩn bị sẵn một ví dụ bạn chọn viết thẳng.
