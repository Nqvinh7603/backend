---
title: "Xử lý InterruptedException thế nào cho đúng?"
level: mid
access: free
order: 130
subtopic: thread-basics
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
---

## Trả lời ngắn

Interrupt là **huỷ hợp tác** (cooperative cancellation): một thread đặt cờ, thread kia **tự quyết định dừng**. Bắt `InterruptedException` thì **cờ đã bị xoá**, nên phải **ném tiếp** hoặc **khôi phục cờ** rồi dừng.

```mermaid
flowchart TD
  A["Thread khác gọi interrupt"] --> B["Cờ interrupt bật"]
  B --> C["Method chặn ném<br/>InterruptedException, xoá cờ"]
  C --> D{"Ném tiếp được?"}
  D -->|"được"| E["Khai báo throws"]
  D -->|"không"| F["interrupt lại<br/>rồi dừng việc"]
```

**3 ý phải nói:**

1. Interrupt là **yêu cầu dừng**, không phải giết thread: thread tự kiểm tra và tự dừng.
2. Bắt `InterruptedException` là **cờ đã bị xoá**: ném tiếp, hoặc **`Thread.currentThread().interrupt()`** rồi dừng; **không bao giờ nuốt** trong catch rỗng.
3. Vòng lặp tính toán không gọi method chặn phải **tự kiểm tra `isInterrupted()`**.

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

## Câu hỏi nối tiếp

- **Có nên dùng `Thread.stop()`?** Không; nó đã bị bỏ, dừng thread giữa chừng làm hỏng trạng thái.
- **Huỷ task trong executor thế nào?** `Future.cancel(true)` hoặc `shutdownNow()` gửi interrupt; task phải phản hồi như trên.
- **Bẫy:** "`catch (InterruptedException e) { log.warn(...) }` là đủ." Log xong mà tiếp tục chạy là làm mất yêu cầu huỷ.
