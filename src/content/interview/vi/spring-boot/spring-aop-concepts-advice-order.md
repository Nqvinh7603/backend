---
title: "AOP trong Spring là gì? Các loại advice chạy theo thứ tự nào và nhiều aspect thì cái nào chạy trước?"
level: mid
access: pro
order: 110
tags: [aop, aspect, advice]
posts: [spring-aop-proxy-advice-va-bean-post-processor]
related: [spring-jdk-dynamic-proxy-vs-cglib, transactional-self-invocation-rollback-rules]
---

## Trả lời ngắn

AOP tách các mối quan tâm cắt ngang (transaction, log, metric, security, retry) ra khỏi nghiệp vụ. Aspect là module chứa logic đó; join point là điểm có thể chen vào (trong Spring AOP chỉ là lời gọi method); pointcut là biểu thức chọn join point; advice là đoạn code chạy tại đó (`@Before`, `@AfterReturning`, `@AfterThrowing`, `@After`, `@Around`). Nhiều aspect cùng khớp thì sắp theo `@Order`: số nhỏ hơn ưu tiên cao hơn, tức là nằm ngoài cùng, chạy trước khi vào và chạy sau cùng khi ra.

## Giải thích sâu

Trong một aspect, thứ tự là: `@Around` (phần trước `proceed`) → `@Before` → method → `@AfterReturning` hoặc `@AfterThrowing` → `@After` (như finally) → `@Around` (phần sau). Dùng `@Around` khi cần điều khiển việc gọi: đo thời gian, retry, cache, đổi tham số hoặc kết quả; còn lại ưu tiên advice hẹp hơn cho dễ đọc.

```java
@Aspect @Component @Order(1)        // ngoài cùng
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

Ví dụ thực tế về thứ tự: retry khi deadlock phải bọc **ngoài** transaction. Nếu retry nằm trong, lần thử lại vẫn dùng transaction đã bị DB rollback và sẽ thất bại. `@EnableTransactionManagement` mặc định có order thấp nhất (`LOWEST_PRECEDENCE`), nên aspect `@Order(1)` sẽ nằm ngoài nó. Với Spring Retry, `@Retryable` cũng nên ở service ngoài hoặc có order cao hơn.

Spring AOP và AspectJ:

| | Spring AOP | AspectJ |
|---|---|---|
| Cơ chế | Proxy lúc runtime | Weaving bytecode (compile/load time) |
| Join point | Chỉ method public của bean | Method, constructor, field, cả self-invocation |
| Phạm vi | Chỉ bean Spring | Mọi object |

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: hai advice trong cùng một aspect không có thứ tự được đảm bảo; muốn chắc thì tách aspect.
- Ý ghi điểm: kể được design pattern bên dưới: Proxy, Template Method (`JdbcTemplate`), Factory (`BeanFactory`), Observer (event), Chain of Responsibility (filter chain).
- Retry chỉ an toàn khi thao tác idempotent hoặc chạy lại toàn bộ transaction.
- **Hiểu lầm thường gặp:** "`@Order(1)` chạy trước nên cũng xong trước". Nó vào trước nhưng ra sau cùng, giống lớp vỏ ngoài.
