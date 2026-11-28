---
title: "Merge sort và quicksort hoạt động thế nào, khác nhau ở đâu?"
level: junior
access: free
order: 100
tags: [sorting, algorithms]
posts: [thuat-toan-co-ban-phan-2]
related: [stable-sort, java-arrays-sort-timsort, external-sort-large-file]
---

## Trả lời ngắn

Cả hai là **chia để trị** (divide and conquer). **Merge sort** chia đôi, sắp hai nửa rồi trộn: **luôn O(n log n), ổn định**, nhưng cần **O(n) bộ nhớ phụ**. **Quicksort** chọn pivot, đưa phần nhỏ hơn sang trái, lớn hơn sang phải rồi đệ quy: **trung bình O(n log n), sắp tại chỗ, nhanh nhờ cache tốt**, nhưng **worst case O(n²) và không ổn định**.

## 1. Hai thuật toán khác nhau thế nào?

| Tiêu chí | Merge sort | Quicksort |
|---|---|---|
| Thời gian | O(n log n) mọi case | trung bình O(n log n), worst O(n²) |
| Bộ nhớ phụ | O(n) | O(log n) stack |
| Ổn định | có | không |
| Công việc chính | lúc trộn | lúc phân hoạch |
| Hợp với | linked list, dữ liệu ngoài RAM, object | mảng nguyên thuỷ trong RAM |

## 2. Khi nào quicksort rơi vào O(n²)?

Pivot luôn là phần tử nhỏ nhất/lớn nhất, mỗi lần chỉ bớt một phần tử: n + (n−1) + … = O(n²).

- Pivot là phần tử đầu/cuối trên mảng **đã sắp xếp**.
- Mảng **nhiều phần tử trùng** với phân hoạch hai nhánh.

## 3. Tránh worst case thế nào?

- **Pivot ngẫu nhiên** hoặc median-of-three.
- **Phân hoạch ba nhánh** (nhỏ hơn / bằng / lớn hơn) cho dữ liệu nhiều trùng.
- **Introsort**: đệ quy sâu quá ~2 log n thì chuyển sang heap sort (C++ `std::sort` làm vậy).
- **Đệ quy nửa nhỏ trước**, lặp với nửa lớn, để stack O(log n).

## 4. Có sort nào nhanh hơn O(n log n)?

- Sort **dựa trên so sánh** cần ít nhất **Ω(n log n)** phép so sánh: cây quyết định có n! lá, cao ít nhất log₂ n!.
- **Counting sort / radix sort** vượt qua được vì dùng giá trị làm chỉ số, không so sánh: O(n + k), chỉ hợp khi khoảng giá trị k nhỏ (tuổi, điểm 0–100).

## Tóm tắt

- Merge sort: luôn O(n log n), ổn định, tốn O(n) bộ nhớ.
- Quicksort: tại chỗ, nhanh trung bình, worst O(n²), không ổn định.
- Tránh worst case: pivot ngẫu nhiên, ba nhánh, introsort.
- Sort so sánh không nhanh hơn Ω(n log n); counting/radix sort thì có thể.

## Câu hỏi nối tiếp

- **Java dùng gì?** Dual-pivot quicksort cho mảng nguyên thuỷ, TimSort (biến thể merge sort) cho object.
- **Sắp file lớn hơn RAM?** External merge sort.
- **Bẫy:** "Quicksort luôn nhanh nhất." Nhanh trung bình, nhưng với đầu vào người dùng kiểm soát mà pivot cố định thì có thể bị tấn công đẩy về O(n²).
