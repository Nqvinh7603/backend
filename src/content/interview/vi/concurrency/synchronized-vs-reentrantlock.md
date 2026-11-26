---
title: "synchronized và ReentrantLock khác nhau thế nào? Khi nào dùng ReadWriteLock hay StampedLock?"
level: mid
access: free
order: 60
tags: [lock, reentrantlock, synchronized]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-deadlock-livelock-starvation, java-virtual-threads]
---

## Trả lời ngắn

Cả hai đều là lock reentrant với cùng ngữ nghĩa visibility. `synchronized` gọn, tự nhả lock, đủ cho đa số trường hợp. `ReentrantLock` thêm `tryLock` có timeout, `lockInterruptibly`, chế độ fair và nhiều `Condition`, đổi lại phải tự `unlock()` trong `finally`. `ReadWriteLock` cho nhiều reader cùng lúc khi đọc chiếm đa số; `StampedLock` thêm optimistic read nhưng không reentrant.

## Giải thích sâu

```java
if (lock.tryLock(200, TimeUnit.MILLISECONDS)) {
  try { transfer(); } finally { lock.unlock(); }
} else {
  throw new BusyException(); // không chờ vô hạn, tránh deadlock
}
```

| | `synchronized` | `ReentrantLock` |
|---|---|---|
| Nhả lock | Tự động | Bắt buộc `finally` |
| Chờ có timeout | Không | `tryLock(timeout)` |
| Ngắt khi đang chờ | Không | `lockInterruptibly()` |
| Fairness | Không | Tuỳ chọn (chậm hơn) |
| Condition | Một (wait/notify) | Nhiều `newCondition()` |

**`ReentrantReadWriteLock`**: nhiều thread đọc song song, ghi thì độc quyền. Chỉ có lợi khi đọc nhiều, ghi ít và vùng đọc đủ dài; nếu không, chi phí quản lý cao hơn lợi ích. Có thể hạ cấp write → read, không nâng cấp read → write được (sẽ tự deadlock).

**`StampedLock`**: `tryOptimisticRead()` không khoá gì, đọc xong gọi `validate(stamp)`; nếu có ghi xen vào thì đọc lại dưới read lock. Nhanh cho dữ liệu đọc rất nhiều, nhưng không reentrant và không hỗ trợ `Condition`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Mặc định chọn `synchronized`; chỉ dùng `ReentrantLock` khi cần tính năng nó thêm vào.
- Với virtual thread trên Java 21–23, `ReentrantLock` không pin carrier thread như `synchronized`; từ JDK 24 khác biệt này không còn.
- Nhiều trường hợp không cần lock: `ConcurrentHashMap`, `AtomicReference`, object bất biến.
- **Hiểu lầm thường gặp:** fair lock luôn tốt hơn. Fair giảm throughput đáng kể; chỉ dùng khi starvation là vấn đề thật.
