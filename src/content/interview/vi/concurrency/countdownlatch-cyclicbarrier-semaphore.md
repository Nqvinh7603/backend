---
title: "CountDownLatch, CyclicBarrier và Semaphore khác nhau thế nào? Cho ví dụ ở backend?"
level: mid
access: pro
order: 330
subtopic: thread-pools
tier: extended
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
  why: "`Semaphore` giữ permit nên giới hạn đúng số người vào cùng lúc, kể cả với virtual thread. Latch chỉ chờ counter về 0 một lần, còn barrier bắt các thread chờ nhau chứ không giới hạn số lượng."
  wrong:
    - "Latch chỉ đếm xuống 0 một lần rồi mở hẳn. Nó không có permit để trả lại nên không giới hạn được ai."
    - "Barrier chờ đủ 20 thread rồi thả cả nhóm. Ít hơn 20 request thì chờ mãi, còn nhóm sau vẫn có thể chồng lên nhóm trước."
    - "Virtual thread rẻ nên tạo được hàng nghìn cái, tức là hàng nghìn lời gọi cùng lúc nếu không tự giới hạn."
---

## Trả lời ngắn

`CountDownLatch` chờ counter về 0, dùng một lần. `CyclicBarrier` cho N thread chờ nhau rồi cùng đi tiếp. `Semaphore` phát permit để giới hạn số thread vào cùng lúc.

```mermaid
flowchart TD
  Q["Cần phối hợp thread?"] -->|"chờ N việc, một lần"| L["CountDownLatch"]
  Q -->|"N thread chờ nhau"| B["CyclicBarrier"]
  Q -->|"giới hạn số người vào"| S["Semaphore"]
  L --> L2["Chờ cache warm-up xong"]
  S --> S2["Tối đa 20 call<br/>tới API đối tác"]
```

**3 ý phải nói:**

1. Backend hay dùng `Semaphore` nhất.
2. Luôn dùng bản có timeout.
3. `release()` đặt trong `finally`.

## 1. `CountDownLatch` và `CyclicBarrier` đều để chờ

Lúc khởi động, service nạp ba cache trên ba thread. Thread chính gọi `latch.await(30, SECONDS)`, mỗi thread nạp xong thì gọi `countDown()`. Counter từ 3 về 0 là service bắt đầu nhận request. Latch đã mở thì không đóng lại được.

`CyclicBarrier` hợp với job tính nhiều vòng. Bốn thread chia nhau dữ liệu, thread nào xong vòng 1 thì gọi `barrier.await()` để chờ ba thread kia, đủ bốn mới sang vòng 2. Barrier dùng lại được cho các vòng sau.

## 2. `Semaphore(20)` giữ tối đa 20 lời gọi tới đối tác

```java
Semaphore permits = new Semaphore(20);
if (!permits.tryAcquire(100, MILLISECONDS)) throw new BusyException();
try { return partnerApi.call(); }
finally { permits.release(); }
```

Khi 20 lời gọi còn đang chạy, lời gọi thứ 21 chờ tối đa 100 ms rồi báo bận. Nếu bỏ `finally`, mỗi lần API ném lỗi là mất một permit; sau 20 lỗi thì không ai gọi được nữa.

## 3. Virtual thread không có pool để giới hạn hộ

Pool 200 thread vốn cũng giới hạn luôn số lời gọi đồng thời ở mức 200. Chuyển sang virtual thread, mỗi request có một thread mới, nên hàng nghìn lời gọi có thể tới đối tác cùng lúc. Kết nối DB còn có connection pool chặn lại, còn API đối tác thì phải tự đặt `Semaphore`.

`Semaphore` chỉ đếm trong một JVM. Chạy ba instance, mỗi instance 20 permit, thì đối tác có thể nhận 60 lời gọi.

## Câu hỏi nối tiếp

- **Code hiện đại còn cần latch không?** Ít hơn; chờ nhiều việc thường dùng `CompletableFuture.allOf`.
- **`release()` thừa thì sao?** Số permit tăng quá 20 và giới hạn không còn đúng.
- **Bẫy:** Dùng latch hay barrier để giới hạn request đồng thời thì không chặn được ai, vì chúng chỉ bắt thread chờ. Hãy dùng `Semaphore`.
