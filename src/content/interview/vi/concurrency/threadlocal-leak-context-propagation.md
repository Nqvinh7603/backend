---
title: "ThreadLocal gây rò rỉ trong thread pool thế nào? Vì sao log async mất trace id?"
level: senior
access: pro
order: 350
subtopic: thread-pools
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
---

## Trả lời ngắn

Thread trong pool **sống rất lâu**, nên `ThreadLocal` không `remove()` sẽ **ở lại**: rò bộ nhớ và **request sau thấy dữ liệu của request trước**. Ngược lại, MDC và `SecurityContext` nằm trong ThreadLocal của thread request, nên **việc chạy trên executor không có chúng**: log mất trace id.

```mermaid
flowchart TD
  R1["Request A đặt user"] --> T["Thread pool sống lâu"]
  T -->|"quên remove"| R2["Request B thấy user A"]
  M["MDC trên thread request"] -->|"submit sang executor"| E["Thread worker: MDC trống"]
  E -->|"TaskDecorator chụp, đặt lại"| OK["Log có trace id"]
```

**3 ý phải nói:**

1. ThreadLocal trong pool phải **`remove()` trong `finally`**: quên là **rò bộ nhớ** và **lộ dữ liệu giữa request** (user, tenant).
2. Context (MDC, `SecurityContext`) **không tự sang thread khác**: **chụp lúc submit, đặt lại trên worker**, ví dụ bằng `TaskDecorator`.
3. Java 25: **`ScopedValue`** thay ThreadLocal cho context bất biến.

## 1. Vì sao `ThreadLocal` rò trong thread pool?

- `ThreadLocalMap` của mỗi thread giữ **key yếu (weak) nhưng value mạnh**.
- Thread không chết thì value không được thu hồi.
- Trong app server, value tham chiếu class của ứng dụng còn **giữ cả classloader** khi redeploy.

```java
try {
    TenantContext.set(tenant);
    handle(request);
} finally {
    TenantContext.remove();   // bắt buộc trên thread pool
}
```

## 2. Vì sao log async mất trace id?

MDC là một ThreadLocal. Task chạy trên thread khác thì **MDC của thread đó trống**. Phải chụp lại lúc submit:

```java
class MdcTaskDecorator implements TaskDecorator {
    public Runnable decorate(Runnable r) {
        Map<String, String> ctx = MDC.getCopyOfContextMap();   // chụp trên thread gọi
        return () -> {
            if (ctx != null) MDC.setContextMap(ctx);
            try { r.run(); } finally { MDC.clear(); }
        };
    }
}
```

## 3. Spring và thư viện hỗ trợ gì?

- **`ThreadPoolTaskExecutor.setTaskDecorator(...)`** cho MDC.
- **`DelegatingSecurityContextExecutor`** cho `SecurityContext`.
- **Micrometer Tracing / Context Propagation** (`ContextSnapshot`): tự xử lý cho executor được bọc và cho Reactor.
- **`CompletableFuture`** với executor tự tạo: cũng phải bọc executor đó.

## 4. Virtual thread thay đổi gì?

- **Mỗi task một thread mới**: không rò dữ liệu giữa request.
- Nhưng **hàng triệu thread**, mỗi cái giữ ThreadLocal lớn, sẽ tốn bộ nhớ.
- **`ScopedValue`** (preview ở Java 21, chính thức ở Java 25): bất biến, gắn với một khối code, tự hết hiệu lực khi ra khỏi khối.

## Câu hỏi nối tiếp

- **`InheritableThreadLocal` có giải quyết được không?** Không với thread pool: nó chỉ copy lúc tạo thread, không phải lúc submit task.
- **Kể sự cố thế nào cho ghi điểm?** "User A thấy dữ liệu của user B" do quên `remove()`.
- **Bẫy:** "Key weak nghĩa là ThreadLocal tự dọn." Chỉ key được dọn; value còn đến khi thread chết hoặc map tự dọn ngẫu nhiên.
