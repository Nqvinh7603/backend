---
title: "ConcurrentModificationException xảy ra khi nào, và iterator fail-fast khác fail-safe thế nào?"
level: mid
access: free
order: 150
tags: [collections, iterator, concurrency]
posts: [treemap-comparator-va-iterator, java-collections-list-set-map]
related: [arraylist-vs-linkedlist, thread-safe-collections-java, concurrenthashmap-internals]
---

## Trả lời ngắn

Iterator fail-fast (`ArrayList`, `HashMap`) ghi lại `modCount` lúc tạo; nếu collection bị sửa cấu trúc không qua chính iterator đó, lần `next()` tiếp theo thấy `modCount` lệch và ném `ConcurrentModificationException`. Lỗi hay gặp nhất xảy ra trong **một thread**: xoá phần tử trong vòng for-each. Iterator "fail-safe" / weakly consistent (`CopyOnWriteArrayList`, `ConcurrentHashMap`) không ném lỗi vì duyệt trên snapshot hoặc chấp nhận thấy hoặc không thấy thay đổi.

## Giải thích sâu

### Cách xoá đúng

```java
list.removeIf(o -> o.isCancelled());          // gọn nhất, O(n)

Iterator<Order> it = list.iterator();
while (it.hasNext()) if (it.next().isCancelled()) it.remove();

map.entrySet().removeIf(e -> e.getValue() == 0);
```

### Vì sao xoá phần tử áp chót không ném exception

For-each gọi `hasNext()` trước `next()`. `ArrayList.hasNext()` chỉ kiểm tra `cursor != size`. Xoá phần tử áp chót: cursor đang là `size - 1` cũ, size giảm đúng một nên `cursor == size`, vòng lặp dừng **trước khi** `next()` kịp kiểm tra `modCount`. Kết quả: không exception nhưng phần tử cuối bị **bỏ qua** — bug âm thầm.

### Fail-fast và fail-safe

| | Fail-fast | Weakly consistent / snapshot |
|---|---|---|
| Ví dụ | `ArrayList`, `HashMap`, `TreeMap` | `ConcurrentHashMap`, `CopyOnWriteArrayList` |
| Sửa khi duyệt | ném CME (best-effort) | không ném |
| Thấy thay đổi mới? | — | CHM: có thể; COW: không (snapshot) |
| Chi phí | rẻ | COW copy cả mảng mỗi lần ghi |

Fail-fast chỉ là **best-effort** để phát hiện bug, không phải cơ chế đồng bộ: với nhiều thread, có thể không ném gì mà dữ liệu vẫn hỏng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: sửa value của `HashMap` khi duyệt (`entry.setValue`) có ném CME không? Không, vì không đổi cấu trúc.
- Với nhiều thread, giải pháp là collection concurrent hoặc khoá, không phải bắt CME.
- **Hiểu lầm thường gặp:** CME chỉ xảy ra khi có nhiều thread. Đa số trường hợp là một thread sửa collection trong lúc đang duyệt nó.
