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

Cả hai đều cho một thread vào một lúc và vào lại được. `synchronized` tự nhả khoá. `ReentrantLock` có thêm timeout, ngắt được khi chờ, xếp hàng công bằng, nhưng phải tự `unlock()`.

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

## 1. Chờ khoá có timeout bằng `tryLock`

Một thread đang giữ khoá thì gọi API ngoài và treo ở đó. Nếu các thread khác chờ bằng `synchronized`, chúng chờ mãi, request dồn lại tới khi hết thread. `tryLock` cho phép ngừng chờ sau một thời gian, ở đây là 100 ms:

```java
if (lock.tryLock(100, MILLISECONDS)) {
    try { update(); } finally { lock.unlock(); }
} else throw new BusyException();
```

Quá 100 ms thì người dùng nhận lỗi "đang bận" và thử lại được.

## 2. `lockInterruptibly()` và khoá công bằng

`lockInterruptibly()` cho phép ngắt một thread đang chờ khoá, còn chờ `synchronized` thì interrupt không kéo ra được. `new ReentrantLock(true)` cho ai chờ lâu nhất vào trước, đổi lại thông lượng giảm.

Không cần mấy thứ này thì cứ viết `synchronized`. Ra khỏi khối là nhả khoá, kể cả khi có exception, nên không có gì để quên.

## 3. `ReadWriteLock` và `StampedLock` khi đọc nhiều

Một bảng giá được đọc liên tục, lâu lâu mới sửa, thì các thread chỉ đọc không cần chặn nhau. `ReentrantReadWriteLock` cho nhiều thread đọc cùng lúc, còn ghi thì một mình. Đang giữ khoá đọc mà xin khoá ghi là thread tự treo, phải nhả khoá đọc trước.

`StampedLock` có thêm kiểu đọc lạc quan: đọc mà không khoá, xong gọi `validate(stamp)`, nếu có người vừa ghi thì đọc lại. Nó không reentrant và khó viết đúng, nên chỉ dùng khi đo thấy khoá đọc là chỗ nghẽn.

## Câu hỏi nối tiếp

- **Quên `unlock()` thì sao?** Khoá bị giữ mãi, các thread khác kẹt.
- **`ReentrantLock` có nhanh hơn không?** Đừng chọn vì tốc độ. Chọn khi cần `tryLock`, ngắt hoặc công bằng.
- **Bẫy:** Gọi `tryLock` mà bỏ qua kết quả `false`. Code vẫn chạy vào phần sửa dữ liệu khi chưa có khoá, rồi `unlock()` ném `IllegalMonitorStateException`.
