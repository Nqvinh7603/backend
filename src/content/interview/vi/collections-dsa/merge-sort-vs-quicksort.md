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

Cả hai là chia để trị. Merge sort chia đôi, sắp hai nửa rồi trộn: luôn O(n log n), ổn định, nhưng cần O(n) bộ nhớ phụ. Quicksort chọn pivot, phân hoạch phần nhỏ hơn sang trái, lớn hơn sang phải rồi đệ quy: trung bình O(n log n), sắp tại chỗ, nhanh trong thực tế nhờ cache tốt, nhưng worst case O(n²) và không ổn định.

## Giải thích sâu

| | Merge sort | Quicksort |
|---|---|---|
| Thời gian | O(n log n) mọi case | TB O(n log n), worst O(n²) |
| Bộ nhớ phụ | O(n) | O(log n) stack |
| Ổn định | có | không |
| Công việc chính | khi trộn | khi phân hoạch |
| Hợp với | linked list, dữ liệu ngoài RAM, object | mảng nguyên thuỷ trong RAM |

### Khi nào quicksort rơi vào O(n²)

Khi pivot luôn là phần tử nhỏ nhất/lớn nhất, mỗi lần chỉ bớt một phần tử: n + (n−1) + … = O(n²). Xảy ra với pivot là phần tử đầu/cuối trên mảng **đã sắp xếp**, hoặc mảng nhiều phần tử trùng với phân hoạch hai nhánh.

### Tránh worst case

- Pivot ngẫu nhiên hoặc median-of-three.
- Phân hoạch ba nhánh (nhỏ hơn / bằng / lớn hơn) cho dữ liệu nhiều trùng.
- Introsort: theo dõi độ sâu đệ quy, vượt ~2 log n thì chuyển sang heap sort (C++ `std::sort` làm vậy).
- Đệ quy vào nửa nhỏ trước, lặp với nửa lớn, để stack O(log n).

### Giới hạn dưới

Sort dựa trên so sánh cần ít nhất Ω(n log n) phép so sánh (cây quyết định có n! lá, cao ít nhất log₂ n!). Counting sort / radix sort vượt qua được vì không so sánh mà dùng giá trị làm chỉ số: O(n + k), chỉ hợp khi khoảng giá trị k nhỏ, ví dụ tuổi, điểm 0–100.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói được Java dùng gì: dual-pivot quicksort cho mảng nguyên thuỷ, TimSort (merge sort biến thể) cho object.
- Hỏi tiếp: sắp file lớn hơn RAM? External merge sort.
- **Hiểu lầm thường gặp:** quicksort luôn nhanh nhất. Nó nhanh trung bình, nhưng với đầu vào do người dùng kiểm soát mà pivot cố định thì có thể bị tấn công đẩy về O(n²).
