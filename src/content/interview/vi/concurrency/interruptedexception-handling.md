---
title: "Xử lý InterruptedException thế nào cho đúng?"
level: mid
access: free
order: 130
subtopic: thread-basics
tags: [interrupt, thread, cancellation]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics]
---

## Trả lời ngắn

Interrupt là cơ chế **huỷ hợp tác** (cooperative cancellation): một thread đặt cờ, thread kia **tự quyết định dừng**. Khi bắt `InterruptedException`, **cờ interrupt đã bị xoá**, nên phải **ném tiếp lên**, hoặc **khôi phục cờ bằng `Thread.currentThread().interrupt()`** rồi dừng việc đang làm. **Không bao giờ nuốt** exception trong catch rỗng.

## 1. Xử lý đúng trông thế nào?

```java
public void run() {
    while (!Thread.currentThread().isInterrupted()) {
        try {
            Job job = queue.take();              // chặn, phản hồi interrupt
            process(job);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();  // khôi phục cờ
            return;                              // dừng gọn
        }
    }
}
```

## 2. Ai phản hồi interrupt, ai không?

- **Method chặn** (`sleep`, `wait`, `join`, `BlockingQueue.take`, `Future.get`): ném `InterruptedException` và **xoá cờ**.
- **Vòng lặp tính toán** không gọi method chặn: phải **tự kiểm tra** `isInterrupted()`.
- **I/O socket cổ điển**: không phản hồi interrupt; dùng timeout của client hoặc đóng socket. Với virtual thread, nhiều thao tác I/O đã phản hồi interrupt.

## 3. Method không được ném checked exception thì sao?

Ví dụ `Runnable.run`: **khôi phục cờ** để tầng trên (executor, framework) biết thread đã bị yêu cầu dừng. Bọc thành `RuntimeException` cũng được, nhưng **vẫn gọi `interrupt()` trước khi ném**.

## 4. Vì sao chuyện này quan trọng?

`shutdownNow()`, `Future.cancel(true)` và **graceful shutdown của Spring** đều dựa vào interrupt. Task nuốt interrupt làm **ứng dụng không tắt được**, phải chờ timeout rồi bị kill.

## Tóm tắt

- Interrupt = yêu cầu dừng, thread tự quyết.
- Bắt `InterruptedException` là cờ đã bị xoá.
- Ném tiếp, hoặc `interrupt()` lại rồi dừng.
- Vòng lặp tính toán tự kiểm tra `isInterrupted()`.

## Câu hỏi nối tiếp

- **Có nên dùng `Thread.stop()`?** Không; nó đã bị bỏ, dừng thread giữa chừng làm hỏng trạng thái.
- **Huỷ task trong executor thế nào?** `Future.cancel(true)` hoặc `shutdownNow()` gửi interrupt; task phải phản hồi như trên.
- **Bẫy:** "`catch (InterruptedException e) { log.warn(...) }` là đủ." Log xong mà tiếp tục chạy là làm mất yêu cầu huỷ.
