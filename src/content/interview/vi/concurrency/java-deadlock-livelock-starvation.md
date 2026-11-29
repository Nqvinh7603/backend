---
title: "Deadlock là gì, phát hiện và phòng tránh thế nào? Livelock, starvation khác gì?"
level: mid
access: free
order: 250
subtopic: shared-state
tags: [deadlock, lock, thread-dump]
posts: [race-condition-volatile-deadlock]
related: [synchronized-vs-reentrantlock, synchronized-how-it-works, thread-pool-sizing]
---

## Trả lời ngắn

**Deadlock** là khi các thread **chờ nhau vòng tròn**: mỗi thread giữ một lock mà thread kia cần, không ai chạy tiếp. Nó cần đủ **bốn điều kiện Coffman**; phòng bằng cách phá một điều kiện, phổ biến nhất là **lấy lock theo thứ tự cố định** hoặc **`tryLock` có timeout**. Phát hiện bằng **thread dump** (`jstack`), JVM tự báo "Found one Java-level deadlock".

## 1. Bốn điều kiện Coffman là gì?

- **Loại trừ lẫn nhau**: tài nguyên chỉ một thread giữ.
- **Giữ và chờ**: giữ lock này trong khi chờ lock khác.
- **Không thể giành lại**: không ai cướp lock của thread khác.
- **Chờ vòng tròn**: A chờ B, B chờ A.

## 2. Ví dụ kinh điển và cách sửa?

```java
// Chuyển tiền A→B và B→A cùng lúc: deadlock nếu khoá theo thứ tự tham số
void transfer(Account from, Account to, long amt) {
    Account first = from.id() < to.id() ? from : to;   // thứ tự cố định
    Account second = first == from ? to : from;
    synchronized (first) { synchronized (second) { move(from, to, amt); } }
}
```

Các cách phòng:
- **Thứ tự lock toàn cục** (theo id): phá chờ vòng tròn.
- **`tryLock(timeout)`**: thất bại thì nhả hết, thử lại có jitter (độ trễ ngẫu nhiên).
- **Giữ lock ngắn nhất**: không gọi I/O hay callback lạ khi đang giữ lock.
- **Giảm số lock**: cấu trúc concurrent hoặc một lock thô hơn.

## 3. Phát hiện thế nào?

- `jstack <pid>` hoặc `jcmd <pid> Thread.print`.
- Giám sát bằng `ThreadMXBean.findDeadlockedThreads()`.
- Cả `synchronized` và `ReentrantLock` đều được phát hiện.

## 4. Livelock và starvation khác gì?

| Hiện tượng | Thread có chạy không | Ví dụ | Sửa |
|---|---|---|---|
| Deadlock | bị block | chờ lock vòng tròn | thứ tự lock, `tryLock` |
| Livelock | vẫn chạy, không tiến triển | hai bên cùng `tryLock` thất bại, cùng lùi, cùng thử lại | backoff ngẫu nhiên |
| Starvation | một thread mãi không tới lượt | lock không fair, ưu tiên thấp | lock fair, giới hạn thời gian giữ |

## Tóm tắt

- Deadlock = chờ vòng tròn; cần đủ bốn điều kiện.
- Phòng: thứ tự lock cố định, `tryLock` có timeout.
- Phát hiện: thread dump, `findDeadlockedThreads`.
- Livelock chạy mà không tiến; starvation là một thread bị bỏ đói.

## Câu hỏi nối tiếp

- **Deadlock ngoài lock Java?** Thread-pool starvation deadlock: task chờ `Future` của task con trên cùng pool, pool đầy thì tất cả cùng chờ. Database cũng có deadlock giữa transaction, DB tự phát hiện và huỷ một bên.
- **Production bị treo, làm gì?** Lấy 2–3 thread dump cách nhau vài giây, xem thread nào đứng yên ở cùng chỗ.
- **Bẫy:** "Deadlock làm CPU tăng cao." Thread bị block nên CPU thường thấp; CPU cao kèm không tiến triển gợi ý livelock.
