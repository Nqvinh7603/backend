---
title: "Race condition là gì? Sửa count++ trên biến dùng chung thế nào?"
level: junior
access: pro
order: 210
subtopic: shared-state
tags: [race-condition, atomic, distributed-lock]
posts: [race-condition-volatile-deadlock, toan-tu-va-re-nhanh-java, mang-va-chuoi-java]
related: [synchronized-how-it-works, java-cas-atomic-classes, volatile-happens-before]
quiz:
  question: "Service chạy 3 instance; mỗi instance dùng `synchronized` quanh đoạn kiểm tra tồn kho rồi trừ kho, nhưng vẫn bán quá số lượng. Sửa đúng là gì?"
  options:
    - "Thay `synchronized` bằng `ReentrantLock` với fair=true"
    - "Đổi biến tồn kho trong service sang `AtomicInteger`"
    - "Đánh dấu field tồn kho là `volatile` để mọi instance thấy"
    - "Trừ kho nguyên tử ở DB bằng `UPDATE ... WHERE stock >= qty`"
  answer: 3
  why: "Lock và Atomic chỉ có tác dụng trong một JVM, còn ba instance là ba bộ nhớ riêng. Phải để DB làm nguyên tử bằng điều kiện trong `UPDATE`, rồi kiểm số dòng bị ảnh hưởng."
  wrong:
    - "`ReentrantLock` vẫn là lock trong một JVM, fair chỉ đổi thứ tự chờ. Ba instance là ba lock riêng."
    - "Mỗi instance có một `AtomicInteger` riêng trong bộ nhớ của nó, còn tồn kho thật nằm ở DB."
    - "`volatile` là chuyện giữa các thread trong một JVM. Ba instance là ba process, không chung field nào."
---

## Trả lời ngắn

Race condition là khi kết quả tuỳ vào thread nào chạy trước. `count++` gồm đọc, cộng, ghi, nên hai thread cùng đọc 5 thì cùng ghi 6.

```mermaid
flowchart TD
  M["count = 5"] --> A["Thread 1 đọc 5"]
  M --> B["Thread 2 đọc 5"]
  A -->|"cộng 1, ghi"| R["count = 6<br/>mất một lần tăng"]
  B -->|"cộng 1, ghi"| R
```

**3 ý phải nói:**

1. Hai dạng: đọc–sửa–ghi và kiểm-rồi-làm.
2. Một JVM: Atomic hoặc lock.
3. Nhiều instance: nguyên tử ở database.

## 1. Vì sao `count++` bị race condition

`count` đang là 5. Thread 1 đọc 5, chưa kịp ghi thì thread 2 cũng đọc 5. Cả hai cộng 1 rồi ghi 6, thế là mất một lần tăng. Đổi `count` sang `AtomicInteger` rồi gọi `incrementAndGet()` thì ba bước thành một.

Dạng thứ hai là kiểm rồi mới làm: `if (!map.containsKey(k)) map.put(k, v)`. Kiểm xong, chưa kịp `put` thì thread khác đã `put` trước. Với `ConcurrentHashMap`, gọi `putIfAbsent` để gộp hai bước.

## 2. Kiểm tra và trừ kho trong một bước nguyên tử

Kho còn 1, hai thread cùng gọi `get()` và cùng thấy lớn hơn 0, rồi cùng trừ. Kho thành -1. Từng lời gọi thì an toàn, khoảng hở nằm giữa hai lời gọi.

```java
if (stock.get() > 0) stock.decrementAndGet();   // race giữa get và decrement
stock.updateAndGet(s -> s > 0 ? s - 1 : s);     // một bước nguyên tử
```

## 3. Nhiều instance: trừ kho nguyên tử ở database

Mỗi instance là một JVM có bộ nhớ riêng, nên `synchronized` ở máy này không cản được máy kia. Chỗ chung duy nhất là database, vậy để database vừa kiểm vừa trừ trong một câu:

```sql
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0;
-- số dòng bị ảnh hưởng = 0 nghĩa là hết hàng
```

## Câu hỏi nối tiếp

- **Phát hiện race thế nào?** Đọc code tìm chỗ kiểm-rồi-làm, chạy test song song nhiều lần, hoặc dùng jcstress. Test xanh chưa chứng minh được là hết race.
- **Nhiều biến phải đổi cùng lúc?** Dùng `synchronized` hoặc lock bao cả nhóm.
- **Bẫy:** Trả lời `synchronized` cho bài trừ kho rồi dừng ở đó. Chạy hai instance là bán quá số lượng ngay.
