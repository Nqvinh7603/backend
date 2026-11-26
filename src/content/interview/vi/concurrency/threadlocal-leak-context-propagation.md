---
title: "ThreadLocal gây rò rỉ trong thread pool thế nào? Vì sao log async mất trace id?"
level: senior
access: pro
order: 160
tags: [threadlocal, mdc, thread-pool]
posts: [executorservice-va-virtual-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, java-virtual-threads, executorservice-thread-pool-basics]
---

## Trả lời ngắn

Thread trong pool sống rất lâu, nên giá trị `ThreadLocal` không được `remove()` sẽ ở lại: rò rỉ bộ nhớ và, tệ hơn, request sau thấy dữ liệu của request trước (user, tenant). Ngược lại, MDC và `SecurityContext` nằm trong ThreadLocal của thread request, nên khi việc chạy trên thread của executor thì không có chúng, log mất trace id. Sửa: luôn `remove()` trong `finally`, và chụp context lúc submit rồi đặt lại trên thread worker.

## Giải thích sâu

**Rò rỉ**: `ThreadLocalMap` của mỗi thread giữ key yếu (weak) nhưng value mạnh. Thread không chết thì value không được thu hồi. Trong app server, value tham chiếu tới class của ứng dụng còn giữ cả classloader khi redeploy.

```java
try {
  TenantContext.set(tenant);
  handle(request);
} finally {
  TenantContext.remove(); // bắt buộc trên thread pool
}
```

**Truyền context sang thread khác**:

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

- Spring: `ThreadPoolTaskExecutor.setTaskDecorator(...)`; `DelegatingSecurityContextExecutor` cho `SecurityContext`.
- Micrometer Tracing / Context Propagation (`ContextSnapshot`) tự xử lý cho executor được bọc và cho Reactor.
- `CompletableFuture` với executor tự tạo cũng cần bọc executor đó.

**Virtual thread**: mỗi task một thread mới nên không có rò rỉ giữa request, nhưng hàng triệu thread mỗi cái giữ ThreadLocal lớn sẽ tốn bộ nhớ. `ScopedValue` (preview ở Java 21, chính thức ở Java 25) là lựa chọn bất biến, gắn với một khối code và tự hết hiệu lực khi ra khỏi khối.

## Mẹo trả lời / Câu hỏi nối tiếp

- `InheritableThreadLocal` không giải quyết thread pool vì chỉ copy lúc tạo thread, không phải lúc submit task.
- Ý ghi điểm: kể sự cố thật kiểu "user A thấy dữ liệu của user B" do quên `remove()`.
- **Hiểu lầm thường gặp:** weak key nghĩa là ThreadLocal tự dọn. Chỉ key được dọn; value vẫn còn đến khi thread chết hoặc map tự dọn ngẫu nhiên.
