---
title: "ConcurrentModificationException xảy ra khi nào, và iterator fail-fast khác fail-safe thế nào?"
level: mid
access: free
order: 410
subtopic: concurrent-collections
tags: [collections, iterator, concurrency]
posts: [treemap-comparator-va-iterator, java-collections-list-set-map]
related: [arraylist-vs-linkedlist, thread-safe-collections-java, concurrenthashmap-internals]
---

## Trả lời ngắn

Iterator **fail-fast** (`ArrayList`, `HashMap`) ghi lại **`modCount`** lúc tạo; collection bị **sửa cấu trúc không qua chính iterator đó** thì lần `next()` sau thấy lệch và ném **`ConcurrentModificationException`**. Lỗi hay gặp nhất xảy ra trong **một thread**: xoá phần tử trong vòng for-each. Iterator **weakly consistent / snapshot** (`ConcurrentHashMap`, `CopyOnWriteArrayList`) không ném lỗi.

## 1. Xoá phần tử khi duyệt cho đúng thế nào?

```java
list.removeIf(o -> o.isCancelled());          // gọn nhất, O(n)

Iterator<Order> it = list.iterator();
while (it.hasNext()) if (it.next().isCancelled()) it.remove();

map.entrySet().removeIf(e -> e.getValue() == 0);
```

## 2. Vì sao xoá phần tử áp chót lại không ném lỗi?

- For-each gọi `hasNext()` trước `next()`.
- `ArrayList.hasNext()` chỉ kiểm tra `cursor != size`.
- Xoá phần tử áp chót: cursor đang là `size - 1` cũ, size giảm một nên `cursor == size`.
- Vòng lặp dừng **trước khi** `next()` kịp kiểm tra `modCount`.

Kết quả: không exception, nhưng **phần tử cuối bị bỏ qua**. Bug âm thầm.

## 3. Fail-fast khác fail-safe thế nào?

| Tiêu chí | Fail-fast | Weakly consistent / snapshot |
|---|---|---|
| Ví dụ | `ArrayList`, `HashMap`, `TreeMap` | `ConcurrentHashMap`, `CopyOnWriteArrayList` |
| Sửa khi duyệt | ném CME (best-effort) | không ném |
| Thấy thay đổi mới | không áp dụng | CHM: có thể thấy; COW: không (snapshot) |
| Chi phí | rẻ | COW copy cả mảng mỗi lần ghi |

## 4. Fail-fast có bảo vệ đa luồng không?

Không. Fail-fast chỉ là **best-effort** để phát hiện bug. Nhiều thread cùng sửa có thể **không ném gì mà dữ liệu vẫn hỏng**. Giải pháp là collection concurrent hoặc khoá, không phải bắt CME.

## Tóm tắt

- CME = collection đổi cấu trúc ngoài iterator đang duyệt.
- Hay gặp nhất trong một thread: xoá trong for-each.
- Xoá đúng: `removeIf` hoặc `Iterator.remove()`.
- Fail-fast chỉ là phát hiện bug, không phải đồng bộ.

## Câu hỏi nối tiếp

- **`entry.setValue` khi duyệt `HashMap` có ném CME không?** Không, vì không đổi cấu trúc.
- **Duyệt `CopyOnWriteArrayList` có thấy phần tử vừa thêm không?** Không, iterator duyệt trên snapshot lúc tạo.
- **Bẫy:** "CME chỉ xảy ra khi có nhiều thread." Đa số trường hợp là một thread sửa collection trong lúc đang duyệt nó.
