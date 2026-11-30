---
title: "Big-O là gì, vì sao bỏ hằng số, và khi nào Big-O gây hiểu lầm?"
level: junior
access: free
order: 310
subtopic: algorithms
tags: [big-o, complexity]
posts: [thuat-toan-co-ban, cau-truc-du-lieu]
related: [arraylist-vs-linkedlist, java-arrays-sort-timsort]
---

## Trả lời ngắn

**Big-O** mô tả **chi phí tăng nhanh cỡ nào** (thời gian hoặc bộ nhớ) khi kích thước đầu vào n tăng, thường là cận trên ở worst case. Bỏ hằng số và số hạng bậc thấp vì **khi n đủ lớn, bậc tăng mới quyết định**. Nhưng với n nhỏ hoặc vừa, **hằng số và cache locality** có thể quan trọng hơn Big-O.

## 1. Khi n tăng gấp đôi thì sao?

| Độ phức tạp | Thời gian khi n × 2 | Ví dụ |
|---|---|---|
| O(1) | không đổi | `HashMap.get` trung bình |
| O(log n) | thêm một bước | binary search, `TreeMap.get` |
| O(n) | × 2 | duyệt list |
| O(n log n) | hơn × 2 một chút | merge sort, `List.sort` |
| O(n²) | × 4 | hai vòng lặp lồng nhau |

## 2. Best, average, worst, amortized khác gì?

- **Worst case**: đầu vào tệ nhất (quicksort pivot tệ là O(n²)).
- **Average case**: kỳ vọng trên phân phối đầu vào (quicksort O(n log n)).
- **Amortized** (khấu hao): chi phí trung bình **trên một chuỗi thao tác**, không phải xác suất. `ArrayList.add` thỉnh thoảng copy O(n), nhưng tính trên n lần add thì mỗi lần O(1).

## 3. Khi nào Big-O gây hiểu lầm?

- **Hằng số**: insertion sort O(n²) nhanh hơn merge sort với mảng dưới khoảng 32 phần tử; vì thế TimSort dùng nó cho các run nhỏ.
- **Cache locality**: duyệt mảng liền nhau nhanh hơn nhiều lần so với nhảy pointer qua `LinkedList`, dù cả hai O(n). Một cache miss tốn ~100 ns, một lần đọc L1 chỉ ~1 ns.
- **Chi phí ẩn**: boxing `Integer`, cấp phát object, GC.

## Tóm tắt

- Big-O = tốc độ tăng chi phí theo n.
- Bỏ hằng số vì n lớn thì bậc tăng quyết định.
- Amortized là bảo đảm trên cả chuỗi, không phải may rủi.
- n nhỏ: hằng số và cache có thể thắng Big-O; đo trước khi tối ưu.

## Câu hỏi nối tiếp

- **Khi nào O(n log n) chậm hơn O(n²)?** n nhỏ, hằng số lớn, hoặc thuật toán O(n²) chạy trên dữ liệu gần như đã sắp xếp.
- **Trả lời sao cho chặt?** Nói rõ thời gian hay bộ nhớ, case nào; ý Senior: đo bằng JMH trước khi tối ưu, nhắc memory hierarchy.
- **Bẫy:** "Amortized O(1) là trung bình theo xác suất." Nó là bảo đảm trên cả chuỗi thao tác, không phụ thuộc may rủi.
