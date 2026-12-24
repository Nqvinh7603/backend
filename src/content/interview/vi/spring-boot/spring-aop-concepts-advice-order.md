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
  wrong:
    - "Transaction bọc ngoài thì mọi lần retry chạy lại trong cùng một transaction, thường đã hỏng sau lỗi đầu."
    - "Aspect không chạy song song mà lồng vào nhau. Cùng `@Order` thì thứ tự lồng không xác định."
    - "`@Order` cũng quyết định thứ tự các aspect: số nhỏ hơn bọc bên ngoài."
---

## Trả lời ngắn

**AOP** tách việc **cắt ngang** (transaction, log, retry) ra khỏi nghiệp vụ, chạy qua **proxy**. Nhiều aspect cùng khớp thì xếp theo **`@Order`**: số nhỏ là **vỏ ngoài**, vào trước và ra sau cùng.

```mermaid
flowchart TD
  C["Caller"] --> R["Retry: @Order nhỏ<br/>vỏ ngoài"]
  R --> T["Transaction: @Order lớn"]
  T --> M["Method nghiệp vụ"]
  M -->|"ra theo chiều ngược"| R
```




**3 ý phải nói:**

1. AOP tách việc cắt ngang khỏi nghiệp vụ.
2. `@Order` nhỏ là vỏ ngoài.
3. Retry phải bọc ngoài transaction.

## 1. Các khái niệm chính là gì?

Giống búp bê Nga lồng nhau: mỗi aspect là một lớp vỏ quanh method, lớp ngoài mở ra trước và đóng lại sau cùng.

- **Aspect**: module chứa logic cắt ngang.
- **Pointcut**: chọn method nào, ví dụ `@annotation(RetryOnDeadlock)`.
- **Advice**: code chạy ở đó: `@Before`, `@AfterReturning`, `@AfterThrowing`, `@After`, `@Around`.

## 2. Advice trong một aspect chạy theo thứ tự nào?

```text
@Around (trước) → @Before → method
→ @AfterReturning hoặc @AfterThrowing → @After (như finally)
→ @Around (sau)
```

## 3. Vì sao retry phải nằm ngoài transaction?

Retry nằm trong thì lần thử lại vẫn dùng **transaction đã bị rollback** và thất bại. Transaction mặc định có order thấp nhất, nên retry đặt `@Order(1)` để bọc ngoài: **mỗi lần thử mở transaction mới**.

## Câu hỏi nối tiếp

- **Spring AOP khác AspectJ?** Spring AOP dùng proxy, chỉ chặn lời gọi method đi qua proxy; AspectJ sửa bytecode, chặn được cả self-invocation.
- **Retry có an toàn không?** Chỉ khi thao tác idempotent hoặc chạy lại cả transaction.
- **Bẫy:** "`@Order(1)` chạy trước nên xong trước." Nó vào trước nhưng ra sau cùng.
