---
title: "Virtual thread ở Java 21 giúp gì, không giúp gì, và có còn cần CompletableFuture không?"
level: senior
access: pro
order: 440
subtopic: async-virtual-threads
tags: [virtual-thread, java-21, loom]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [thread-pool-sizing, completablefuture-vs-future, threadlocal-leak-context-propagation, process-vs-thread-java]
quiz:
  question: "Chuyển service sang virtual thread. Request chủ yếu chờ DB, pool Hikari có 10 connection. Điều gì đúng?"
  options:
    - "Mỗi request có latency thấp hơn vì virtual thread chạy code nhanh hơn"
    - "Nhiều request chờ được cùng lúc hơn, nhưng DB vẫn chỉ chạy 10 query song song"
    - "Nên gom virtual thread vào một pool cố định để tái sử dụng chúng"
    - "Hikari tự nới số connection theo số virtual thread đang chạy"
  answer: 1
  why: "Virtual thread tăng số việc chờ I/O chạy cùng lúc chứ không làm từng request nhanh hơn, và không đổi kích thước pool DB. Virtual thread rẻ nên tạo mới cho mỗi task, không pool."
---

## Trả lời ngắn

Virtual thread là **thread rẻ do JVM quản lý**, chạy **M:N** trên vài carrier thread: gặp I/O blocking thì **tự gỡ khỏi carrier** để carrier chạy việc khác. Nó tăng **số request chờ I/O phục vụ cùng lúc**; **không** giảm latency, không làm việc CPU nhanh hơn, không nới connection pool DB.

```mermaid
flowchart TD
  V["Hàng nghìn virtual thread"] -->|"mount"| C["Vài carrier thread<br/>cỡ số core"]
  C -->|"gặp I/O blocking"| U["Unmount, nhả carrier"]
  U -->|"I/O xong"| C
  C --> D["Vẫn tranh DB pool<br/>giới hạn bằng Semaphore"]
```

**3 ý phải nói:**

1. Tăng **throughput cho việc chờ I/O** mà vẫn viết code blocking dễ đọc; **không** giúp việc nặng CPU hay latency của một request.
2. **Không pool virtual thread**: tạo mới mỗi task, giới hạn tầng dưới bằng **`Semaphore`**; pinning do `synchronized` đã sửa từ **JDK 24 (JEP 491)**, nên dùng Java 25 LTS.
3. **CompletableFuture** chỉ còn cần cho pipeline không chặn, API sẵn trả CF, hoặc khi còn chạy Java cũ.

## 1. Virtual thread là gì?

- **Rẻ**: vài trăm byte đến vài KB mỗi thread, tạo hàng trăm nghìn cái được.
- **M:N**: nhiều virtual thread chạy trên vài **carrier thread** (một `ForkJoinPool` cỡ số core).
- **Unmount** (gỡ ra): khi chờ I/O, virtual thread rời carrier; carrier chạy virtual thread khác.

```java
try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
    var user   = exec.submit(() -> userClient.get(id));
    var orders = exec.submit(() -> orderClient.list(id));
    return new View(user.get(), orders.get());   // code blocking, vẫn scale
}
```

Spring Boot 3.2+ (cả Boot 4): `spring.threads.virtual.enabled=true`.

## 2. Giúp gì, không giúp gì?

| Tình huống | Có giúp? | Vì sao |
|---|---|---|
| Hàng chục nghìn request chờ HTTP/DB | Có | Thread chờ không giữ carrier |
| Latency của một request | Không | Request vẫn chờ I/O y như cũ |
| Việc nặng CPU (nén, mã hoá, tính toán) | Không | Vẫn chỉ có số core để chạy |
| Gọi DB với pool 20 connection | Không | 10.000 thread vẫn tranh 20 connection |

## 3. Bẫy khi chuyển sang virtual thread?

- **Pinning** (ghim carrier): trên Java 21–23, block trong `synchronized` giữ chặt carrier. **JDK 24 (JEP 491)** đã sửa phần này, nên Java 25 LTS là bản nên dùng.
- **Đừng pool virtual thread**: tạo mới cho mỗi task. Giới hạn đồng thời bằng `Semaphore`, không bằng pool size.
- **Dồn tải xuống dependency**: thread rẻ nhưng DB thì không; vẫn cần giới hạn tầng dưới.
- **ThreadLocal lớn** nhân với số thread rất lớn sẽ tốn bộ nhớ.

```java
Semaphore db = new Semaphore(20);       // khớp kích thước Hikari pool
db.acquire();
try { repo.save(order); } finally { db.release(); }
```

## 4. Còn cần CompletableFuture không?

Với code nghiệp vụ gọi I/O thì **thường không**: virtual thread + code blocking cho hiệu năng tương đương, mà stack trace và debug rõ hơn. CompletableFuture vẫn hợp khi cần pipeline không chặn, khi API sẵn có trả về `CompletableFuture`, hoặc khi còn chạy Java cũ.

## Câu hỏi nối tiếp

- **So với WebFlux?** Cả hai giải quyết I/O concurrency; virtual thread giữ code mệnh lệnh, reactive vẫn mạnh ở backpressure và streaming.
- **Chuyển đổi thế nào cho an toàn?** Đo trước và sau, bật JFR để bắt pinning, kiểm giới hạn của pool DB và client HTTP.
- **Việc nặng CPU đặt ở đâu?** Pool platform thread cỡ số core.
- **Bẫy:** "Virtual thread làm mỗi request nhanh hơn." Latency từng request không đổi; cái tăng là số request đồng thời.

::::deep[Pinning còn sót, công cụ phát hiện và structured concurrency]
- **Sau JEP 491 vẫn còn ghim** khi native code gọi ngược vào Java rồi chặn, hoặc khi chặn trong class initializer.
- **Phát hiện**: JFR event `jdk.VirtualThreadPinned`. Cờ `jdk.tracePinnedThreads` đã bị bỏ ở JDK 24.
- **Structured concurrency** (`StructuredTaskScope`): vẫn là preview tới JDK 27, chính thức ở JDK 28. Nó gắn vòng đời task con với khối code tạo ra chúng: một nhánh lỗi thì huỷ nhánh còn lại, không rò task chạy ngầm như CompletableFuture.
::::
