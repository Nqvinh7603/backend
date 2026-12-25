---
title: "Vì sao Arrays.sort dùng thuật toán khác nhau cho int[] và Object[], và TimSort hoạt động thế nào?"
level: mid
access: pro
order: 240
subtopic: sorting-comparing
tier: extended
tags: [sorting, jdk, timsort]
posts: [thuat-toan-co-ban-phan-2, bai-tap-de-quy-va-sap-xep, thuat-toan-co-ban]
related: [merge-sort-vs-quicksort, comparator-contract-pitfalls]
quiz:
  question: "Vì sao `Arrays.sort(int[])` dùng dual-pivot quicksort còn `Arrays.sort(Object[])` dùng TimSort?"
  options:
    - "Object cần sort ổn định; hai `int` bằng nhau thì không phân biệt được"
    - "Quicksort không sort được object vì object không có `compareTo`"
    - "TimSort chỉ chạy được trên object vì cần đệ quy"
    - "Mảng `int` luôn nhỏ nên không cần O(n log n) worst case"
  answer: 0
  why: "Hai object bằng nhau theo comparator vẫn có thể khác nhau, nên giữ thứ tự ban đầu (ổn định) có ý nghĩa; với `int` thì không. TimSort ổn định, quicksort thì không."
  wrong:
    - "Quicksort sort object được, chỉ cần `Comparable` hoặc `Comparator`. Lý do tránh nó là nó không ổn định."
    - "TimSort chạy được trên mọi kiểu so sánh được, kể cả `int`. Chỉ là với `int`, tính ổn định không đem lại gì."
    - "Mảng `int` có thể chứa hàng trăm triệu phần tử. Lý do là tốc độ và không cần ổn định, không phải kích thước."
---

## Trả lời ngắn

**`int[]`** dùng **dual-pivot quicksort**. **Object** dùng **TimSort** vì cần **ổn định**: phần tử bằng nhau giữ nguyên thứ tự cũ.

```mermaid
flowchart TD
  S["Arrays.sort / List.sort"] --> T{"Kiểu phần tử?"}
  T -->|"int[], long[]..."| Q["Dual-pivot quicksort<br/>tại chỗ"]
  T -->|"Object[], List"| R["TimSort: tìm run"]
  R --> I["Run ngắn: binary<br/>insertion sort"]
  I --> M["Merge cân bằng<br/>+ galloping"]
```

**3 ý phải nói:**

1. Hai số `int` bằng nhau không phân biệt được.
2. TimSort O(n log n), gần O(n) với dữ liệu gần sắp.
3. `parallelSort` dùng chung common pool.

## 1. Vì sao cần ổn định với object?

Giống danh sách nhân viên đã xếp theo tên, giờ xếp tiếp theo phòng ban: sort ổn định giữ tên vẫn theo thứ tự trong mỗi phòng.

```java
employees.sort(Comparator.comparing(Employee::name));
employees.sort(Comparator.comparing(Employee::dept));   // trong mỗi phòng, tên vẫn theo A–Z
```

Với `int`, hai số 5 giống hệt nhau, đổi chỗ không ai biết, nên dùng quicksort nhanh hơn.

## 2. TimSort chạy thế nào?

- Tìm các **run** (đoạn đã sắp sẵn) trong dữ liệu.
- Run ngắn thì kéo dài bằng **insertion sort**.
- **Merge** các run lại; dữ liệu gần sắp thì gần như chỉ còn một lần duyệt, O(n).

## 3. Có nên `parallelSort` trong web service?

Thường không: nó dùng chung `ForkJoinPool.commonPool()` với stream song song khác, nhiều request cùng lúc sẽ tranh nhau CPU.

## Câu hỏi nối tiếp

- **`Collections.sort(list)` dùng gì?** Gọi `list.sort`, dùng TimSort; `ArrayList` sort ngay trên mảng của nó, list khác thì chép ra mảng trước.
- **Worst case quicksort có là O(n²) không?** Quicksort thuần thì có; `Arrays.sort` của JDK hiện nay chuyển sang heap sort khi đệ quy quá sâu nên vẫn O(n log n).
- **Bẫy:** "Java dùng cùng một thuật toán cho mọi mảng." Primitive và object dùng hai thuật toán khác nhau.
