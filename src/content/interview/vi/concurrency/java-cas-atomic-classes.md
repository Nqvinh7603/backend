---
title: "CAS là gì? Các class Atomic hoạt động thế nào và khác volatile ở đâu?"
level: mid
access: free
order: 70
tags: [cas, atomic, lock-free]
posts: [race-condition-volatile-deadlock]
related: [java-race-condition, volatile-happens-before, synchronized-vs-reentrantlock]
---

## Trả lời ngắn

CAS (compare-and-swap) là lệnh CPU nguyên tử: "nếu giá trị hiện tại bằng giá trị tôi mong đợi thì ghi giá trị mới, không thì báo thất bại". Các class `AtomicInteger`, `AtomicReference`… dựa trên field `volatile` cộng với CAS trong vòng lặp thử lại, nên vừa có visibility của `volatile` vừa có thao tác read-modify-write nguyên tử mà không cần lock.

## Giải thích sâu

```java
// incrementAndGet về bản chất
int prev, next;
do {
  prev = value;            // đọc volatile
  next = prev + 1;
} while (!compareAndSet(prev, next)); // thất bại thì thử lại
```

- `volatile int` chỉ bảo đảm đọc/ghi đơn lẻ được nhìn thấy; `count++` trên nó vẫn race. Atomic thêm `incrementAndGet`, `updateAndGet`, `accumulateAndGet`.
- **Lock-free** nghĩa là không thread nào bị park; nhưng khi tranh chấp cao, nhiều thread spin thử lại tốn CPU. Lúc đó `LongAdder` (chia counter ra nhiều cell, cộng lại khi đọc) cho throughput tốt hơn hẳn.
- Hàm truyền vào `updateAndGet` phải không có side effect vì có thể bị gọi nhiều lần.

**ABA problem**: thread A đọc giá trị `A`, thread B đổi `A → B → A`, CAS của thread A vẫn thành công dù trạng thái đã thay đổi ở giữa. Với số đếm thì vô hại. Nó nguy hiểm với cấu trúc dữ liệu lock-free dùng con trỏ (stack, queue) khi node bị tái sử dụng. Cách xử lý: `AtomicStampedReference` (kèm version) hoặc dùng object bất biến mới mỗi lần thay vì tái sử dụng. Trong Java, GC làm ABA hiếm hơn C/C++ vì node không bị giải phóng khi còn tham chiếu.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Optimistic locking trong DB có liên quan CAS không?" → cùng ý tưởng: `UPDATE ... WHERE version = ?`, thất bại thì thử lại.
- Khi nào không dùng atomic: cần cập nhật nhiều biến cùng nhau theo một bất biến → dùng lock hoặc gói vào một object bất biến trong `AtomicReference`.
- **Hiểu lầm thường gặp:** lock-free luôn nhanh hơn lock. Dưới tranh chấp cao, vòng CAS có thể tệ hơn một lock tốt.
