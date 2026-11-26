---
title: "Xử lý InterruptedException thế nào cho đúng?"
level: mid
access: free
order: 100
tags: [interrupt, thread, cancellation]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics]
---

## Trả lời ngắn

Interrupt là cơ chế huỷ hợp tác: một thread đặt cờ, thread kia tự quyết định dừng. Khi bắt `InterruptedException`, cờ interrupt đã bị xoá, nên phải hoặc ném tiếp lên, hoặc khôi phục cờ bằng `Thread.currentThread().interrupt()` rồi dừng việc đang làm. Tuyệt đối không nuốt exception trong catch rỗng.

## Giải thích sâu

```java
public void run() {
  while (!Thread.currentThread().isInterrupted()) {
    try {
      Job job = queue.take();         // chặn, phản hồi interrupt
      process(job);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt(); // khôi phục cờ
      return;                             // dừng gọn
    }
  }
}
```

- Method chặn như `sleep`, `wait`, `join`, `BlockingQueue.take`, `Future.get` ném `InterruptedException` và xoá cờ.
- Code chạy vòng lặp tính toán không gọi method chặn phải tự kiểm tra `isInterrupted()`.
- I/O socket cổ điển không phản hồi interrupt; dùng timeout của client hoặc đóng socket. Với virtual thread, nhiều thao tác I/O đã phản hồi interrupt.
- Nếu method không được phép ném checked exception (ví dụ `Runnable.run`), khôi phục cờ để code tầng trên (executor, framework) biết thread đã bị yêu cầu dừng.

Vì sao quan trọng: `shutdownNow()`, `Future.cancel(true)` và graceful shutdown của Spring đều dựa vào interrupt. Task nuốt interrupt làm ứng dụng không tắt được, phải chờ timeout rồi bị kill.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Có nên dùng `Thread.stop()`?" → không; nó đã bị bỏ, dừng thread ở giữa chừng làm hỏng trạng thái.
- Bọc thành `RuntimeException` được, nhưng vẫn phải gọi `interrupt()` trước khi ném.
- **Hiểu lầm thường gặp:** `catch (InterruptedException e) { log.warn(...) }` là đủ. Log xong mà tiếp tục chạy là làm mất yêu cầu huỷ.
