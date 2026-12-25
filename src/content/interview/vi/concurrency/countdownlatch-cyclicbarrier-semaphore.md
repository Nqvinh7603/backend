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

**`CountDownLatch`**: chờ **counter về 0**, dùng một lần. **`CyclicBarrier`**: **N thread chờ nhau** rồi cùng đi. **`Semaphore`**: **giới hạn số thread vào cùng lúc** bằng permit.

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

## 1. Ba công cụ khác nhau thế nào?

- **Latch** như cửa hàng chờ đủ 3 nhân viên tới mới mở cửa, mở rồi thì thôi.
- **Barrier** như nhóm leo núi: ai tới chỗ nghỉ trước thì chờ cả nhóm, rồi đi chặng tiếp.
- **Semaphore** như bãi xe 20 chỗ: hết chỗ thì xe sau phải chờ.

## 2. `Semaphore` dùng thế nào?

Giới hạn số lời gọi đồng thời tới API đối tác, kể cả khi chạy trên virtual thread.

```java
Semaphore permits = new Semaphore(20);
if (!permits.tryAcquire(100, MILLISECONDS)) throw new BusyException();
try { return partnerApi.call(); }
finally { permits.release(); }
```

## 3. Với virtual thread thì sao?

Virtual thread rẻ nên không còn pool giới hạn hộ bạn. Tài nguyên khan hiếm (kết nối DB, API đối tác) phải tự giới hạn bằng `Semaphore`.

## Câu hỏi nối tiếp

- **Code hiện đại còn cần latch không?** Ít hơn; chờ nhiều việc thường dùng `CompletableFuture.allOf`.
- **`release()` thừa thì sao?** Số permit tăng lên, giới hạn bị phá.
- **Bẫy:** "Latch hay barrier cũng giới hạn được số request đồng thời." Chúng chỉ chờ; giới hạn là việc của `Semaphore`.
