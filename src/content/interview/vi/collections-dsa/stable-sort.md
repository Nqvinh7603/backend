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

Sort ổn định giữ nguyên thứ tự tương đối của các phần tử có khoá bằng nhau. Nó quan trọng khi sắp xếp nhiều lần theo nhiều tiêu chí, hoặc khi thứ tự ban đầu mang ý nghĩa (thời gian tạo, thứ tự người dùng chọn). Merge sort, insertion sort, TimSort ổn định; quicksort, heap sort, selection sort thì không.

## Giải thích sâu

### Ví dụ

Danh sách đơn hàng đã sắp theo thời gian tạo. Sắp tiếp theo `status`:

| Trước | Sau (stable) | Sau (không stable, có thể) |
|---|---|---|
| (NEW, 09:00) | (DONE, 09:05) | (DONE, 09:10) |
| (DONE, 09:05) | (DONE, 09:10) | (DONE, 09:05) |
| (NEW, 09:07) | (NEW, 09:00) | (NEW, 09:07) |
| (DONE, 09:10) | (NEW, 09:07) | (NEW, 09:00) |

Với sort ổn định, trong cùng `status` vẫn giữ thứ tự thời gian — đây là kỹ thuật "sort nhiều khoá bằng nhiều lượt": sắp theo khoá phụ trước, khoá chính sau. Trong Java hiện đại thường gọn hơn khi dùng `Comparator.comparing(...).thenComparing(...)` một lần.

### Trong Java

- `List.sort`, `Collections.sort`, `Arrays.sort(Object[])`, `Stream.sorted` đều **ổn định** (TimSort), được Javadoc bảo đảm.
- `Arrays.sort(int[])` dùng dual-pivot quicksort, **không ổn định**, nhưng với số nguyên thuỷ thì hai số bằng nhau không phân biệt được nên không sao.

### Selection sort vì sao không ổn định

Nó **swap** phần tử nhỏ nhất với vị trí đầu đoạn chưa sắp, có thể nhảy một phần tử qua phần tử bằng nó. Ví dụ `[5a, 5b, 3]`: swap `3` với `5a` thành `[3, 5b, 5a]`. Một lỗi hay gặp khi cài đặt: so sánh `a[j] < a[i]` thay vì `a[j] < a[min]`, khiến kết quả sai. Selection sort chỉ còn hữu ích khi thao tác ghi rất đắt, vì nó swap tối đa n − 1 lần.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: làm quicksort ổn định được không? Được bằng cách thêm chỉ số gốc làm khoá phụ, tốn thêm O(n) bộ nhớ.
- Nhắc phân trang: sort không ổn định trên khoá trùng (ví dụ `ORDER BY created_at` thiếu cột phụ) khiến dữ liệu nhảy giữa các trang; luôn thêm khoá duy nhất.
- **Hiểu lầm thường gặp:** stable nghĩa là "chạy ổn định, không bị worst case". Stable chỉ nói về thứ tự các phần tử bằng nhau.
