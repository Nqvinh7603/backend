---
title: "ThreadLocal gây rò rỉ trong thread pool thế nào? Vì sao log async mất trace id?"
level: senior
access: max
order: 360
subtopic: thread-pools
tier: extended
tags: [threadlocal, mdc, thread-pool]
posts: [executorservice-va-virtual-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, java-virtual-threads, executorservice-thread-pool-basics]
quiz:
  question: "Filter đặt user vào `ThreadLocal` ở đầu request nhưng không `remove()`. Server dùng thread pool. Rủi ro lớn nhất là gì?"
  options:
    - "Không sao: `ThreadLocal` tự xoá khi request kết thúc"
    - "Chỉ rò một ít bộ nhớ, dữ liệu không lộ sang request khác"
    - "Request chậm hơn vì `ThreadLocal` khoá thread đang dùng"
    - "Request sau trên cùng thread có thể thấy user của request trước"
  answer: 3
  why: "Thread trong pool sống lâu và được dùng lại, nên giá trị `ThreadLocal` còn đó cho request kế tiếp: lộ dữ liệu và rò bộ nhớ. Luôn `remove()` trong `finally`."
  wrong:
    - "`ThreadLocal` không biết request là gì. Giá trị sống theo thread, mà thread trong pool thì không kết thúc."
    - "Rò bộ nhớ là phần nhẹ. Giá trị cũ còn trên thread nên `get()` ở request sau trả về user của request trước."
    - "`ThreadLocal` chỉ là một ô dữ liệu riêng của mỗi thread, không có lock nào nên không làm chậm request."
---

## Trả lời ngắn

Thread trong pool được dùng lại, nên `ThreadLocal` quên `remove()` sẽ lộ sang request sau và giữ bộ nhớ. Ngược lại, trace id không tự sang thread khác.

```mermaid
flowchart TD
  R1["Request A đặt user"] --> T["Thread pool sống lâu"]
  T -->|"quên remove"| R2["Request B thấy user A"]
  M["MDC trên thread request"] -->|"submit sang executor"| E["Thread worker: MDC trống"]
  E -->|"TaskDecorator chụp, đặt lại"| OK["Log có trace id"]
```

**3 ý phải nói:**

1. `remove()` trong `finally`.
2. Chụp context lúc submit, đặt lại trên worker.
3. Java 25: `ScopedValue` cho context bất biến.

## 1. Quên `remove()`, request B đọc được user của request A

Filter đặt user A vào `CURRENT_USER` trên thread `http-nio-8080-exec-3`, trả response xong mà không xoá. Sau đó Tomcat giao đúng thread này cho request B. Nếu B vào một endpoint công khai, không có bước đặt user, thì `CURRENT_USER.get()` trả về user A.

```java
try {
    CURRENT_USER.set(user);
    chain.doFilter(req, res);
} finally {
    CURRENT_USER.remove();   // không có dòng này: request sau thấy user cũ
}
```

GC cũng không dọn được giá trị cũ, vì thread còn sống và còn giữ nó.

## 2. MDC trống khi task chạy trên executor

Log ở controller có trace id, tới dòng log trong method `@Async` thì trống. MDC và `SecurityContext` nằm trong `ThreadLocal` của thread request, còn task chạy trên thread khác.

Trong Spring, viết một `TaskDecorator`: chụp MDC lúc submit, đặt lại trên worker, chạy xong thì xoá. Spring có sẵn `ContextPropagatingTaskDecorator`, dựa trên Micrometer Context Propagation, để mang theo các context đã đăng ký.

## 3. Virtual thread và `ScopedValue` trong Java 25

Mỗi task có một virtual thread mới nên không còn giá trị sót lại từ task trước. Đổi lại, 10.000 thread mà mỗi thread giữ một buffer 100 KB trong `ThreadLocal` là tốn khoảng 1 GB. `ScopedValue` gắn giá trị vào một đoạn code, chạy hết đoạn đó thì giá trị tự mất, không cần `remove()`.

## Câu hỏi nối tiếp

- **`InheritableThreadLocal` có giải quyết được không?** Không, nó chỉ copy lúc tạo thread, mà pool thì dùng lại thread cũ.
- **Vì sao redeploy gây rò bộ nhớ?** Giá trị còn trên thread giữ class của ứng dụng cũ, nên classloader không được dọn.
- **Bẫy:** Đặt `remove()` ở cuối method mà không có `finally`. Request nào ném exception sẽ bỏ qua dòng đó, và user cũ ở lại trên thread.
