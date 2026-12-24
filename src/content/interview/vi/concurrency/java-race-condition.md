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

**Race condition** là khi **kết quả phụ thuộc vào thứ tự xen kẽ** của các thread cùng đọc ghi một dữ liệu. **`count++` là ba bước** đọc–cộng–ghi, nên hai thread có thể cùng ghi 6.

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

## 1. Hai dạng race hay gặp?

Giống hai người cùng xem kho còn 1 cái, cùng bán, kho thành -1.

- **Đọc–sửa–ghi**: `count++`.
- **Kiểm-rồi-làm**: `if (!map.containsKey(k)) map.put(k, v)`; giữa hai bước, thread khác chen vào.

## 2. Ghép hai thao tác Atomic có an toàn không?

Không. Từng lời gọi an toàn, nhưng khoảng giữa hai lời gọi vẫn bị chen.

```java
if (stock.get() > 0) stock.decrementAndGet();   // race giữa get và decrement
stock.updateAndGet(s -> s > 0 ? s - 1 : s);     // một bước nguyên tử
```

## 3. Chạy nhiều instance thì sao?

`synchronized` và Atomic chỉ có tác dụng trong một JVM. Ba instance là ba bộ nhớ riêng, nên phải để database làm nguyên tử.

```sql
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0;
-- số dòng bị ảnh hưởng = 0 nghĩa là hết hàng
```

## Câu hỏi nối tiếp

- **Phát hiện race thế nào?** Test chạy song song nhiều lần, công cụ như jcstress; review code tìm kiểm-rồi-làm.
- **Nhiều biến phải đổi cùng lúc?** Dùng `synchronized` hoặc lock bao cả nhóm.
- **Bẫy:** "Có `synchronized` là an toàn khi scale nhiều instance." Lock trong JVM không chặn được instance khác.
