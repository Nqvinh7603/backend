---
title: "Spring AOP có những loại advice nào? @Around khác @Before và @After ra sao?"
level: junior
access: pro
order: 410
subtopic: aop-proxy
tags: [aop, advice, around]
posts: [spring-aop-proxy-advice-va-bean-post-processor]
related: [spring-aop-concepts-advice-order, spring-aop-custom-annotation-logging-aspect]
quiz:
  question: "Một advice `@Around` quên gọi `pjp.proceed()`. Chuyện gì xảy ra khi có người gọi method được bọc?"
  options:
    - "Spring tự gọi method thật sau khi advice chạy xong"
    - "App lỗi lúc khởi động vì thiếu `proceed()`"
    - "Method thật không chạy, caller nhận giá trị advice trả về"
    - "Method thật chạy hai lần"
  answer: 2
  why: "`@Around` bọc cả lời gọi và tự quyết có chạy method thật hay không. Method thật chỉ chạy khi advice gọi `proceed()`. Quên gọi thì caller chỉ nhận thứ advice trả về."
  wrong:
    - "Spring không gọi thay. Với `@Around`, chỉ `proceed()` mới chạy method thật."
    - "Spring không kiểm việc này lúc khởi động. Code vẫn chạy, chỉ là method thật bị bỏ qua."
    - "Method chạy hai lần khi gọi `proceed()` hai lần, không phải khi quên gọi."
---

## Trả lời ngắn

Có 5 loại advice. `@Before` chạy trước method. `@AfterReturning`, `@AfterThrowing` và `@After` chạy sau. `@Around` bọc cả method và tự quyết có gọi method thật hay không.

| Advice | Chạy khi nào |
|---|---|
| `@Before` | Trước method |
| `@AfterReturning` | Method trả về bình thường |
| `@AfterThrowing` | Method ném exception |
| `@After` | Luôn chạy, như `finally` |
| `@Around` | Bọc cả trước và sau |

**3 ý phải nói:**

1. `@Around` phải tự gọi `proceed()`.
2. `@After` chạy cả khi có exception.
3. Chọn loại yếu nhất đủ dùng.

## 1. `@Around` viết thế nào?

```java
@Around("execution(* com.shop.service.*.*(..))")
public Object time(ProceedingJoinPoint pjp) throws Throwable {
    long start = System.nanoTime();
    Object result = pjp.proceed();   // chạy method thật
    log.info("{} ms", (System.nanoTime() - start) / 1_000_000);
    return result;
}
```

Kiểu trả về nên là `Object`. Khai báo `void` thì caller luôn nhận `null`.

## 2. Khi nào dùng loại nào?

- `@Before`: log đầu vào, kiểm điều kiện.
- `@AfterReturning`: log kết quả.
- `@AfterThrowing`: đếm lỗi, gửi cảnh báo.
- `@Around`: đo thời gian, retry, cache.

## Câu hỏi nối tiếp

- **Sao không dùng `@Around` cho mọi việc?** Loại yếu hơn ít chỗ sai hơn: không thể quên `proceed()` hay quên trả kết quả.
- **`@Before` chặn method được không?** Được, bằng cách ném exception.
- **Bẫy:** "`@After` chỉ chạy khi method thành công." Nó chạy cả khi method ném exception, giống `finally`.
