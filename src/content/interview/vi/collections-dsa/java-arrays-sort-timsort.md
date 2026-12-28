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

`int[]` dùng dual-pivot quicksort. Object dùng TimSort vì cần sort ổn định: các phần tử bằng nhau giữ nguyên thứ tự cũ.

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

## 1. Sort ổn định giữ thứ tự tên khi xếp tiếp theo phòng ban

Màn hình nhân viên đang xếp theo tên, người dùng bấm thêm cột phòng ban. An và Bình cùng phòng IT nên comparator thứ hai coi là bằng nhau. Sort ổn định vẫn giữ An trước Bình.

```java
employees.sort(Comparator.comparing(Employee::name));
employees.sort(Comparator.comparing(Employee::dept));   // trong mỗi phòng, tên vẫn theo A–Z
```

Với `int[]`, hai số 5 đổi chỗ cho nhau thì mảng vẫn y như cũ. Không cần ổn định nên JDK chọn quicksort, nhanh và tốn ít bộ nhớ phụ.

## 2. TimSort tận dụng các đoạn đã sắp sẵn

TimSort quét mảng từ trái sang, tìm các run, tức đoạn đã tăng dần sẵn; đoạn giảm dần thì nó đảo ngược lại. Run nào quá ngắn được kéo dài bằng binary insertion sort, rồi các run được merge với nhau.

Mảng 1.000 phần tử đã đúng thứ tự chỉ có một run, nên TimSort so 999 cặp liền kề rồi dừng. Dữ liệu gần đúng thứ tự cũng gần O(n), xấu nhất là O(n log n).

## 3. Tránh `Arrays.parallelSort` trong web service

`parallelSort` chia mảng lớn cho các thread của `ForkJoinPool.commonPool()`. Pool này dùng chung cho cả JVM, kể cả parallel stream, nên nhiều request cùng sort sẽ tranh nhau CPU. Nó hợp với batch job chạy riêng.

## Câu hỏi nối tiếp

- **`Collections.sort(list)` dùng gì?** Gọi `list.sort`, dùng TimSort; `ArrayList` sort ngay trên mảng của nó, list khác thì chép ra mảng trước.
- **Worst case quicksort có là O(n²) không?** Quicksort thuần thì có; `Arrays.sort` của JDK hiện nay chuyển sang heap sort khi đệ quy quá sâu nên vẫn O(n log n).
- **Bẫy:** Đổi `Integer[]` sang `int[]` là đổi luôn thuật toán, và `int[]` không nhận `Comparator` để sort giảm dần.
