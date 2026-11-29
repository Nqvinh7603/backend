---
title: "CountDownLatch, CyclicBarrier và Semaphore khác nhau thế nào? Cho ví dụ ở backend?"
level: mid
access: free
order: 320
subtopic: thread-pools
tags: [synchronizer, semaphore, latch]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics, completablefuture-vs-future]
---

## Trả lời ngắn

**`CountDownLatch`** cho thread chờ tới khi **bộ đếm về 0**, dùng một lần. **`CyclicBarrier`** cho **một nhóm thread cố định chờ nhau** tại một điểm rồi cùng đi tiếp, dùng lại được. **`Semaphore`** **giới hạn số thread vào một vùng cùng lúc** bằng số permit (giấy phép). Ở backend, `Semaphore` hay dùng nhất để **giới hạn số lời gọi đồng thời tới một dependency**.

## 1. Ba công cụ khác nhau thế nào?

| Công cụ | Ai chờ | Dùng lại | Ví dụ |
|---|---|---|---|
| `CountDownLatch` | thread chờ N sự kiện | Không | chờ 3 cache warm-up xong mới nhận traffic |
| `CyclicBarrier` | N thread chờ nhau | Có | mô phỏng tải: N thread cùng xuất phát mỗi vòng |
| `Semaphore` | thread xin permit | Có | tối đa 20 request đồng thời gọi API đối tác |

## 2. `Semaphore` dùng thế nào?

```java
Semaphore partner = new Semaphore(20);
if (!partner.tryAcquire(100, TimeUnit.MILLISECONDS)) throw new TooBusyException();
try { return client.call(); } finally { partner.release(); }
```

- **Có timeout**: không treo vĩnh viễn khi dependency chậm.
- **`release()` trong `finally`**: Semaphore không gắn với thread, release thừa sẽ **tăng số permit**.

## 3. Code hiện đại còn cần latch không?

Ít hơn:
- **Thread chính chờ nhiều task**: `invokeAll`, `CompletableFuture.allOf(...)` hoặc structured concurrency.
- **Chạy T1, T2, T3 lần lượt**: `join()` nối tiếp hoặc một single-thread executor là đủ.
- **Số bên tham gia thay đổi, nhiều phase**: `Phaser`, bản tổng quát hơn.

## 4. Với virtual thread thì sao?

Virtual thread rẻ nên không giới hạn bằng kích thước pool nữa. **`Semaphore` là cách đúng** để giới hạn truy cập tài nguyên khan hiếm (DB, API đối tác).

## Tóm tắt

- Latch: chờ N sự kiện, một lần.
- Barrier: N thread chờ nhau, dùng lại.
- Semaphore: giới hạn số người vào cùng lúc.
- Luôn dùng bản có timeout; `release()` trong `finally`.

## Câu hỏi nối tiếp

- **`CyclicBarrier` có gì mà latch không có?** Một barrier action chạy khi đủ người, và tự reset cho vòng sau.
- **Vì sao luôn dùng bản có timeout?** `await(timeout)`, `tryAcquire(timeout)` tránh treo vĩnh viễn khi một bên lỗi.
- **Bẫy:** "`Semaphore(1)` giống hệt lock." Nó không reentrant và không có owner, thread khác release được.
