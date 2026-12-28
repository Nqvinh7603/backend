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

Cả hai đều chia để trị. Merge sort chia đôi rồi trộn, luôn O(n log n) nhưng tốn thêm O(n) bộ nhớ. Quicksort chia quanh pivot, trung bình rất nhanh, tệ nhất O(n²).

```mermaid
flowchart TD
  A["Mảng n phần tử"] -->|"Merge sort"| M1["Chia đôi<br/>sắp từng nửa"]
  M1 --> M2["Trộn hai nửa<br/>cần O(n) bộ nhớ"]
  A -->|"Quicksort"| Q1["Chọn pivot, phân hoạch<br/>nhỏ trái, lớn phải"]
  Q1 --> Q2["Đệ quy hai phía<br/>tại chỗ"]
```

**3 ý phải nói:**

1. Merge sort ổn định, quicksort không.
2. Quicksort sắp tại chỗ.
3. Pivot ngẫu nhiên giúp tránh O(n²).

## 1. Cách merge sort và quicksort sắp một mảng

Với `[5, 2, 8, 1]`, merge sort sắp từng nửa thành `[2, 5]` và `[1, 8]`. Bước trộn so hai phần tử đầu của hai nửa, bỏ cái nhỏ hơn vào mảng phụ, cứ thế ra `[1, 2, 5, 8]`. Mảng phụ đó tốn O(n) bộ nhớ.

Quicksort lấy 5 làm pivot rồi dồn 2 và 1 sang trái, 8 sang phải. Sau đó nó sắp tiếp hai phía ngay trên mảng gốc, chỉ tốn stack đệ quy, trung bình O(log n).

## 2. Trường hợp O(n²) của quicksort

Lấy phần tử đầu làm pivot trên mảng tăng sẵn 1.000 phần tử thì pivot luôn nhỏ nhất, mỗi vòng chỉ bớt được một phần tử. Số phép so là 999 + 998 + … + 1 = 499.500, còn merge sort chưa tới 10.000.

Pivot ngẫu nhiên hoặc trung vị của ba phần tử thì hiếm khi vậy. Nhiều số trùng thì phân hoạch ba nhánh. Introsort thấy đệ quy sâu quá thì đổi sang heapsort.

## 3. Khi nào cần sort ổn định

Đơn hàng đã xếp theo ngày, giờ xếp theo khách. Sort ổn định giữ nguyên thứ tự ngày trong từng khách, quicksort có thể xáo mất. Vì vậy Java sắp object bằng TimSort, một biến thể của merge sort. Trong `int[]` hai số 5 như nhau, nên Java dùng dual-pivot quicksort.

## Câu hỏi nối tiếp

- **Có sort nào nhanh hơn O(n log n) không?** Sort bằng so sánh thì không; counting, radix sort trên số nguyên thì có thể.
- **Sao quicksort thường nhanh hơn?** Nó quét mảng liền mạch, hợp CPU cache.
- **Bẫy:** Nói quicksort luôn O(n log n) là quên trường hợp pivot tệ.
