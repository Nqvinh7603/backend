---
title: "Điều kiện để dùng binary search là gì, và những lỗi hay gặp khi cài đặt?"
level: junior
access: free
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
---

## Trả lời ngắn

Dữ liệu phải **đơn điệu** (đã sắp xếp) và **truy cập ngẫu nhiên O(1)**; mỗi bước bỏ một nửa nên **O(log n)**. Lỗi kinh điển: **tính `mid` tràn số** và **lặp vô hạn do cập nhật biên sai**.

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

1. Cần dữ liệu **đơn điệu** và **truy cập ngẫu nhiên O(1)**; **O(log n)**: 1 tỷ phần tử chỉ ~30 bước.
2. Viết **`mid = lo + (hi - lo) / 2`** để tránh **tràn số**; cập nhật biên sai sẽ **lặp vô hạn**.
3. Giữ **một quy ước biên**; phần tử trùng thì tìm **lower bound**; không thấy thì `Arrays.binarySearch` trả **số âm mã hoá vị trí chèn**.

## 1. Cài đặt chuẩn trông thế nào?

```java
static int search(int[] a, int key) {
    int lo = 0, hi = a.length - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;   // hoặc (lo + hi) >>> 1
        if (a[mid] < key) lo = mid + 1;
        else if (a[mid] > key) hi = mid - 1;
        else return mid;
    }
    return -(lo + 1);                   // giống Arrays.binarySearch
}
```

## 2. Những bẫy nào hay gặp?

- **Tràn số**: `lo + hi` vượt `Integer.MAX_VALUE` (mảng trên ~1 tỷ phần tử) thì tổng âm, `mid` âm. Lỗi này nằm trong JDK gần 10 năm mới được sửa.
- **Biên**: trộn `[lo, hi]` với `[lo, hi)` dẫn tới bỏ sót phần tử hoặc lặp vô hạn. Chọn một quy ước, giữ nhất quán.
- **Phần tử trùng**: bản chuẩn trả **một vị trí bất kỳ** trong các phần tử bằng `key`. Cần vị trí đầu tiên thì tìm "lower bound": bằng thì tiếp tục thu hẹp sang trái.
- **Dữ liệu chưa sort**: kết quả không xác định, không có exception.

## 3. `Arrays.binarySearch` không tìm thấy thì trả gì?

`-(insertionPoint) - 1`, với insertion point là vị trí nên chèn để giữ thứ tự.

```java
int[] a = {10, 20, 30};
Arrays.binarySearch(a, 5);    // -1 (chèn ở 0)
Arrays.binarySearch(a, 25);   // -3 (chèn ở 2)
int pos = -(result + 1);      // lấy lại vị trí chèn
```

Luôn âm, kể cả khi điểm chèn là 0.

## 4. Dùng binary search ngoài mảng được không?

Được, gọi là **binary search trên đáp án**, miễn điều kiện đơn điệu:
- capacity nhỏ nhất đáp ứng SLA;
- phiên bản đầu tiên gây lỗi (`git bisect`);
- timeout tối ưu.

## Câu hỏi nối tiếp

- **Vì sao không binary search trên `LinkedList`?** Truy cập `mid` là O(n), mất hết lợi thế.
- **Database dùng ý tưởng này ở đâu?** B-tree index là biến thể tìm theo khối, tối ưu số lần đọc đĩa.
- **Bẫy:** "`binarySearch` trả `-1` khi không thấy." Nó trả số âm mã hoá vị trí chèn; `-1` chỉ là một trường hợp.
