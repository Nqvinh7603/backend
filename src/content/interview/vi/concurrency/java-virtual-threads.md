---
title: "Virtual thread ở Java 21 giúp gì, không giúp gì, và có còn cần CompletableFuture không?"
level: senior
access: pro
order: 170
tags: [virtual-thread, java-21, loom]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [thread-pool-sizing, completablefuture-vs-future, threadlocal-leak-context-propagation, process-vs-thread-java]
---

## Trả lời ngắn

Virtual thread là thread do JVM quản lý, rất rẻ (vài trăm byte đến vài KB), chạy M:N trên một ít carrier thread (một ForkJoinPool cỡ số core). Khi gặp I/O blocking, JVM gỡ nó khỏi carrier để carrier chạy việc khác. Nó tăng throughput cho việc chờ I/O mà vẫn viết code blocking dễ đọc; nó không làm việc nặng CPU nhanh hơn và không bỏ được giới hạn của tài nguyên phía sau như connection pool DB.

## Giải thích sâu

```java
try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
  var a = exec.submit(() -> userClient.get(id));
  var b = exec.submit(() -> orderClient.list(id));
  return new View(a.get(), b.get());
}
```

**Giúp gì**: mô hình thread-per-request scale lên hàng chục nghìn request đồng thời mà không cần reactive. Spring Boot 3.2+ (cả Boot 4): `spring.threads.virtual.enabled=true`.

**Bẫy**:
- **Pinning**: trên Java 21–23, block trong `synchronized` hoặc native call giữ chặt carrier; JDK 24 (JEP 491) đã sửa phần `synchronized`; vẫn còn ghim khi native code gọi ngược Java rồi chặn, hoặc chặn trong class initializer. Phát hiện bằng JFR event `jdk.VirtualThreadPinned` (cờ `jdk.tracePinnedThreads` đã bị bỏ ở 24).
- **Đừng pool virtual thread**: tạo mới cho mỗi task. Giới hạn đồng thời bằng `Semaphore`, không bằng pool size.
- **Dồn tải xuống dependency**: 10.000 virtual thread cùng gọi DB với Hikari 20 connection thì 9.980 thread chờ connection rồi timeout.
- ThreadLocal lớn nhân với số thread rất lớn tốn bộ nhớ.
- Việc nặng CPU vẫn dùng pool platform thread cỡ số core.

**Còn cần CompletableFuture?** Cho code nghiệp vụ gọi I/O thì thường không: virtual thread với code blocking cho hiệu năng tương đương mà dễ đọc, stack trace và debug rõ hơn. CF vẫn hữu ích khi cần pipeline không chặn, kết hợp API đã trả CF, hoặc trên Java cũ. Structured concurrency (`StructuredTaskScope`, vẫn là preview tới JDK 27, chính thức ở JDK 28) gắn vòng đời task con với khối code tạo ra nó: một nhánh lỗi thì huỷ nhánh còn lại, không rò task chạy ngầm như CF.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "So với WebFlux?" → cả hai giải quyết I/O concurrency; virtual thread giữ code mệnh lệnh, reactive còn mạnh ở backpressure và streaming.
- Ý ghi điểm: nói rõ phải đo trước và sau, và kiểm tra pinning bằng JFR khi chuyển đổi.
- **Hiểu lầm thường gặp:** virtual thread làm mỗi request nhanh hơn. Latency từng request không đổi; cái tăng là số request đồng thời phục vụ được.
