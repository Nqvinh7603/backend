---
title: "ThreadLocal gây rò rỉ trong thread pool thế nào? Vì sao log async mất trace id?"
level: senior
access: pro
order: 340
subtopic: thread-pools
tags: [threadlocal, mdc, thread-pool]
posts: [executorservice-va-virtual-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, java-virtual-threads, executorservice-thread-pool-basics]
---

## Trả lời ngắn

Thread trong pool **sống rất lâu**, nên giá trị `ThreadLocal` không được `remove()` sẽ **ở lại**: rò rỉ bộ nhớ, và tệ hơn, **request sau thấy dữ liệu của request trước** (user, tenant). Ngược lại, MDC và `SecurityContext` nằm trong ThreadLocal của thread request, nên **việc chạy trên thread của executor thì không có chúng**: log mất trace id. Sửa: **luôn `remove()` trong `finally`**, và **chụp context lúc submit rồi đặt lại trên thread worker**.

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

## Tóm tắt

- Thread pool sống lâu: ThreadLocal phải `remove()` trong `finally`.
- Quên `remove()`: rò bộ nhớ và lộ dữ liệu giữa request.
- Context (MDC, security) không tự sang thread khác: chụp lúc submit.
- Java 25: `ScopedValue` thay ThreadLocal cho context bất biến.

## Câu hỏi nối tiếp

- **`InheritableThreadLocal` có giải quyết được không?** Không với thread pool: nó chỉ copy lúc tạo thread, không phải lúc submit task.
- **Kể sự cố thế nào cho ghi điểm?** "User A thấy dữ liệu của user B" do quên `remove()`.
- **Bẫy:** "Key weak nghĩa là ThreadLocal tự dọn." Chỉ key được dọn; value còn đến khi thread chết hoặc map tự dọn ngẫu nhiên.
