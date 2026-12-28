---
title: "AOP trong Spring là gì? Các loại advice chạy theo thứ tự nào và nhiều aspect thì cái nào chạy trước?"
level: mid
access: pro
order: 430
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

AOP gom việc lặp lại ở nhiều method (transaction, log, retry) vào aspect, chạy qua proxy. Nhiều aspect thì `@Order` nhỏ bọc ngoài: vào trước, ra sau.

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

## 1. Aspect, pointcut và advice của một lần retry

Method nào ghi DB cũng có thể gặp deadlock và cần chạy lại. Thay vì chép vòng lặp retry vào từng method, ta viết nó một lần trong một class gọi là aspect. Pointcut chọn method được áp dụng, ví dụ `@annotation(RetryOnDeadlock)`. Đoạn code chạy tại đó là advice.

## 2. Thứ tự advice trong cùng một aspect

```text
@Around (trước) → @Before → method
→ @AfterReturning hoặc @AfterThrowing → @After (như finally)
→ @Around (sau)
```

`@Around` nằm ngoài cùng, nên nửa đầu chạy trước tất cả và nửa sau chạy cuối.

## 3. Retry có `@Order` nhỏ hơn transaction

Khi có deadlock, DB huỷ transaction. Retry nằm bên trong thì lần thử sau vẫn dùng transaction hỏng đó và lại thất bại. Retry nằm ngoài thì Spring rollback xong, lần thử sau mở **transaction mới**.

Aspect transaction mặc định có độ ưu tiên thấp nhất, nên chỉ cần đặt `@Order(1)` cho retry. Hai aspect trùng `@Order` thì thứ tự lồng không xác định.

## Câu hỏi nối tiếp

- **Spring AOP khác AspectJ?** Spring AOP chỉ chặn lời gọi đi qua proxy; AspectJ sửa bytecode nên chặn được cả self-invocation.
- **Retry có an toàn không?** Chỉ khi thao tác idempotent hoặc cả transaction được chạy lại từ đầu.
- **Bẫy:** Nghĩ `@Order(1)` vào trước thì cũng xong trước. Nó ra sau cùng, nên đo thời gian ở đây là tính luôn các aspect bên trong.
