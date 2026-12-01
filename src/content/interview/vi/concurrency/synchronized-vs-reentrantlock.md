---
title: "synchronized và ReentrantLock khác nhau thế nào? Khi nào dùng ReadWriteLock hay StampedLock?"
level: mid
access: free
order: 240
subtopic: shared-state
tags: [lock, reentrantlock, synchronized]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-deadlock-livelock-starvation, java-virtual-threads]
quiz:
  question: "Bạn cần chờ lấy lock tối đa 100 ms, quá thời gian thì bỏ cuộc và trả lỗi. Chọn gì?"
  options:
    - "`synchronized`, vì JVM tự huỷ lock bị giữ quá lâu sau một thời gian"
    - "`ReentrantLock.tryLock(100, MILLISECONDS)`, `unlock()` trong `finally`"
    - "`StampedLock` optimistic read, vì kiểu đọc này không bao giờ chặn ai"
    - "`ReadWriteLock`, giữ read lock rồi nâng lên write lock khi cần ghi"
  answer: 1
  why: "`synchronized` chờ vô hạn và không có timeout; `ReentrantLock` có `tryLock` với timeout. `ReadWriteLock` không nâng cấp read lên write được, và optimistic read không phải là lock để ghi."
---

## Trả lời ngắn

Cả hai là **lock reentrant** với **cùng ngữ nghĩa visibility**. **`synchronized`** gọn, tự nhả lock, đủ cho đa số trường hợp; **`ReentrantLock`** thêm **`tryLock` có timeout, `lockInterruptibly`, fair, nhiều `Condition`**, đổi lại **phải tự `unlock()`**.

```mermaid
flowchart TD
  Q["Cần khoá dữ liệu chung"] --> R{"Đọc nhiều, ghi ít?"}
  R -->|"có"| W["ReadWriteLock<br/>hoặc StampedLock"]
  R -->|"không"| A{"Cần timeout, interrupt, fair?"}
  A -->|"không"| S["synchronized"]
  A -->|"có"| L["ReentrantLock<br/>unlock trong finally"]
```

**3 ý phải nói:**

1. Mặc định **`synchronized`**; **`ReentrantLock`** khi cần timeout, interrupt, fair, nhiều `Condition`, và **luôn `unlock()` trong `finally`**.
2. **`ReadWriteLock`**: nhiều reader cùng lúc khi đọc chiếm đa số; **không nâng cấp** read → write được.
3. **`StampedLock`**: thêm **optimistic read** nhưng **không reentrant**.

## 1. Hai loại khác nhau ở đâu?

| Tiêu chí | `synchronized` | `ReentrantLock` |
|---|---|---|
| Nhả lock | tự động | bắt buộc `finally` |
| Chờ có timeout | Không | `tryLock(timeout)` |
| Ngắt khi đang chờ | Không | `lockInterruptibly()` |
| Fairness | Không | tuỳ chọn (chậm hơn) |
| Condition | một (wait/notify) | nhiều `newCondition()` |

## 2. `tryLock` giúp gì?

```java
if (lock.tryLock(200, TimeUnit.MILLISECONDS)) {
    try { transfer(); } finally { lock.unlock(); }
} else {
    throw new BusyException();   // không chờ vô hạn, tránh deadlock
}
```

## 3. Khi nào dùng `ReadWriteLock`?

`ReentrantReadWriteLock`: **nhiều thread đọc song song**, ghi thì độc quyền.
- Chỉ có lợi khi **đọc nhiều, ghi ít, vùng đọc đủ dài**; không thì chi phí quản lý cao hơn lợi ích.
- **Hạ cấp** write → read được; **nâng cấp** read → write thì không (tự deadlock).

## 4. `StampedLock` khác gì?

- `tryOptimisticRead()` **không khoá gì**; đọc xong gọi `validate(stamp)`.
- Có ghi xen vào thì đọc lại dưới read lock.
- Nhanh cho dữ liệu đọc rất nhiều, nhưng **không reentrant** và **không có `Condition`**.

## Câu hỏi nối tiếp

- **Virtual thread ảnh hưởng lựa chọn thế nào?** Java 21–23, `ReentrantLock` không pin carrier như `synchronized`; từ JDK 24 khác biệt này không còn.
- **Có luôn cần lock không?** Nhiều trường hợp không: `ConcurrentHashMap`, `AtomicReference`, object bất biến.
- **Bẫy:** "Fair lock luôn tốt hơn." Fair giảm throughput đáng kể; chỉ dùng khi starvation là vấn đề thật.
