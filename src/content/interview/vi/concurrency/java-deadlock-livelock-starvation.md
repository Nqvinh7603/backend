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

**Deadlock** là các thread **chờ nhau vòng tròn**: mỗi thread giữ một lock mà thread kia cần. Phòng bằng **lấy lock theo thứ tự cố định** hoặc **`tryLock` có timeout**.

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

## 1. Ví dụ kinh điển và cách sửa?

Giống hai người gặp nhau ở cầu hẹp, ai cũng chờ người kia lùi. Quy ước "luôn nhường xe đi từ phía bắc" là hết kẹt.

```java
// Thread 1: lock(A) rồi lock(B); Thread 2: lock(B) rồi lock(A) → deadlock
Object first = a.id() < b.id() ? a : b, second = first == a ? b : a;
synchronized (first) { synchronized (second) { transfer(a, b); } }   // luôn cùng thứ tự
```

## 2. Phát hiện thế nào?

- `jstack <pid>`: JVM in "Found one Java-level deadlock".
- Giám sát bằng `ThreadMXBean.findDeadlockedThreads()`.
- Triệu chứng: request treo, CPU thấp, thread pool cạn.

## 3. Livelock và starvation khác gì?

| Vấn đề | Trông thế nào | Sửa |
|---|---|---|
| Deadlock | đứng im chờ nhau | thứ tự lock, `tryLock` |
| Livelock | vẫn chạy, cứ nhường nhau mãi | chờ ngẫu nhiên trước khi thử lại |
| Starvation | một thread mãi không tới lượt | lock công bằng (fair) |

## Câu hỏi nối tiếp

- **Bốn điều kiện để có deadlock?** Độc quyền, giữ và chờ, không cướp được, chờ vòng tròn; phá một cái là hết.
- **Database có deadlock không?** Có; DB tự phát hiện và huỷ một transaction, code phải thử lại.
- **Bẫy:** "Dùng lock fair là hết deadlock." Fair chỉ chống starvation; hai thread vẫn chờ nhau mãi.
