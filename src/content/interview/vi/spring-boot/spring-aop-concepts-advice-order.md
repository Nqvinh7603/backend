---
title: "AOP trong Spring là gì? Các loại advice chạy theo thứ tự nào và nhiều aspect thì cái nào chạy trước?"
level: mid
access: pro
order: 410
subtopic: aop-proxy
tags: [aop, aspect, advice]
posts: [spring-aop-proxy-advice-va-bean-post-processor]
related: [spring-jdk-dynamic-proxy-vs-cglib, transactional-self-invocation-rollback-rules]
quiz:
  question: "Method có cả aspect retry và `@Transactional`. Muốn mỗi lần retry chạy trong một transaction mới thì đặt `@Order` thế nào?"
  options:
    - "Transaction có `@Order` nhỏ hơn retry để bọc ngoài"
    - "Hai aspect cùng `@Order` để chúng chạy song song"
    - "`@Order` chỉ áp dụng cho filter, không ảnh hưởng aspect"
    - "Retry có `@Order` nhỏ hơn transaction để bọc ngoài"
  answer: 3
  why: "`@Order` nhỏ là vỏ ngoài: vào trước, ra sau. Retry bọc ngoài thì mỗi lần thử mở transaction mới; nếu transaction bọc ngoài, retry chạy lại trong transaction đã hỏng."
---

## Trả lời ngắn

**AOP** tách việc **cắt ngang** (transaction, log, metric, retry) ra khỏi nghiệp vụ. Nhiều aspect cùng khớp thì xếp theo **`@Order`**: số nhỏ là **vỏ ngoài cùng**, vào trước và ra sau cùng.

```mermaid
flowchart TD
  C["Caller"] --> R["Retry: @Order nhỏ<br/>vỏ ngoài"]
  R --> T["Transaction: @Order lớn"]
  T --> M["Method nghiệp vụ"]
  M -->|"ra theo chiều ngược"| R
```

**3 ý phải nói:**

1. AOP tách việc **cắt ngang** khỏi nghiệp vụ; Spring AOP chạy qua **proxy**.
2. Trong một aspect: **Around → Before → method → AfterReturning/AfterThrowing → After → Around**.
3. **`@Order` nhỏ là vỏ ngoài**: vào trước, ra sau; vì vậy **retry phải bọc ngoài transaction**.

## 1. Các khái niệm chính là gì?

- **Aspect**: module chứa logic cắt ngang.
- **Join point**: điểm có thể chen vào; trong Spring AOP chỉ là lời gọi method.
- **Pointcut**: biểu thức chọn join point, ví dụ `@annotation(RetryOnDeadlock)`.
- **Advice**: code chạy tại đó: `@Before`, `@AfterReturning`, `@AfterThrowing`, `@After`, `@Around`.

## 2. Trong một aspect, advice chạy theo thứ tự nào?

```text
@Around (trước proceed)
  → @Before → method
  → @AfterReturning hoặc @AfterThrowing
  → @After (như finally)
@Around (sau proceed)
```

Dùng `@Around` khi cần điều khiển lời gọi: đo thời gian, retry, cache, đổi tham số. Còn lại chọn advice hẹp hơn cho dễ đọc.

## 3. Vì sao retry deadlock phải nằm ngoài transaction?

Nếu retry nằm trong, lần thử lại vẫn dùng transaction đã bị DB rollback và sẽ thất bại. Transaction advice mặc định có order thấp nhất (`LOWEST_PRECEDENCE`), nên `@Order(1)` nằm ngoài nó.

```java
@Aspect @Component @Order(1)        // ngoài transaction
class RetryOnDeadlockAspect {
    @Around("@annotation(RetryOnDeadlock)")
    Object retry(ProceedingJoinPoint pjp) throws Throwable {
        for (int i = 1; ; i++) {
            try { return pjp.proceed(); }
            catch (CannotAcquireLockException e) { if (i == 3) throw e; Thread.sleep(50L * i); }
        }
    }
}
```

## 4. Spring AOP khác AspectJ ra sao?

| Tiêu chí | Spring AOP | AspectJ |
|---|---|---|
| Cơ chế | Proxy lúc runtime | Weaving bytecode (lúc compile/load) |
| Join point | Method gọi qua proxy | Method, constructor, field, cả self-invocation |
| Phạm vi | Chỉ bean Spring | Mọi object |

## Câu hỏi nối tiếp

- **Hai advice cùng loại trong một aspect chạy theo thứ tự nào?** Không xác định; muốn chắc thì tách aspect.
- **Retry có an toàn không?** Chỉ khi thao tác idempotent hoặc chạy lại toàn bộ transaction.
- **Design pattern nào nằm bên dưới Spring?** Proxy, Template Method (`JdbcTemplate`), Factory (`BeanFactory`), Observer (event), Chain of Responsibility (filter chain).
- **Bẫy:** "`@Order(1)` chạy trước nên cũng xong trước." Nó vào trước nhưng ra sau cùng, như lớp vỏ ngoài.

::::deep[Retry có sẵn trong Spring Framework 7]
Spring Framework 7 (đi cùng Spring Boot 4) đưa retry vào lõi: `@Retryable` và `@ConcurrencyLimit` trong `org.springframework.resilience.annotation`, bật bằng `@EnableResilientMethods`, cùng `RetryTemplate` trong `org.springframework.core.retry`. Dự án Spring Retry cũ chuyển sang chế độ bảo trì. Dù dùng cái nào, nguyên tắc vẫn vậy: lớp retry phải bọc ngoài transaction.
::::
