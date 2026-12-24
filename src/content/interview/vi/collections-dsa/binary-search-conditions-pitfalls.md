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

Cần dữ liệu **đã sắp xếp**, truy cập index **O(1)**; mỗi bước bỏ một nửa nên **O(log n)**.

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

## 1. Cài đặt chuẩn trông thế nào?

Giống đoán số từ 1 đến 100: đoán 50, nghe "lớn hơn" thì bỏ nửa dưới, cứ thế chia đôi.

```java
int lo = 0, hi = a.length - 1;
while (lo <= hi) {
    int mid = lo + (hi - lo) / 2;
    if (a[mid] < key) lo = mid + 1; else if (a[mid] > key) hi = mid - 1; else return mid;
}
return -(lo + 1);   // giống Arrays.binarySearch
```

## 2. Những bẫy nào hay gặp?

- **Tràn số**: `(lo + hi) / 2` với mảng rất lớn làm tổng vượt `Integer.MAX_VALUE`, thành số âm.
- **Biên**: trộn `[lo, hi]` với `[lo, hi)` dẫn tới bỏ sót hoặc lặp vô hạn; chọn một quy ước và giữ nguyên.
- **Phần tử trùng**: bản chuẩn trả một vị trí bất kỳ; cần vị trí đầu tiên thì tìm "lower bound".
- **Chưa sắp xếp**: kết quả sai mà không báo lỗi.

## 3. Không tìm thấy thì `Arrays.binarySearch` trả gì?

`-(vị trí chèn) - 1`: luôn âm, kể cả khi vị trí chèn là 0.

```java
int[] a = {10, 20, 30};
Arrays.binarySearch(a, 5);    // -1 (chèn ở 0)
Arrays.binarySearch(a, 25);   // -3 (chèn ở 2)
```

## Câu hỏi nối tiếp

- **Vì sao không binary search trên `LinkedList`?** Lấy phần tử `mid` mất O(n), mất hết lợi thế.
- **Dùng ngoài mảng được không?** Được, miễn điều kiện đơn điệu: tìm phiên bản đầu tiên gây lỗi (`git bisect`).
- **Bẫy:** "`binarySearch` trả `-1` khi không thấy." Nó trả số âm mã hoá vị trí chèn; `-1` chỉ là một trường hợp.
