---
title: "Merge sort và quicksort hoạt động thế nào, khác nhau ở đâu?"
level: junior
access: free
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
---

## Trả lời ngắn

Cả hai là **chia để trị**. **Merge sort** chia đôi rồi trộn: **luôn O(n log n), ổn định**, tốn **O(n) bộ nhớ phụ**. **Quicksort** phân hoạch quanh pivot: **tại chỗ, nhanh trung bình**, nhưng **worst O(n²), không ổn định**.

```mermaid
flowchart TD
  A["Mảng n phần tử"] -->|"Merge sort"| M1["Chia đôi<br/>sắp từng nửa"]
  M1 --> M2["Trộn hai nửa<br/>cần O(n) bộ nhớ"]
  A -->|"Quicksort"| Q1["Chọn pivot, phân hoạch<br/>nhỏ trái, lớn phải"]
  Q1 --> Q2["Đệ quy hai phía<br/>tại chỗ"]
```

**3 ý phải nói:**

1. **Merge sort**: luôn **O(n log n)**, **ổn định**, tốn **O(n)** bộ nhớ phụ; công việc chính nằm ở lúc trộn.
2. **Quicksort**: **tại chỗ**, nhanh trung bình nhờ cache tốt, worst **O(n²)**; tránh bằng pivot ngẫu nhiên, phân hoạch ba nhánh, **introsort**.
3. Sort dựa trên so sánh không nhanh hơn **Ω(n log n)**; **counting/radix sort** thì có thể.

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

## Câu hỏi nối tiếp

- **Java dùng gì?** Dual-pivot quicksort cho mảng nguyên thuỷ, TimSort (biến thể merge sort) cho object.
- **Sắp file lớn hơn RAM?** External merge sort.
- **Sort ổn định (stable) là gì, khi nào quan trọng?** Phần tử có khoá bằng nhau giữ thứ tự cũ; quan trọng khi sắp nhiều lượt theo nhiều tiêu chí hoặc thứ tự cũ có nghĩa (thời gian tạo).
- **Bẫy:** "Quicksort luôn nhanh nhất." Nhanh trung bình, nhưng với đầu vào người dùng kiểm soát mà pivot cố định thì có thể bị tấn công đẩy về O(n²).

::::deep[Sort ổn định: ví dụ, và cái nào ổn định trong Java]
Đơn hàng đã sắp theo thời gian tạo, giờ sắp tiếp theo `status`:

| Trước | Sau (stable) | Sau (không stable, có thể) |
|---|---|---|
| (NEW, 09:00) | (DONE, 09:05) | (DONE, 09:10) |
| (DONE, 09:05) | (DONE, 09:10) | (DONE, 09:05) |
| (NEW, 09:07) | (NEW, 09:00) | (NEW, 09:07) |
| (DONE, 09:10) | (NEW, 09:07) | (NEW, 09:00) |

- **Ổn định**: merge, insertion, TimSort. **Không**: quick, heap, selection (selection swap `[5a, 5b, 3]` thành `[3, 5b, 5a]`).
- `List.sort`, `Collections.sort`, `Arrays.sort(Object[])`, `Stream.sorted` ổn định (Javadoc bảo đảm); `Arrays.sort(int[])` thì không, nhưng hai số nguyên thuỷ bằng nhau không phân biệt được nên không sao.
- Sort nhiều khoá bằng nhiều lượt: khoá phụ trước, khoá chính sau; Java hiện đại gọn hơn với `Comparator.comparing(...).thenComparing(...)`.
- Quicksort ổn định được nếu thêm chỉ số gốc làm khoá phụ, tốn thêm O(n) bộ nhớ.
- Bẫy: "stable" không có nghĩa là không bị worst case; nó chỉ nói về thứ tự các phần tử bằng nhau.
::::
