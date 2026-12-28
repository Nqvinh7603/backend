---
title: "Big-O là gì, vì sao bỏ hằng số, và khi nào Big-O gây hiểu lầm?"
level: junior
access: pro
order: 510
subtopic: algorithms
tags: [big-o, complexity]
posts: [thuat-toan-co-ban, cau-truc-du-lieu]
related: [arraylist-vs-linkedlist, java-arrays-sort-timsort]
quiz:
  question: "`ArrayList.add()` thỉnh thoảng phải copy toàn bộ mảng khi đầy. Vì sao vẫn nói thêm vào cuối là O(1)?"
  options:
    - "Vì copy cả mảng chỉ là một lệnh CPU nên vẫn tốn O(1)"
    - "Vì Big-O chỉ tính trường hợp tốt nhất, bỏ qua lần resize"
    - "Vì JVM copy mảng ở thread nền, không tính vào thời gian"
    - "Vì là O(1) khấu hao: chi phí copy chia đều cho cả chuỗi"
  answer: 3
  why: "Mảng giãn theo cấp số nhân nên tổng chi phí copy cho n lần thêm là O(n), trung bình O(1) mỗi lần. Từng lần resize riêng lẻ vẫn là O(n)."
  wrong:
    - "Copy mảng n phần tử phải chép từng phần tử, tốn O(n), dù `System.arraycopy` chạy rất nhanh."
    - "Big-O không mặc định là trường hợp tốt nhất. Ở đây lần resize vẫn được tính, rồi chia đều cho các lần thêm."
    - "Việc copy chạy ngay trên thread gọi `add()`, trong chính lời gọi đó."
---

## Trả lời ngắn

Big-O cho biết chi phí tăng nhanh cỡ nào khi n lớn lên. Bỏ hằng số vì n đủ lớn thì bậc tăng quyết định.

```mermaid
flowchart TD
  A["So hai thuật toán"] --> N{"n lớn?"}
  N -->|"Có"| B["Bậc tăng quyết định<br/>chọn Big-O thấp"]
  N -->|"Nhỏ hoặc vừa"| C["Hằng số, cache<br/>có thể thắng"]
  B --> M["Đo bằng JMH"]
  C --> M
```

**3 ý phải nói:**

1. Nói rõ thời gian hay bộ nhớ, case nào.
2. Amortized: trung bình trên cả chuỗi thao tác.
3. n nhỏ thì hằng số, cache có thể thắng.

## 1. Dữ liệu gấp đôi, vòng lặp lồng nhau chậm gấp bốn

Hai vòng `for` lồng nhau dò trùng 1.000 đơn so sánh 1 triệu lượt, 2.000 đơn là 4 triệu.

| Độ phức tạp | Khi n × 2 | Ví dụ |
|---|---|---|
| O(1) | không đổi | `HashMap.get` |
| O(log n) | thêm một bước | binary search |
| O(n) | × 2 | duyệt list |
| O(n log n) | hơn × 2 chút | `List.sort` |
| O(n²) | × 4 | hai vòng lặp lồng nhau |

So 100n bước với n² bước: n = 100 thì bằng nhau, n = 10.000 thì là 1 triệu so với 100 triệu. Nên hằng số bị bỏ.

## 2. `ArrayList.add` thỉnh thoảng tốn O(n) mà vẫn gọi là O(1)

Mảng đầy thì lần `add` đó phải copy tất cả sang mảng mới to hơn khoảng 1,5 lần, nên càng về sau càng hiếm phải copy. Tổng n lần `add` là O(n), chia đều mỗi lần O(1). Cách tính này gọi là amortized (khấu hao).

Worst case xét đầu vào tệ nhất, như quicksort chọn pivot tệ thành O(n²). Average case lấy trung bình.

## 3. Cùng O(n) mà chạy khác nhau

Duyệt mảng liền nhau nhanh hơn nhiều so với `LinkedList`, vì CPU nạp sẵn các ô kế tiếp vào cache.

Mảng dưới khoảng 32 phần tử thì insertion sort O(n²) thường nhanh hơn merge sort O(n log n).

## Câu hỏi nối tiếp

- **Khi nào O(n log n) chậm hơn O(n²)?** n nhỏ, hằng số lớn, hoặc dữ liệu gần như đã sắp xếp.
- **Trả lời sao cho chặt?** Nói rõ tính gì, case nào, và đo bằng JMH trước khi tối ưu.
- **Bẫy:** Giải thích amortized O(1) bằng xác suất là nhầm sang average case. Tổng n lần `add` luôn O(n).
