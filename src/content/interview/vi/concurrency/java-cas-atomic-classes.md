---
title: "CAS là gì? Các class Atomic hoạt động thế nào và khác volatile ở đâu?"
level: mid
access: pro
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
  wrong:
    - "Thấy giá trị mới nhất chưa đủ: hai thread cùng đọc 5 thì cùng ghi 6, mất một lần tăng."
    - "`count++` trên field là ba bước đọc, cộng, ghi. Thread khác chen vào giữa các bước được."
    - "Exception đó đến từ việc sửa collection lúc đang duyệt. Ghi đè field thì mất lần tăng trong im lặng, không ném gì."
---

## Trả lời ngắn

CAS (compare-and-swap) là lệnh CPU nguyên tử: còn đúng giá trị cũ thì ghi giá trị mới, không thì báo thất bại. Class `Atomic*` dựa vào nó để cập nhật không cần lock.

```mermaid
flowchart TD
  R["Đọc giá trị hiện tại v"] --> N["Tính next = v + 1"]
  N --> C{"CAS: vẫn bằng v?"}
  C -->|"đúng"| W["Ghi next, xong"]
  C -->|"sai, thread khác đã ghi"| R
```

**3 ý phải nói:**

1. `volatile` không làm `count++` an toàn.
2. Nhiều thread tranh nhau thì dùng `LongAdder`.
3. ABA: giá trị đổi rồi đổi về.

## 1. `AtomicInteger` tăng giá trị bằng CAS

`incrementAndGet()` đọc được 5, tính ra 6, rồi nhờ CPU ghi 6 với điều kiện ô nhớ vẫn là 5. Thread khác vừa ghi 6 trước thì CAS thất bại. Nó đọc lại, được 6, thử ghi 7. Không mất lần tăng nào, cũng không ai phải chờ khoá.

```java
AtomicInteger count = new AtomicInteger();
count.incrementAndGet();                  // nguyên tử, không lock

volatile int raw;                         // field
raw++;                                    // vẫn race: đọc, cộng, ghi là ba bước
```

## 2. Khi nào dùng `volatile`, khi nào dùng Atomic

`raw++` ở trên đọc được giá trị mới nhất thật, nhưng hai thread cùng đọc 5 thì cùng ghi 6.

Một cờ `running` do một thread bật tắt, các thread khác chỉ đọc, thì `volatile` là đủ. Giá trị mới tính từ giá trị cũ thì dùng `Atomic*`. Nó có luôn phần nhìn thấy của `volatile`.

## 3. Vấn đề ABA và `AtomicStampedReference`

CAS chỉ so giá trị. Thread 1 đọc được A rồi bị tạm dừng, trong lúc đó thread 2 đổi A thành B rồi đổi lại A. Thread 1 chạy tiếp, CAS vẫn thành công.

Bộ đếm thì chẳng sao. Stack hay list không lock dùng lại node cũ thì có thể nối nhầm. Khi đó dùng `AtomicStampedReference`, nó so thêm một số phiên bản tăng sau mỗi lần sửa.

## Câu hỏi nối tiếp

- **Không lock có luôn nhanh hơn không?** Không. Nhiều thread cùng ghi một biến thì CAS thất bại liên tục, tốn CPU.
- **`LongAdder` khác gì?** Nó chia bộ đếm thành nhiều ô cho các thread ghi, lúc đọc mới cộng lại. Hợp để đếm metric.
- **Bẫy:** Hai biến `AtomicInteger` cập nhật nối nhau vẫn có lúc lệch nhau. CAS chỉ bảo vệ một biến, cần khớp cả hai thì dùng lock.
