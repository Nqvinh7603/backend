---
title: "Điều kiện để dùng binary search là gì, và những lỗi hay gặp khi cài đặt?"
level: junior
access: pro
order: 530
subtopic: algorithms
tags: [algorithms, binary-search]
posts: [de-quy-va-tim-kiem-nhi-phan]
related: [big-o-complexity, recursion-base-case-stack-overflow]
quiz:
  question: "Trong binary search trên mảng rất lớn, dòng `int mid = (lo + hi) / 2;` có thể gây lỗi gì?"
  options:
    - "`lo + hi` tràn `int` thành số âm; viết `lo + (hi - lo) / 2`"
    - "Phép chia nguyên làm tròn sai nên kết quả luôn lệch một phần tử"
    - "Không lỗi gì, chỉ chậm hơn một chút so với dùng phép dịch bit"
    - "Lặp vô hạn vì với công thức này `mid` luôn bằng `lo`"
  answer: 0
  why: "Khi `lo + hi` vượt `Integer.MAX_VALUE`, tổng tràn thành số âm và `mid` thành index âm. Lặp vô hạn là lỗi của cách cập nhật biên, không phải của công thức tính `mid`."
  wrong:
    - "Chia nguyên làm tròn xuống là đúng ý: `mid` luôn nằm trong `[lo, hi]`, không lệch phần tử nào."
    - "Có lỗi thật: với `lo` và `hi` lớn, tổng vượt `Integer.MAX_VALUE` và `mid` thành index âm."
    - "`mid` chỉ bằng `lo` khi `hi` cách `lo` tối đa 1. Lặp vô hạn là do cập nhật biên sai, không do công thức này."
---

## Trả lời ngắn

Dữ liệu phải sắp xếp sẵn và lấy phần tử theo index phải tốn O(1). Mỗi bước bỏ được một nửa nên chỉ mất O(log n).

```mermaid
flowchart TD
  S["lo = 0, hi = n - 1"] --> C{"lo ≤ hi?"}
  C -->|"Có"| M["mid = lo + (hi - lo) / 2"]
  C -->|"Không"| N["Trả -(lo + 1)"]
  M -->|"a[mid] nhỏ hơn key"| L["lo = mid + 1, lặp"]
  M -->|"a[mid] lớn hơn key"| H["hi = mid - 1, lặp"]
  M -->|"bằng"| F["Trả mid"]
```

**3 ý phải nói:**

1. 1 tỷ phần tử chỉ ~30 bước.
2. Viết `mid = lo + (hi - lo) / 2` để tránh tràn số.
3. Cập nhật biên sai sẽ lặp vô hạn.

## 1. Cài đặt binary search bằng vòng lặp

Tìm 25 trong `{10, 20, 30}`: `mid` đầu tiên là 1, gặp 20 nhỏ hơn 25 nên `lo` nhảy lên 2. Lần sau `mid` là 2, gặp 30 lớn hơn nên `hi` lùi về 1. `lo` vượt `hi`, vòng lặp dừng.

```java
int lo = 0, hi = a.length - 1;
while (lo <= hi) {
    int mid = lo + (hi - lo) / 2;
    if (a[mid] < key) lo = mid + 1; else if (a[mid] > key) hi = mid - 1; else return mid;
}
return -(lo + 1);   // giống Arrays.binarySearch
```

Mảng chưa sắp thì code vẫn chạy và trả kết quả sai. Tìm 30 trong `{30, 10, 20}` ra −4, tức "không có", dù nằm ngay ô đầu.

## 2. Lỗi tràn số và lỗi cập nhật biên

Với `lo` = 1,5 tỷ và `hi` = 2 tỷ, tổng vượt `Integer.MAX_VALUE` (khoảng 2,1 tỷ), nên `(lo + hi) / 2` ra −397.483.648 và truy cập mảng ném exception. Viết `lo + (hi - lo) / 2` thì được đúng 1,75 tỷ.

Lỗi thứ hai là biên. Code trên tính cả `hi` vào vùng tìm nên dùng `lo <= hi` và `hi = mid - 1`. Kiểu kia lấy `hi = a.length`, không tính `hi`. Trộn hai kiểu thì bỏ sót phần tử hoặc lặp mãi.

Có phần tử trùng thì code trả vị trí bất kỳ. Cần vị trí đầu tiên thì viết lower bound.

## 3. `Arrays.binarySearch` trả số âm khi không tìm thấy

Không tìm thấy thì `Arrays.binarySearch` trả `-(vị trí chèn) - 1`. Trừ thêm 1 để vị trí chèn 0 vẫn ra số âm.

```java
int[] a = {10, 20, 30};
Arrays.binarySearch(a, 5);    // -1 (chèn ở 0)
Arrays.binarySearch(a, 25);   // -3 (chèn ở 2)
```

## Câu hỏi nối tiếp

- **Vì sao không binary search trên `LinkedList`?** Lấy phần tử `mid` mất O(n), mất hết lợi thế.
- **Dùng ngoài mảng được không?** Được, miễn điều kiện đơn điệu: tìm phiên bản đầu tiên gây lỗi (`git bisect`).
- **Bẫy:** Viết `if (index == -1)` để kiểm tra không thấy thì `-3` lọt qua, rồi code dùng nó làm index. So `index < 0` mới đủ.
