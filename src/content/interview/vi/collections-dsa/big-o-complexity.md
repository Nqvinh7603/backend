---
title: "Big-O là gì, vì sao bỏ hằng số, và khi nào Big-O gây hiểu lầm?"
level: junior
access: free
order: 10
tags: [big-o, complexity]
posts: [thuat-toan-co-ban, cau-truc-du-lieu]
related: [arraylist-vs-linkedlist, java-arrays-sort-timsort]
---

## Trả lời ngắn

Big-O mô tả tốc độ tăng chi phí (thời gian hoặc bộ nhớ) khi kích thước đầu vào n tăng, thường là cận trên ở worst case. Ta bỏ hằng số và số hạng bậc thấp vì khi n đủ lớn, bậc tăng mới quyết định. Nhưng với n nhỏ hoặc vừa, hằng số và cache locality có thể quan trọng hơn Big-O.

## Giải thích sâu

### Khi n tăng gấp đôi

| Độ phức tạp | Thời gian khi n × 2 | Ví dụ |
|---|---|---|
| O(1) | không đổi | `HashMap.get` trung bình |
| O(log n) | + một bước | binary search, `TreeMap.get` |
| O(n) | × 2 | duyệt list |
| O(n log n) | hơi hơn × 2 | merge sort, `List.sort` |
| O(n²) | × 4 | hai vòng lặp lồng nhau |

### Best, average, worst, amortized

- **Worst case**: đầu vào tệ nhất (quicksort với pivot tệ là O(n²)).
- **Average case**: kỳ vọng trên phân phối đầu vào (quicksort O(n log n)).
- **Amortized**: chi phí trung bình trên một chuỗi thao tác, không phải xác suất. `ArrayList.add` thỉnh thoảng phải copy O(n) nhưng tính trên n lần add thì mỗi lần O(1).

### Khi Big-O gây hiểu lầm

- Hằng số: insertion sort O(n²) nhanh hơn merge sort với mảng dưới khoảng 32 phần tử, vì thế TimSort dùng nó cho các run nhỏ.
- Cache locality: duyệt mảng liên tục nhanh hơn nhiều lần so với nhảy pointer qua `LinkedList`, dù cả hai đều O(n). Một lần cache miss tốn ~100 ns, một lần đọc L1 chỉ ~1 ns.
- Chi phí ẩn: boxing `Integer`, cấp phát object, GC.

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn nói rõ đang nói về thời gian hay bộ nhớ, và case nào.
- Hỏi tiếp: "Khi nào O(n log n) chậm hơn O(n²)?" — n nhỏ, hằng số lớn, hoặc thuật toán O(n²) chạy trên dữ liệu gần như đã sắp xếp.
- Ý ghi điểm Senior: nói "đo bằng JMH trước khi tối ưu" và nhắc đến memory hierarchy.
- **Hiểu lầm thường gặp:** amortized O(1) nghĩa là "trung bình theo xác suất". Thực ra nó là bảo đảm trên cả chuỗi thao tác, không phụ thuộc may rủi.
