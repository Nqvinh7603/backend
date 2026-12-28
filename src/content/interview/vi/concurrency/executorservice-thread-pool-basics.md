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

`new Thread()` cho mỗi việc vừa tốn bộ nhớ, thời gian tạo, vừa không có giới hạn. Thread pool dùng lại thread, có hàng đợi và cách từ chối khi quá tải.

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

## 1. Thứ tự core, queue, max và từ chối

Pool dưới đây có core 2, max 10, hàng đợi 100 chỗ. Giả sử 111 task tới gần như cùng lúc và chưa task nào xong:

```java
new ThreadPoolExecutor(2, 10, 60, SECONDS,
    new ArrayBlockingQueue<>(100),              // hàng đợi có giới hạn
    new ThreadPoolExecutor.CallerRunsPolicy()); // quá tải: thread gọi tự chạy
```

- Task 1 và 2 được tạo thread mới.
- Task 3 tới 102 vào hàng đợi, dù pool mới có 2 thread.
- Task 103 tới 110 thấy hàng đầy, pool tạo thêm 8 thread cho đủ 10.
- Task 111 bị từ chối. `CallerRunsPolicy` bắt thread gửi task tự chạy, nhờ vậy bên gửi chậm lại.

Dùng `new Thread()` thì cũng lượng đó là 111 thread, và 10.000 request là 10.000 thread.

## 2. `Executor`, `ExecutorService` và `ThreadPoolExecutor`

`Executor` là interface chỉ có `execute`. `ExecutorService` mở rộng nó, thêm `submit`, `invokeAll`, `shutdown`; code của bạn nên khai báo biến theo kiểu này. `ThreadPoolExecutor` là class thật nằm dưới, nơi chỉnh core, max, queue và chính sách từ chối.

## 3. Tắt thread pool an toàn khi deploy

Gọi `shutdown()` để ngừng nhận task mới, rồi `awaitTermination(30, SECONDS)` chờ các task đang có chạy nốt. Quá hạn thì `shutdownNow()`: nó interrupt các thread đang chạy và trả về những task còn nằm trong hàng đợi. Task nào lờ interrupt thì vẫn chạy tiếp.

## Câu hỏi nối tiếp

- **Vì sao tránh `Executors.newFixedThreadPool`?** Hàng đợi của nó không giới hạn, tải cao kéo dài thì hết bộ nhớ.
- **Task ném lỗi thì `execute` và `submit` khác gì?** `execute` để thread chết và in lỗi; `submit` cất lỗi trong `Future`, không gọi `get()` thì không ai thấy.
- **Bẫy:** Đặt max 200 kèm hàng đợi không giới hạn thì con số 200 vô dụng. Hàng không bao giờ đầy nên pool đứng mãi ở số core.
