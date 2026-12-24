---
title: "synchronized và ReentrantLock khác nhau thế nào? Khi nào dùng ReadWriteLock hay StampedLock?"
level: mid
access: pro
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
  wrong:
    - "JVM không bao giờ tự nhả monitor. Thread chờ `synchronized` sẽ chờ vô hạn, không đặt được timeout."
    - "Optimistic read không lấy lock nào, chỉ cấp một stamp để kiểm lại sau. Nó không có khái niệm chờ lấy lock."
    - "Đang giữ read lock mà xin write lock thì tự treo mãi, vì `ReentrantReadWriteLock` không cho nâng cấp."
---

## Trả lời ngắn

Cả hai là **khoá vào lại được** (reentrant). **`synchronized`** gọn, tự nhả khoá; **`ReentrantLock`** thêm **`tryLock` có timeout**, ngắt được, công bằng, đổi lại **phải tự `unlock()`**.

```mermaid
flowchart TD
  Q["Cần khoá dữ liệu chung"] --> R{"Đọc nhiều, ghi ít?"}
  R -->|"có"| W["ReadWriteLock<br/>hoặc StampedLock"]
  R -->|"không"| A{"Cần timeout, interrupt, fair?"}
  A -->|"không"| S["synchronized"]
  A -->|"có"| L["ReentrantLock<br/>unlock trong finally"]
```

**3 ý phải nói:**

1. Mặc định dùng `synchronized`.
2. `unlock()` luôn trong `finally`.
3. Đọc nhiều ghi ít: `ReadWriteLock`.

## 1. `tryLock` giúp gì?

Giống chờ thang máy: `synchronized` đứng chờ mãi; `tryLock` chờ tối đa 100 ms, quá thì đi cầu thang (trả lỗi) thay vì kẹt.

```java
if (lock.tryLock(100, MILLISECONDS)) {
    try { update(); } finally { lock.unlock(); }
} else throw new BusyException();
```

## 2. Hai loại khác nhau ở đâu?

| | `synchronized` | `ReentrantLock` |
|---|---|---|
| Timeout | không | `tryLock` |
| Ngắt khi đang chờ | không | `lockInterruptibly` |
| Công bằng | không | tuỳ chọn |
| Tự nhả | có | phải `unlock()` |

## 3. Khi nào dùng `ReadWriteLock`?

Khi đọc chiếm đa số: nhiều thread đọc cùng lúc, ghi thì độc quyền. Không nâng cấp được từ khoá đọc lên khoá ghi.

## Câu hỏi nối tiếp

- **`StampedLock` khác gì?** Có đọc lạc quan (không khoá, kiểm lại sau), nhưng không reentrant.
- **Quên `unlock()` thì sao?** Khoá bị giữ mãi, các thread khác kẹt.
- **Bẫy:** "`synchronized` chờ được tối đa N ms." Nó chờ vô hạn; cần timeout thì dùng `tryLock`.
