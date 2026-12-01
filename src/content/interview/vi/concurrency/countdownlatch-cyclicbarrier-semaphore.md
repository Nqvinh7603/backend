---
title: "CountDownLatch, CyclicBarrier và Semaphore khác nhau thế nào? Cho ví dụ ở backend?"
level: mid
access: free
order: 320
subtopic: thread-pools
tags: [synchronizer, semaphore, latch]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics, completablefuture-vs-future]
quiz:
  question: "API của đối tác chỉ chịu tối đa 20 request đồng thời từ service của bạn, và service chạy trên virtual thread. Dùng gì để giới hạn?"
  options:
    - "`Semaphore(20)`: `tryAcquire` có timeout, `release()` trong `finally`"
    - "`CountDownLatch(20)`, mỗi request gọi `countDown()` khi đã gọi xong"
    - "`CyclicBarrier(20)`, đợi đủ 20 thread rồi mới cho tất cả cùng gọi đi"
    - "Không cần gì: virtual thread tự giới hạn số lời gọi đồng thời"
  answer: 0
  why: "`Semaphore` giữ permit nên giới hạn đúng số người vào cùng lúc, kể cả với virtual thread. Latch chỉ chờ bộ đếm về 0 một lần, còn barrier bắt các thread chờ nhau chứ không giới hạn số lượng."
---

## Trả lời ngắn

**`CountDownLatch`** cho thread chờ tới khi **bộ đếm về 0** (dùng một lần), **`CyclicBarrier`** cho **N thread chờ nhau** rồi cùng đi tiếp (dùng lại được), **`Semaphore`** **giới hạn số thread vào cùng lúc** bằng permit. Ở backend, `Semaphore` hay dùng nhất để giới hạn lời gọi đồng thời tới một dependency.

```mermaid
flowchart TD
  Q["Cần phối hợp thread?"] -->|"chờ N việc, một lần"| L["CountDownLatch"]
  Q -->|"N thread chờ nhau"| B["CyclicBarrier"]
  Q -->|"giới hạn số người vào"| S["Semaphore"]
  L --> L2["Chờ cache warm-up xong"]
  S --> S2["Tối đa 20 call<br/>tới API đối tác"]
```

**3 ý phải nói:**

1. **Latch**: chờ N sự kiện, **dùng một lần**, ví dụ chờ 3 cache warm-up xong mới nhận traffic.
2. **Barrier**: **N thread chờ nhau**, dùng lại mỗi vòng; **Semaphore**: permit giới hạn số người vào, đúng cách giới hạn tài nguyên khan hiếm kể cả với virtual thread.
3. Luôn dùng bản **có timeout** (`tryAcquire(100, MILLISECONDS)`) và **`release()` trong `finally`**: release thừa sẽ tăng số permit.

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

## Câu hỏi nối tiếp

- **`CyclicBarrier` có gì mà latch không có?** Một barrier action chạy khi đủ người, và tự reset cho vòng sau.
- **Vì sao luôn dùng bản có timeout?** `await(timeout)`, `tryAcquire(timeout)` tránh treo vĩnh viễn khi một bên lỗi.
- **Bẫy:** "`Semaphore(1)` giống hệt lock." Nó không reentrant và không có owner, thread khác release được.
