---
title: "Deadlock là gì, phát hiện và phòng tránh thế nào? Livelock, starvation khác gì?"
level: mid
access: free
order: 80
tags: [deadlock, lock, thread-dump]
posts: [race-condition-volatile-deadlock]
related: [synchronized-vs-reentrantlock, synchronized-how-it-works, thread-pool-sizing]
---

## Trả lời ngắn

Deadlock là khi các thread chờ nhau vòng tròn, mỗi thread giữ một lock mà thread kia cần, nên không ai chạy tiếp. Nó cần đủ bốn điều kiện Coffman: loại trừ lẫn nhau, giữ và chờ, không thể giành lại, chờ vòng tròn. Phòng bằng cách phá một điều kiện, phổ biến nhất là lấy lock theo thứ tự cố định hoặc dùng `tryLock` có timeout. Phát hiện bằng thread dump (`jstack`), JVM tự báo "Found one Java-level deadlock".

## Giải thích sâu

```java
// Chuyển tiền A→B và B→A cùng lúc: deadlock
void transfer(Account from, Account to, long amt) {
  Account first = from.id() < to.id() ? from : to;   // thứ tự cố định
  Account second = first == from ? to : from;
  synchronized (first) { synchronized (second) { move(from, to, amt); } }
}
```

Cách phòng:
- **Thứ tự lock toàn cục** (theo id) để không có chờ vòng tròn.
- **`tryLock(timeout)`**, thất bại thì nhả hết và thử lại có jitter.
- Giữ lock trong vùng ngắn nhất, không gọi I/O hay callback lạ khi đang giữ lock.
- Giảm số lock: dùng cấu trúc concurrent hoặc một lock thô hơn.

Phát hiện: `jstack <pid>` hoặc `jcmd <pid> Thread.print`; `ThreadMXBean.findDeadlockedThreads()` để giám sát. Lock `synchronized` và `ReentrantLock` đều được phát hiện.

**Livelock**: các thread vẫn chạy nhưng liên tục nhường nhau nên không tiến triển (hai bên cùng `tryLock` thất bại, cùng lùi, cùng thử lại đúng lúc). Sửa bằng backoff ngẫu nhiên. **Starvation**: một thread mãi không được tài nguyên vì thread khác luôn giành trước (lock không fair, ưu tiên thấp).

Deadlock còn xảy ra ở mức pool: task trong pool chờ `Future` của task con cũng chạy trên pool đó, khi pool đầy thì tất cả cùng chờ. Database cũng có deadlock giữa transaction, DB tự phát hiện và huỷ một bên.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: kể thread-pool starvation deadlock và deadlock trong DB, không chỉ lock Java.
- Hỏi tiếp: "Production bị treo, làm gì?" → lấy 2–3 thread dump cách nhau vài giây, so xem thread nào đứng yên ở cùng chỗ.
- **Hiểu lầm thường gặp:** deadlock làm CPU tăng cao. Thực tế các thread bị block nên CPU thường thấp; CPU cao kèm không tiến triển gợi ý livelock.
