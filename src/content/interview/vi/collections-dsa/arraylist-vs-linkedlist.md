---
title: "ArrayList và LinkedList khác nhau thế nào? Khi nào dùng cái nào?"
level: junior
access: free
order: 20
tags: [collections, list]
posts: [java-collections-ben-trong-jdk, cau-truc-du-lieu, java-collections-list-set-map]
related: [big-o-complexity, stack-queue-arraydeque, fail-fast-iterator-cme]
---

## Trả lời ngắn

`ArrayList` dựa trên mảng liên tục: `get(i)` O(1), `add` cuối amortized O(1), chèn/xoá giữa O(n) vì phải dịch phần tử. `LinkedList` là doubly linked list: `get(i)` O(n), chèn/xoá O(1) chỉ khi đã đứng sẵn ở node đó. Trong thực tế gần như luôn chọn `ArrayList`; cần hàng đợi hai đầu thì chọn `ArrayDeque`.

## Giải thích sâu

### Vì sao truy cập phần tử thứ i khác nhau

Mảng lưu phần tử liền nhau, nên địa chỉ = base + i × kích thước phần tử: một phép tính, O(1). Linked list không có địa chỉ tính sẵn, phải đi từ đầu (hoặc cuối, với doubly) qua từng `next`, O(n).

### ArrayList tăng kích thước

Mảng đầy thì cấp mảng mới lớn gấp ~1.5 lần (`old + (old >> 1)`) và copy bằng `System.arraycopy`. Vì dung lượng tăng theo cấp số nhân, tổng chi phí copy cho n lần add là O(n), nên mỗi add amortized O(1). Biết trước kích thước thì truyền `initialCapacity` để tránh copy.

### So sánh

| | `ArrayList` | `LinkedList` |
|---|---|---|
| `get(i)` | O(1) | O(n) |
| Thêm cuối | amortized O(1) | O(1) |
| Chèn/xoá giữa | O(n) dịch mảng | O(n) tìm + O(1) nối |
| Bộ nhớ/phần tử | ~4–8 byte tham chiếu | ~24–32 byte node |
| Cache locality | tốt | kém |

`LinkedList` chỉ thắng khi bạn chèn/xoá liên tục qua `ListIterator` đang đứng ở vị trí đó, hoặc cần xoá đầu nhiều lần — nhưng việc này `ArrayDeque` làm tốt hơn. Mảng thường (`int[]`) khác `ArrayList` ở chỗ kích thước cố định, giữ được kiểu nguyên thuỷ, không boxing.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc đến cache locality: dịch mảng bằng `arraycopy` thường nhanh hơn duyệt node, nên chèn giữa `ArrayList` vẫn hay thắng `LinkedList` với n vài nghìn.
- Hỏi tiếp: singly và doubly linked list khác gì? Doubly có `prev`, xoá node O(1) khi đã có tham chiếu, đổi lại tốn thêm bộ nhớ.
- Bẫy: với `List<Integer>`, `list.remove(1)` xoá phần tử ở index 1; muốn xoá giá trị 1 phải gọi `list.remove(Integer.valueOf(1))`.
- **Hiểu lầm thường gặp:** "LinkedList chèn O(1) nên chèn giữa nhanh hơn". Phải tìm tới vị trí trước, mất O(n).
