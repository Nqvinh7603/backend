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

Interrupt là **yêu cầu dừng lịch sự**: một thread đặt cờ, thread kia **tự quyết định dừng**. Bắt `InterruptedException` thì **cờ đã bị xoá**, nên phải **ném tiếp** hoặc **đặt lại cờ**.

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

## 1. Xử lý đúng trông thế nào?

Giống người quản lý gõ cửa nhắc "nghỉ thôi": bạn tự cất đồ rồi về, không ai lôi bạn ra. Nhưng nếu bạn nghe rồi quên, sẽ không ai nhắc lại.

```java
try { Thread.sleep(1000); }
catch (InterruptedException e) {
    Thread.currentThread().interrupt();   // đặt lại cờ
    return;                               // rồi dừng
}
```

## 2. Ai phản hồi interrupt?

- `sleep`, `wait`, `join`, `BlockingQueue.take`: ném `InterruptedException` ngay.
- Vòng lặp tính toán thuần: không tự dừng, phải kiểm tra `Thread.currentThread().isInterrupted()`.
- I/O socket cũ: thường không phản hồi, phải đóng socket hoặc đặt timeout.

## 3. Vì sao chuyện này quan trọng?

`shutdownNow()` của pool và huỷ `Future` đều dựa vào interrupt. Nuốt cờ thì task không dừng, ứng dụng tắt chậm hoặc treo.

## Câu hỏi nối tiếp

- **`Thread.interrupted()` khác `isInterrupted()` gì?** `interrupted()` đọc rồi **xoá** cờ; `isInterrupted()` chỉ đọc.
- **Method không được ném checked exception thì sao?** Đặt lại cờ rồi trả về, hoặc bọc trong exception runtime.
- **Bẫy:** "Catch rỗng là xong." Cờ đã bị xoá, yêu cầu dừng bị mất.
