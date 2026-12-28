---
title: "Xử lý InterruptedException thế nào cho đúng?"
level: mid
access: pro
order: 130
subtopic: thread-basics
tier: extended
tags: [interrupt, thread, cancellation]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics]
quiz:
  question: "Một task bắt `InterruptedException` quanh `Thread.sleep()`, nhưng method không được ném checked exception. Nên làm gì trong catch?"
  options:
    - "Gọi `Thread.currentThread().interrupt()` rồi thoát task"
    - "Để catch rỗng, vòng lặp sau sẽ tự thấy cờ interrupt"
    - "Log ở mức DEBUG rồi tiếp tục vòng lặp như cũ"
    - "Gọi `Thread.interrupted()` để chắc chắn cờ được đặt"
  answer: 0
  why: "Khi `InterruptedException` được ném thì cờ interrupt đã bị xoá, nên catch rỗng làm mất yêu cầu dừng. `Thread.interrupted()` còn xoá cờ, ngược với điều cần làm."
  wrong:
    - "Cờ đã bị xoá ngay khi exception được ném, nên vòng lặp sau kiểm cờ chỉ thấy `false`."
    - "Chạy tiếp là phớt lờ yêu cầu dừng: `shutdownNow()` hay `cancel(true)` sẽ không dừng được task này."
    - "`Thread.interrupted()` đọc rồi xoá cờ chứ không đặt cờ. Muốn đặt lại phải gọi `interrupt()`."
---

## Trả lời ngắn

Interrupt là yêu cầu dừng, thread nhận được tự quyết định dừng. Khi `InterruptedException` được ném thì cờ đã bị xoá, nên phải ném tiếp hoặc đặt lại cờ.

```mermaid
flowchart TD
  A["Thread khác gọi interrupt"] --> B["Cờ interrupt bật"]
  B --> C["Method chặn ném<br/>InterruptedException, xoá cờ"]
  C --> D{"Ném tiếp được?"}
  D -->|"được"| E["Khai báo throws"]
  D -->|"không"| F["interrupt lại<br/>rồi dừng việc"]
```

**3 ý phải nói:**

1. Interrupt không giết thread.
2. Không bao giờ để catch rỗng.
3. Vòng lặp tính toán tự kiểm tra cờ.

## 1. Đặt lại cờ interrupt trong catch

Ứng dụng đang tắt, pool gọi `shutdownNow()` đúng lúc worker nằm trong `Thread.sleep(1000)`. `sleep` dừng chờ ngay, xoá cờ interrupt rồi ném `InterruptedException`.

Method khai báo được `throws InterruptedException` thì cứ để exception đi tiếp lên trên. Không khai báo được, ví dụ trong `Runnable.run()`, thì làm thế này:

```java
try { Thread.sleep(1000); }
catch (InterruptedException e) {
    Thread.currentThread().interrupt();   // đặt lại cờ
    return;                               // rồi dừng
}
```

Nhờ cờ được đặt lại, code gọi bên ngoài vẫn biết có yêu cầu dừng.

## 2. Code nào phản hồi interrupt, code nào không

- `sleep`, `wait`, `join`, `BlockingQueue.take` ném `InterruptedException` ngay.
- Vòng lặp chỉ tính toán thì không tự dừng, phải kiểm tra `Thread.currentThread().isInterrupted()` ở mỗi vòng.
- Đọc `java.net.Socket` trên platform thread thì không phản hồi, phải đóng socket hoặc đặt read timeout.

## 3. Nuốt interrupt làm `shutdownNow()` mất tác dụng

`shutdownNow()` và `Future.cancel(true)` đều chỉ gửi interrupt, không có cách nào ép task dừng. Task bắt exception rồi chạy tiếp thì thread của pool còn sống và JVM không thoát. Trên Kubernetes, pod sẽ chờ hết 30 giây mặc định rồi bị kill, việc đang làm dở bị cắt ngang.

## Câu hỏi nối tiếp

- **`Thread.interrupted()` khác `isInterrupted()` gì?** `interrupted()` đọc rồi xoá cờ; `isInterrupted()` chỉ đọc.
- **Muốn báo lỗi lên trên mà không được ném checked exception?** Đặt lại cờ trước, rồi bọc trong một runtime exception.
- **Bẫy:** Để catch rỗng rồi trông vào điều kiện `while (!isInterrupted())` ở ngoài. Cờ đã bị xoá nên điều kiện đó luôn đúng và vòng lặp chạy tiếp.
