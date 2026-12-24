---
title: "Vì sao dùng thread pool thay vì new Thread()? Executor, ExecutorService và ThreadPoolExecutor khác nhau ra sao?"
level: junior
access: pro
order: 310
subtopic: thread-pools
tags: [executor, thread-pool]
posts: [executorservice-va-virtual-thread]
related: [thread-pool-sizing, interruptedexception-handling, completablefuture-vs-future, exception-in-executor-and-async-thread]
quiz:
  question: "`ThreadPoolExecutor` có core=2, max=10, queue giới hạn 100. Hai core thread đang bận và task thứ ba tới. Chuyện gì xảy ra?"
  options:
    - "Tạo thread thứ ba ngay vì chưa chạm max=10"
    - "Task bị từ chối vì mọi core thread đều đang bận"
    - "Task vào queue; chỉ khi queue đầy mới tạo thêm thread"
    - "Thread gọi `execute()` tự chạy task đó luôn"
  answer: 2
  why: "Thứ tự là core → queue → max → reject: thread ngoài core chỉ được tạo khi queue đã đầy. Nhiều người tưởng pool tăng lên max trước rồi mới xếp hàng."
  wrong:
    - "Chưa chạm max không quan trọng: queue còn 100 chỗ trống thì task vào queue trước đã."
    - "Chỉ bị từ chối khi queue đã đầy và số thread đã chạm max. Ở đây queue còn trống."
    - "Đó là `CallerRunsPolicy`, chỉ chạy khi task bị từ chối và bạn đã chọn policy này."
---

## Trả lời ngắn

Tạo thread hệ điều hành **tốn bộ nhớ và thời gian**, còn `new Thread()` cho mỗi việc thì **không có giới hạn**. **Thread pool dùng lại thread**, có hàng đợi và cách từ chối khi quá tải.

```mermaid
flowchart TD
  T["Task mới"] --> C{"Dưới core thread?"}
  C -->|"có"| N["Tạo thread mới"]
  C -->|"không"| Q{"Queue còn chỗ?"}
  Q -->|"có"| W["Vào queue chờ"]
  Q -->|"không"| M{"Dưới max thread?"}
  M -->|"có"| N
  M -->|"không"| R["Reject"]
```

**3 ý phải nói:**

1. Thứ tự: core → queue → max → reject.
2. `submit` giấu lỗi trong `Future`.
3. Tắt pool: `shutdown` rồi `awaitTermination`.

## 1. Pool nhận task theo thứ tự nào?

Giống quán ăn: nhân viên chính (core) phục vụ trước; bận hết thì khách chờ trong hàng (queue); hàng đầy mới gọi thêm nhân viên thời vụ (max); vẫn quá tải thì từ chối khách.

```java
new ThreadPoolExecutor(2, 10, 60, SECONDS,
    new ArrayBlockingQueue<>(100),              // hàng đợi có giới hạn
    new ThreadPoolExecutor.CallerRunsPolicy()); // quá tải: thread gọi tự chạy
```

## 2. Ba interface/class khác gì?

- **`Executor`**: chỉ có `execute`.
- **`ExecutorService`**: thêm `submit`, `invokeAll`, `shutdown`.
- **`ThreadPoolExecutor`**: bản cài đặt có core, max, queue, chính sách từ chối.

## 3. Tắt pool đúng cách?

`shutdown()` ngừng nhận task mới; `awaitTermination` chờ task đang chạy xong; quá hạn thì `shutdownNow()` để ngắt.

## Câu hỏi nối tiếp

- **Vì sao tránh `Executors.newFixedThreadPool`?** Hàng đợi không giới hạn, tải cao thì bộ nhớ phình mãi.
- **`execute` và `submit` khác gì khi lỗi?** `execute` để thread chết và in lỗi; `submit` cất lỗi trong `Future`.
- **Bẫy:** "Pool tăng lên max trước rồi mới xếp hàng." Thread ngoài core chỉ được tạo khi queue đã đầy.
