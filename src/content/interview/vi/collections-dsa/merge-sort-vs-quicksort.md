---
title: "Merge sort và quicksort hoạt động thế nào, khác nhau ở đâu?"
level: junior
access: pro
order: 220
subtopic: sorting-comparing
tags: [sorting, algorithms]
posts: [thuat-toan-co-ban-phan-2, thuat-toan-co-ban, bai-tap-de-quy-va-sap-xep]
related: [java-arrays-sort-timsort, external-sort-large-file, comparable-vs-comparator]
quiz:
  question: "Quicksort luôn chọn phần tử đầu làm pivot, chạy trên mảng đã sắp sẵn. Độ phức tạp là bao nhiêu?"
  options:
    - "O(n²), vì mỗi lần phân hoạch chỉ bớt được một phần tử"
    - "O(n), vì mảng đã sắp nên không cần đổi chỗ"
    - "O(n log n), vì quicksort luôn chia đôi mảng"
    - "O(log n), vì mỗi nửa chỉ cần kiểm tra một lần"
  answer: 0
  why: "Pivot luôn là phần tử nhỏ nhất nên một phía rỗng, phía kia n−1 phần tử, thành n tầng phân hoạch. Chia đôi chỉ xảy ra khi pivot gần trung vị; tránh bằng pivot ngẫu nhiên hoặc introsort."
  wrong:
    - "Không đổi chỗ thì mỗi lần phân hoạch vẫn phải so pivot với mọi phần tử còn lại, và có tới n lần như vậy."
    - "Chỉ chia đôi khi pivot gần trung vị. Ở đây pivot là phần tử nhỏ nhất, nên một phía rỗng, phía kia n−1 phần tử."
    - "Sort nào cũng phải xem mỗi phần tử ít nhất một lần, nên không thể dưới O(n)."
---

## Trả lời ngắn

Cả hai **chia để trị**. **Merge sort** chia đôi rồi trộn: **luôn O(n log n), ổn định**, tốn **thêm O(n) bộ nhớ**. **Quicksort** chia quanh pivot: **nhanh trung bình** nhưng **tệ nhất O(n²)**.

```mermaid
flowchart TD
  A["Mảng n phần tử"] -->|"Merge sort"| M1["Chia đôi<br/>sắp từng nửa"]
  M1 --> M2["Trộn hai nửa<br/>cần O(n) bộ nhớ"]
  A -->|"Quicksort"| Q1["Chọn pivot, phân hoạch<br/>nhỏ trái, lớn phải"]
  Q1 --> Q2["Đệ quy hai phía<br/>tại chỗ"]
```

**3 ý phải nói:**

1. Merge sort ổn định, quicksort không.
2. Quicksort sort tại chỗ, đọc bộ nhớ tốt.
3. Pivot ngẫu nhiên tránh O(n²).

## 1. Hai thuật toán khác nhau thế nào?

Giống chia bài: merge sort chia bộ bài làm đôi mãi rồi ghép hai xấp đã xếp; quicksort chọn một lá làm mốc, lá nhỏ hơn sang trái, lớn hơn sang phải.

| Tiêu chí | Merge sort | Quicksort |
|---|---|---|
| Tệ nhất | O(n log n) | O(n²) |
| Bộ nhớ phụ | O(n) | O(log n) |
| Ổn định | có | không |

## 2. Khi nào quicksort rơi vào O(n²)?

Khi pivot luôn là phần tử nhỏ nhất hoặc lớn nhất, ví dụ luôn chọn phần tử đầu trên mảng **đã sắp sẵn**: mỗi lần chỉ bớt một phần tử, thành n tầng.

## 3. Tránh worst case thế nào?

- Chọn pivot ngẫu nhiên hoặc trung vị của ba phần tử.
- Phân hoạch ba nhánh khi có nhiều phần tử trùng.
- **Introsort**: đệ quy quá sâu thì chuyển sang heapsort.

## Câu hỏi nối tiếp

- **Có sort nào nhanh hơn O(n log n)?** Sort dựa trên so sánh thì không; counting/radix sort với số nguyên thì có.
- **Java dùng cái nào?** `int[]` dùng dual-pivot quicksort, object dùng TimSort (biến thể merge sort).
- **Bẫy:** "Quicksort luôn O(n log n)." Đó là trung bình; pivot tệ cho O(n²).
