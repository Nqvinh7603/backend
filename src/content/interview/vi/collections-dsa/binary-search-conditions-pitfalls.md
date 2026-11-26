---
title: "Điều kiện để dùng binary search là gì, và những lỗi hay gặp khi cài đặt?"
level: junior
access: free
order: 80
tags: [algorithms, binary-search]
posts: [de-quy-va-tim-kiem-nhi-phan]
related: [big-o-complexity, recursion-base-case-stack-overflow]
---

## Trả lời ngắn

Dữ liệu phải **được sắp xếp** (hay tổng quát hơn: có tính đơn điệu — một điều kiện sai ở nửa đầu và đúng ở nửa sau) và **truy cập ngẫu nhiên O(1)** như mảng hoặc `ArrayList`. Mỗi bước loại một nửa nên O(log n): 1 tỷ phần tử chỉ cần ~30 bước. Lỗi kinh điển là `mid = (low + high) / 2` tràn số và vòng lặp vô hạn do cập nhật biên sai.

## Giải thích sâu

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

### Các bẫy

- **Tràn số**: với `lo + hi` vượt `Integer.MAX_VALUE` (mảng trên ~1 tỷ phần tử), tổng âm và `mid` âm. Lỗi này tồn tại trong JDK gần 10 năm trước khi được sửa.
- **Biên**: trộn kiểu `[lo, hi]` với `[lo, hi)` dẫn tới bỏ sót phần tử hoặc lặp vô hạn. Chọn một quy ước và giữ nhất quán.
- **Phần tử trùng**: bản chuẩn trả về một vị trí bất kỳ trong các phần tử bằng `key`. Cần vị trí đầu tiên thì tìm "lower bound": tiếp tục thu hẹp sang trái khi bằng.
- **Dữ liệu chưa sort**: kết quả không xác định, không có exception.

### Arrays.binarySearch khi không tìm thấy

Trả về `-(insertionPoint) - 1`, trong đó insertion point là vị trí nên chèn để giữ thứ tự. Luôn âm, kể cả khi điểm chèn là 0 (trả `-1`). Lấy lại vị trí chèn: `-(result + 1)`.

### Ứng dụng ngoài mảng

"Binary search trên đáp án": tìm capacity nhỏ nhất đáp ứng SLA, phiên bản đầu tiên gây lỗi (`git bisect`), timeout tối ưu — miễn là điều kiện đơn điệu.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: vì sao không binary search trên `LinkedList`? Truy cập `mid` là O(n), mất hết lợi thế.
- Senior: B-tree index trong DB là biến thể tìm kiếm theo khối, tối ưu cho số lần đọc đĩa.
- **Hiểu lầm thường gặp:** `binarySearch` trả `-1` khi không thấy. Nó trả số âm mã hoá vị trí chèn, `-1` chỉ là một trường hợp.
