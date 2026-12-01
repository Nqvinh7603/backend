---
title: "CAS là gì? Các class Atomic hoạt động thế nào và khác volatile ở đâu?"
level: mid
access: free
order: 230
subtopic: shared-state
tags: [cas, atomic, lock-free]
posts: [race-condition-volatile-deadlock]
related: [java-race-condition, volatile-happens-before, synchronized-vs-reentrantlock]
quiz:
  question: "Field `volatile int count`; hai thread, mỗi thread gọi `count++` 1000 lần. Kết quả cuối cùng?"
  options:
    - "Luôn 2000, vì `volatile` cho mọi thread thấy giá trị mới nhất"
    - "Có thể nhỏ hơn 2000; cần `AtomicInteger.incrementAndGet()`"
    - "Luôn 2000, vì `count++` trên `int` là một lệnh CPU nguyên tử"
    - "Ném `ConcurrentModificationException` khi hai thread cùng ghi"
  answer: 1
  why: "`volatile` chỉ cho visibility; `count++` vẫn là đọc–cộng–ghi nên hai thread có thể làm mất lần tăng. Class Atomic dùng vòng CAS để cả bước đọc–sửa–ghi là nguyên tử."
---

## Trả lời ngắn

**CAS** (compare-and-swap) là **lệnh CPU nguyên tử**: "bằng giá trị mong đợi thì ghi giá trị mới, không thì báo thất bại". Class `Atomic*` = **field `volatile` + vòng CAS thử lại**, nên có visibility lẫn **read-modify-write nguyên tử** mà **không cần lock**.

```mermaid
flowchart TD
  R["Đọc giá trị hiện tại v"] --> N["Tính next = v + 1"]
  N --> C{"CAS: vẫn bằng v?"}
  C -->|"đúng"| W["Ghi next, xong"]
  C -->|"sai, thread khác đã ghi"| R
```

**3 ý phải nói:**

1. **`volatile`** chỉ cho visibility, **`count++` vẫn race**; `AtomicInteger.incrementAndGet()` thì nguyên tử.
2. Lock-free không luôn nhanh hơn: **tranh chấp cao** thì CAS thử lại nhiều, bộ đếm nên dùng **`LongAdder`**.
3. **ABA**: giá trị đổi A → B → A mà CAS không phát hiện; sửa bằng version (**`AtomicStampedReference`**).

## 1. `incrementAndGet` chạy thế nào bên trong?

```java
int prev, next;
do {
    prev = value;                        // đọc volatile
    next = prev + 1;
} while (!compareAndSet(prev, next));    // thất bại thì thử lại
```

## 2. Atomic khác `volatile` ở đâu?

| Tiêu chí | `volatile int` | `AtomicInteger` |
|---|---|---|
| Visibility | Có | Có |
| Đọc/ghi đơn lẻ | an toàn | an toàn |
| `count++` | **race** | `incrementAndGet()` nguyên tử |
| Cập nhật theo hàm | không | `updateAndGet`, `accumulateAndGet` |

Hàm truyền vào `updateAndGet` **phải không có side effect** vì có thể bị gọi nhiều lần.

## 3. Lock-free có luôn nhanh hơn?

- **Lock-free**: không thread nào bị park (đưa vào trạng thái ngủ).
- **Tranh chấp cao**: nhiều thread spin thử lại, tốn CPU; có thể tệ hơn một lock tốt.
- **Counter nóng**: `LongAdder` chia counter ra nhiều cell, cộng lại khi đọc; throughput tốt hơn hẳn.

## 4. ABA problem là gì?

1. Thread A đọc giá trị `A`.
2. Thread B đổi `A → B → A`.
3. CAS của thread A **vẫn thành công**, dù trạng thái đã đổi ở giữa.

- **Với số đếm**: vô hại.
- **Nguy hiểm**: cấu trúc lock-free dùng con trỏ (stack, queue) khi node bị tái sử dụng.
- **Xử lý**: `AtomicStampedReference` (kèm version), hoặc tạo object bất biến mới mỗi lần.
- Trong Java, GC làm ABA hiếm hơn C/C++ vì node không bị giải phóng khi còn tham chiếu.

## Câu hỏi nối tiếp

- **Optimistic locking trong DB có liên quan CAS không?** Cùng ý tưởng: `UPDATE ... WHERE version = ?`, thất bại thì thử lại.
- **Khi nào không dùng Atomic?** Cập nhật nhiều biến cùng nhau theo một bất biến: dùng lock, hoặc gói vào object bất biến trong `AtomicReference`.
- **Bẫy:** "Lock-free luôn nhanh hơn lock." Dưới tranh chấp cao, vòng CAS có thể tệ hơn một lock tốt.
