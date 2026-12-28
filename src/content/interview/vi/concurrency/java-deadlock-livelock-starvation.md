---
title: "Deadlock là gì, phát hiện và phòng tránh thế nào? Livelock, starvation khác gì?"
level: mid
access: pro
order: 250
subtopic: shared-state
tags: [deadlock, lock, thread-dump]
posts: [race-condition-volatile-deadlock]
related: [synchronized-vs-reentrantlock, synchronized-how-it-works, thread-pool-sizing]
quiz:
  question: "Thread 1 khoá `A` rồi chờ `B`, thread 2 khoá `B` rồi chờ `A`. Cách nào loại bỏ được deadlock này?"
  options:
    - "Đánh dấu cả hai object lock là `volatile`"
    - "Tăng số thread để luôn có thread rảnh lấy lock"
    - "Mọi thread lấy lock theo cùng một thứ tự cố định"
    - "Đổi sang lock fair để thread chờ lâu được ưu tiên"
  answer: 2
  why: "Thứ tự lock cố định phá điều kiện chờ vòng tròn nên deadlock không thể xảy ra. Lock fair chỉ chống starvation; hai thread vẫn giữ lock và chờ nhau mãi."
  wrong:
    - "`volatile` chỉ lo việc đọc ghi field được thấy giữa các thread. Nó không đổi cách hai thread lấy monitor."
    - "Hai thread kẹt vẫn giữ `A` và `B`. Thread mới cần hai lock đó cũng chỉ đứng chờ theo."
    - "Fair chỉ quyết định ai trong hàng chờ được lock trước. Ở đây không lock nào được nhả ra để mà chia."
---

## Trả lời ngắn

Deadlock là các thread chờ nhau thành vòng, mỗi thread giữ một lock mà thread kia cần. Phòng bằng cách lấy lock theo thứ tự cố định, hoặc `tryLock` có timeout.

```mermaid
flowchart TD
  T1["Thread 1 giữ lock A"] -->|"chờ lock B"| T2["Thread 2 giữ lock B"]
  T2 -->|"chờ lock A"| T1
  T1 -.->|"phá vòng"| F["Lấy lock theo thứ tự<br/>hoặc tryLock có timeout"]
```

**3 ý phải nói:**

1. Phát hiện bằng thread dump.
2. Livelock: vẫn chạy mà không tiến.
3. Starvation: một thread mãi không tới lượt.

## 1. Phát hiện deadlock bằng thread dump

API chuyển tiền không trả lời, CPU rảnh, log không có lỗi, thread pool cạn dần. Chạy `jstack <pid>`, nếu là deadlock thì có dòng "Found one Java-level deadlock", kèm từng thread đang chờ lock nào, ai giữ.

Muốn biết sớm thì cho một job gọi `ThreadMXBean.findDeadlockedThreads()` theo chu kỳ, khác `null` là cảnh báo.

## 2. Tránh deadlock bằng thứ tự khoá cố định

Thread 1 chuyển từ A sang B nên khoá A rồi xin B. Thread 2 chuyển ngược lại, khoá B rồi xin A. Không ai nhả. Sửa bằng cách luôn khoá tài khoản có id nhỏ trước, bất kể chiều chuyển:

```java
// Thread 1: lock(A) rồi lock(B); Thread 2: lock(B) rồi lock(A) → deadlock
Object first = a.id() < b.id() ? a : b, second = first == a ? b : a;
synchronized (first) { synchronized (second) { transfer(a, b); } }   // luôn cùng thứ tự
```

Giờ cả hai thread đều xin cùng một lock trước, nên một bên chờ bên kia làm xong. Khi không định được thứ tự, dùng `ReentrantLock.tryLock` có timeout: không lấy được lock thứ hai thì nhả lock đầu và thử lại.

## 3. Livelock và starvation

Hai thread cùng nhả, cùng thử lại một nhịp thì đụng nhau mãi. Đó là livelock: CPU vẫn chạy, việc không xong. Cho mỗi bên chờ ngẫu nhiên một lúc rồi thử lại là gỡ được.

Starvation thì lock vẫn được nhả đều, nhưng một thread luôn bị thread khác lấy trước. `new ReentrantLock(true)` cấp lock theo thứ tự chờ, đổi lại chậm hơn.

## Câu hỏi nối tiếp

- **Bốn điều kiện để có deadlock?** Độc quyền, giữ và chờ, không cướp được, chờ vòng tròn. Phá một là hết.
- **Database có deadlock không?** Có. Nó tự huỷ một transaction, code phải thử lại.
- **Bẫy:** Đổi sang lock fair không gỡ được deadlock. Fair chỉ chia lock đã nhả, mà ở đây chẳng ai nhả.
