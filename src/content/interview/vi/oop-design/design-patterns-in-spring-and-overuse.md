---
title: "Spring và JDK dùng những design pattern nào? Khi nào dùng pattern thành over-engineering?"
level: senior
access: pro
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
---

## Trả lời ngắn

Spring là **bộ sưu tập pattern đang chạy**: Singleton (bean), Factory (`BeanFactory`), Proxy (AOP, `@Transactional`), Template Method (`JdbcTemplate`), Observer (event)… Nhưng pattern là **từ vựng để gọi tên giải pháp**, không phải mục tiêu: dùng khi **vấn đề đã xuất hiện**, không phải "để sau này".

```mermaid
flowchart TD
  P["Định thêm pattern"] --> Q{"Đã có use case<br/>thứ hai thật?"}
  Q -->|"Chưa"| S["Viết thẳng, đơn giản"]
  Q -->|"Có, lặp lần 3"| R["Tách abstraction"]
  S -->|"khi lặp lại"| R
```

**3 ý phải nói:**

1. Kể được pattern **gắn với class Spring/JDK cụ thể**: Proxy ↔ `@Transactional`, Template ↔ `JdbcTemplate`, Decorator ↔ `BufferedInputStream`.
2. Dấu hiệu over-engineering: **interface một implementation mãi mãi**, **factory của factory**, **pattern trước use case thứ hai**.
3. **Rule of three**: lặp lần ba mới trừu tượng hoá; đơn giản bây giờ, refactor khi cần nhờ có test.

## 1. Spring và JDK dùng pattern nào?

| Pattern | Ở đâu |
|---|---|
| Singleton | bean scope mặc định (một instance mỗi container, không phải `static`) |
| Factory | `BeanFactory`, `FactoryBean<T>`; JDK `List.of`, `Calendar.getInstance` |
| Proxy | AOP: `@Transactional`, `@Cacheable`, `@Async` (JDK dynamic proxy / CGLIB) |
| Template Method | `JdbcTemplate`, `RestTemplate`, `AbstractController`, `HttpServlet.service` |
| Observer | `ApplicationEventPublisher` + `@EventListener` |
| Strategy | inject `List`/`Map` bean, `Comparator`, `HandlerMethodArgumentResolver` |
| Adapter | `HandlerAdapter`: `DispatcherServlet` gọi mọi kiểu handler qua một interface |
| Chain | Servlet filter, `SecurityFilterChain`, `HandlerInterceptor` |
| Builder | `UriComponentsBuilder`, `RestClient.builder()`, Lombok `@Builder`, `HttpRequest.newBuilder()` |
| Decorator | `new BufferedInputStream(new FileInputStream(f))`, `Collections.unmodifiableList` |

Proxy và Decorator khác nhau ở ý đồ, xem [Proxy và Decorator](/interview/oop-design/proxy-vs-decorator-pattern/).

## 2. Dấu hiệu over-engineering là gì?

- **Interface có đúng một implementation, không có lý do thứ hai**: Spring proxy được class (CGLIB), Mockito mock được class.
- **Factory của factory**, `XxxManager`/`XxxProvider` chỉ chuyển tiếp lời gọi.
- **Pattern có trước vấn đề**: Strategy cho một thuật toán duy nhất, Observer cho một listener.
- Mở một tính năng phải nhảy qua 5 file mới tới logic thật.

Ngoại lệ hợp lý: interface ở **ranh giới** (port tới hệ thống ngoài, module khác) vì đổi nó sau rất đắt.

## 3. Rule of three nghĩa là gì?

- Lần một: viết thẳng. Lần hai: chấp nhận lặp, ghi chú. Lần ba: **giờ mới thấy rõ phần chung**, tách abstraction.
- Abstraction sai đắt hơn code lặp: mọi use case mới phải uốn theo nó.
- Điều kiện để dám trì hoãn: **có test**, refactor sau là rẻ.

## 4. Nói gì khi phỏng vấn?

> "Tôi dùng pattern như từ vựng. Ví dụ phí vận chuyển có ba hãng với `if/else` ngày càng dài, tôi tách Strategy với registry; còn service chỉ có một cách làm thì tôi viết class cụ thể, tách interface khi có use case thứ hai."

Luôn kể **vấn đề trước, pattern sau**, kèm cái giá phải trả.

## Câu hỏi nối tiếp

- **Singleton của Spring khác GoF?** Một instance **mỗi container**, không chặn `new`; chi tiết ở [Singleton thread-safe và singleton của Spring](/interview/oop-design/singleton-pattern-java-spring/).
- **`RestTemplate` còn dùng không?** Đang ở chế độ bảo trì; code mới dùng `RestClient` (đồng bộ) hoặc `WebClient`.
- **Pattern nào JDK dùng nhiều nhất?** Iterator (mọi collection), Decorator (IO), Factory method tĩnh.
- **Bẫy:** "Biết nhiều pattern = thiết kế tốt." Người phỏng vấn senior chấm phần **khi nào không dùng**.
