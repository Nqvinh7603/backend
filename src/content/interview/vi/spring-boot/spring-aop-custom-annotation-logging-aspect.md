---
title: "Làm sao viết annotation riêng và dùng Spring AOP để log thời gian chạy của method?"
level: junior
access: pro
order: 420
subtopic: aop-proxy
tags: [aop, custom-annotation, logging]
posts: [spring-aop-proxy-advice-va-bean-post-processor]
related: [spring-aop-advice-types-around-vs-before-after, spring-aop-aspect-not-triggered-self-invocation-private]
quiz:
  question: "Đã có annotation `@LogTime` và một class chỉ gắn `@Aspect`, nhưng advice không bao giờ chạy. Thiếu gì?"
  options:
    - "`@Transactional` trên class aspect"
    - "`@Component`: aspect phải là một Spring bean"
    - "`@Autowired` trên method advice"
    - "Từ khoá `final` trên class aspect"
  answer: 1
  why: "`@Aspect` chỉ đánh dấu class là aspect, component scan không tự nhặt nó. Phải thêm `@Component` (hoặc khai báo `@Bean`) thì Spring mới tạo bean và áp advice."
  wrong:
    - "`@Transactional` mở transaction, không liên quan đến việc Spring có thấy aspect hay không."
    - "Method advice được Spring gọi qua pointcut, không cần `@Autowired`."
    - "`final` không giúp Spring tìm thấy aspect."
---

## Trả lời ngắn

Tạo annotation `@LogTime`, rồi viết aspect có advice `@Around` với pointcut `@annotation(...)`. Method nào gắn `@LogTime` sẽ được đo.

| Bước | Việc làm |
|---|---|
| 1 | Tạo annotation, `@Retention(RUNTIME)` |
| 2 | Viết class `@Aspect` + `@Component` |
| 3 | Gắn annotation lên method của bean |

**3 ý phải nói:**

1. Annotation cần `@Retention(RUNTIME)`.
2. Aspect phải là bean: thêm `@Component`.
3. Chỉ method của Spring bean mới được bọc.

## 1. Khai báo `@LogTime` với `RUNTIME`

Hai dòng `System.nanoTime()` và một dòng log, chép vào hai mươi method, là sáu mươi dòng không liên quan tới nghiệp vụ. Thay chúng bằng một annotation:

```java
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface LogTime { }
```

Thiếu `RUNTIME`, Java dùng mức mặc định `CLASS` và Spring không đọc được annotation lúc app chạy.

## 2. Aspect đo method gắn `@LogTime`

```java
@Aspect
@Component
class LogTimeAspect {
    @Around("@annotation(com.shop.LogTime)")
    Object log(ProceedingJoinPoint pjp) throws Throwable {
        long start = System.nanoTime();
        try {
            return pjp.proceed();
        } finally {
            log.info("{} took {} ms", pjp.getSignature().getName(),
                (System.nanoTime() - start) / 1_000_000);
        }
    }
}
```

`proceed()` chạy method thật. Dòng log nằm trong `finally` nên method ném exception vẫn được ghi. Muốn đổi định dạng log thì chỉ sửa aspect này.

## 3. Thiếu `@Component` thì advice không chạy

`@Aspect` chỉ đánh dấu class, component scan không nhặt class đó thành bean. App vẫn khởi động bình thường mà không có dòng log nào. Thêm `@Component` hoặc khai báo aspect bằng `@Bean`.

## Câu hỏi nối tiếp

- **Đọc tham số của annotation thế nào?** Viết `@annotation(logTime)` và thêm tham số `LogTime logTime` vào method advice.
- **Còn dùng cho việc gì?** Audit, kiểm quyền, retry, rate limit.
- **Bẫy:** Gắn `@LogTime` lên method `private`, hoặc gọi method bằng `this.` trong cùng class. Lời gọi không qua proxy nên không có log.
