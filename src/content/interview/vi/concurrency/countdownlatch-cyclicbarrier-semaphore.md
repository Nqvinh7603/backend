---
title: "CountDownLatch, CyclicBarrier và Semaphore khác nhau thế nào? Cho ví dụ ở backend?"
level: mid
access: free
order: 90
tags: [synchronizer, semaphore, latch]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics, completablefuture-vs-future]
---

## Trả lời ngắn

`CountDownLatch` cho một hoặc nhiều thread chờ tới khi bộ đếm về 0, dùng một lần. `CyclicBarrier` cho một nhóm thread cố định chờ nhau tại một điểm rồi cùng đi tiếp, dùng lại được. `Semaphore` giới hạn số thread được vào một vùng cùng lúc bằng số permit. Ở backend, `Semaphore` hay dùng nhất để giới hạn số lời gọi đồng thời tới một dependency.

## Giải thích sâu

| | Ai chờ | Dùng lại | Ví dụ |
|---|---|---|---|
| `CountDownLatch` | Thread chờ N sự kiện | Không | Chờ 3 cache warm-up xong mới nhận traffic |
| `CyclicBarrier` | N thread chờ nhau | Có | Mô phỏng tải: N thread cùng xuất phát mỗi vòng |
| `Semaphore` | Thread xin permit | Có | Tối đa 20 request đồng thời gọi API đối tác |

```java
Semaphore partner = new Semaphore(20);
if (!partner.tryAcquire(100, TimeUnit.MILLISECONDS)) throw new TooBusyException();
try { return client.call(); } finally { partner.release(); }
```

Chờ thread chính đợi nhiều task: trong code hiện đại thường dùng `invokeAll`, `CompletableFuture.allOf(...)` hoặc structured concurrency thay cho latch thủ công. Chạy T1, T2, T3 lần lượt: `join()` nối tiếp hoặc một single-thread executor là đủ, không cần cơ chế phức tạp.

`Phaser` là bản tổng quát hơn: số bên tham gia thay đổi được và có nhiều phase.

## Mẹo trả lời / Câu hỏi nối tiếp

- Với virtual thread, `Semaphore` là cách đúng để giới hạn truy cập tài nguyên khan hiếm thay vì giới hạn số thread bằng pool.
- Luôn dùng phiên bản có timeout (`await(timeout)`, `tryAcquire(timeout)`) để không treo vĩnh viễn khi một bên lỗi.
- `release()` trong `finally`; Semaphore không gắn với thread nên release thừa sẽ làm tăng số permit.
- **Hiểu lầm thường gặp:** Semaphore(1) giống hệt lock. Nó không reentrant và không có owner, thread khác release được.
