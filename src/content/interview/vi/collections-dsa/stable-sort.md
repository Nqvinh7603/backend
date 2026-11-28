---
title: "Thuật toán sắp xếp ổn định (stable) là gì, và khi nào điều đó quan trọng?"
level: junior
access: free
order: 90
tags: [sorting, algorithms]
posts: [thuat-toan-co-ban, bai-tap-de-quy-va-sap-xep]
related: [merge-sort-vs-quicksort, java-arrays-sort-timsort, comparable-vs-comparator]
---

## Trả lời ngắn

Sort **ổn định** (stable) **giữ nguyên thứ tự tương đối của các phần tử có khoá bằng nhau**. Nó quan trọng khi **sắp nhiều lượt theo nhiều tiêu chí**, hoặc khi thứ tự ban đầu mang ý nghĩa (thời gian tạo, thứ tự người dùng chọn). **Merge sort, insertion sort, TimSort ổn định**; quicksort, heap sort, selection sort thì không.

## 1. Ví dụ dễ thấy?

Đơn hàng đã sắp theo thời gian tạo, giờ sắp tiếp theo `status`:

| Trước | Sau (stable) | Sau (không stable, có thể) |
|---|---|---|
| (NEW, 09:00) | (DONE, 09:05) | (DONE, 09:10) |
| (DONE, 09:05) | (DONE, 09:10) | (DONE, 09:05) |
| (NEW, 09:07) | (NEW, 09:00) | (NEW, 09:07) |
| (DONE, 09:10) | (NEW, 09:07) | (NEW, 09:00) |

Sort ổn định giữ thứ tự thời gian trong cùng `status`. Đó là kỹ thuật **sort nhiều khoá bằng nhiều lượt**: khoá phụ trước, khoá chính sau. Java hiện đại thường gọn hơn với `Comparator.comparing(...).thenComparing(...)` một lần.

## 2. Trong Java cái nào ổn định?

- **`List.sort`, `Collections.sort`, `Arrays.sort(Object[])`, `Stream.sorted`**: ổn định (TimSort), Javadoc bảo đảm.
- **`Arrays.sort(int[])`**: dual-pivot quicksort, **không ổn định**; nhưng hai số nguyên thuỷ bằng nhau không phân biệt được nên không sao.

## 3. Vì sao selection sort không ổn định?

Nó **swap** phần tử nhỏ nhất với vị trí đầu đoạn chưa sắp, có thể nhảy một phần tử qua phần tử bằng nó.

```text
[5a, 5b, 3]  → swap 3 với 5a →  [3, 5b, 5a]   // 5a và 5b đổi thứ tự
```

- **Lỗi cài đặt hay gặp**: so `a[j] < a[i]` thay vì `a[j] < a[min]`, khiến kết quả sai.
- **Còn hữu ích khi** thao tác ghi rất đắt, vì nó swap tối đa n − 1 lần.

## Tóm tắt

- Stable = phần tử bằng nhau giữ thứ tự cũ.
- Quan trọng khi sort nhiều lượt hoặc thứ tự cũ có nghĩa.
- Ổn định: merge, insertion, TimSort. Không: quick, heap, selection.
- Sort object trong Java luôn ổn định.

## Câu hỏi nối tiếp

- **Làm quicksort ổn định được không?** Được, thêm chỉ số gốc làm khoá phụ, tốn thêm O(n) bộ nhớ.
- **Liên quan gì tới phân trang?** Sort trên khoá trùng (ví dụ `ORDER BY created_at` thiếu cột phụ) làm dữ liệu nhảy giữa các trang; luôn thêm khoá duy nhất.
- **Bẫy:** "Stable nghĩa là chạy ổn định, không bị worst case." Stable chỉ nói về thứ tự các phần tử bằng nhau.
