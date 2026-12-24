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

**CAS** (compare-and-swap) là **lệnh CPU nguyên tử**: "còn đúng giá trị cũ thì ghi giá trị mới, không thì báo thất bại". Class **`Atomic*`** dùng CAS thử lại để tăng, giảm **không cần lock**.

```mermaid
flowchart TD
  R["Đọc giá trị hiện tại v"] --> N["Tính next = v + 1"]
  N --> C{"CAS: vẫn bằng v?"}
  C -->|"đúng"| W["Ghi next, xong"]
  C -->|"sai, thread khác đã ghi"| R
```

**3 ý phải nói:**

1. `volatile` không làm `count++` an toàn.
2. Contention cao thì dùng `LongAdder`.
3. ABA: giá trị đổi rồi đổi về.

## 1. `incrementAndGet` chạy thế nào?

Giống sửa bảng trắng chung: đọc số hiện tại, cộng một, chỉ ghi nếu chưa ai sửa trong lúc bạn tính; ai đã sửa thì đọc lại và thử lần nữa.

```java
AtomicInteger count = new AtomicInteger();
count.incrementAndGet();                  // nguyên tử, không lock
volatile int raw; raw++;                  // vẫn race: đọc–cộng–ghi ba bước
```

## 2. Atomic khác `volatile` ở đâu?

| | `volatile` | `AtomicInteger` |
|---|---|---|
| Thấy giá trị mới | có | có |
| Đọc–sửa–ghi nguyên tử | không | có |

## 3. ABA problem là gì?

Giá trị đổi A → B → A trong lúc bạn tính; CAS thấy vẫn là A nên tưởng không ai sửa. Sửa bằng kèm version: `AtomicStampedReference`.

## Câu hỏi nối tiếp

- **Lock-free có luôn nhanh hơn?** Không, contention cao thì CAS thử lại rất nhiều lần.
- **`LongAdder` khác gì?** Chia counter thành nhiều ô cho từng thread, cộng lại khi đọc.
- **Bẫy:** "Đánh dấu `volatile` là `count++` an toàn." `volatile` chỉ cho thấy giá trị mới, hai thread vẫn có thể mất lần tăng.
