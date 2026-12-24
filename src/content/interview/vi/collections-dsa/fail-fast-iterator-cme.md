---
title: "ConcurrentModificationException xảy ra khi nào, và iterator fail-fast khác fail-safe thế nào?"
level: mid
access: pro
order: 410
subtopic: concurrent-collections
tags: [collections, iterator, concurrency]
posts: [treemap-comparator-va-iterator, java-collections-list-set-map]
related: [arraylist-vs-linkedlist, thread-safe-collections-java, concurrenthashmap-internals]
quiz:
  question: "Chỉ một thread chạy `for (String s : list) if (s.isEmpty()) list.remove(s);` trên `ArrayList`. Thường xảy ra gì, và sửa thế nào?"
  options:
    - "Chạy đúng vì chỉ có một thread nên không có gì cần sửa"
    - "Lỗi biên dịch; trong for-each phải dùng vòng `for` theo index"
    - "CME; dùng `list.removeIf(String::isEmpty)`"
    - "Lỗi race giữa các bước; bọc list bằng `Collections.synchronizedList`"
  answer: 2
  why: "`list.remove` đổi `modCount` ngoài iterator nên `next()` ném CME, kể cả khi chỉ có một thread. `synchronizedList` không giúp gì vì đây không phải lỗi đa luồng."
  wrong:
    - "CME không cần hai thread: `list.remove` sửa list ngoài iterator, nên lần `next()` kế tiếp ném lỗi."
    - "Code này compile bình thường; lỗi chỉ lộ ra lúc chạy. Compiler không kiểm tra việc sửa list trong for-each."
    - "Chỉ có một thread nên không có race nào. `synchronizedList` vẫn ném CME y như cũ."
---

## Trả lời ngắn

Iterator **fail-fast** nhớ **số lần collection bị sửa** (`modCount`) lúc tạo. Collection bị thêm/xoá **không qua iterator** thì `next()` ném **`ConcurrentModificationException`**, kể cả khi **chỉ có một thread**.

```mermaid
flowchart TD
  I["Tạo iterator<br/>nhớ modCount"] --> L["list.remove(x)<br/>trong for-each"]
  L -->|"modCount tăng"| N["next() thấy lệch"]
  N --> E["ConcurrentModificationException"]
  I --> R["it.remove() hoặc removeIf"]
  R -->|"cập nhật cả hai"| K["Không lỗi"]
```

**3 ý phải nói:**

1. Xoá trong for-each là lỗi hay gặp nhất.
2. Dùng `removeIf` hoặc `iterator.remove()`.
3. Fail-fast không bảo vệ đa luồng.

## 1. Xoá khi duyệt cho đúng thế nào?

Giống đang đếm người xếp hàng mà có người chen ra: người đếm phát hiện số lượng đổi và dừng lại.

```java
for (String s : list) if (s.isEmpty()) list.remove(s);   // CME
list.removeIf(String::isEmpty);                          // đúng
Iterator<String> it = list.iterator();
while (it.hasNext()) if (it.next().isEmpty()) it.remove();   // đúng
```

## 2. Fail-fast khác fail-safe thế nào?

| Loại | Ví dụ | Khi bị sửa lúc duyệt |
|---|---|---|
| Fail-fast | `ArrayList`, `HashMap` | ném CME |
| Fail-safe | `CopyOnWriteArrayList`, `ConcurrentHashMap` | duyệt bản chụp hoặc dữ liệu đang có, không ném |

## 3. Fail-fast có bảo vệ đa luồng không?

Không. CME chỉ là "cố gắng phát hiện", không bảo đảm. Nhiều thread cùng ghi thì phải dùng collection an toàn luồng.

## Câu hỏi nối tiếp

- **Vì sao xoá phần tử áp chót lại không lỗi?** `hasNext()` trả `false` ngay nên vòng lặp kết thúc trước khi `next()` kiểm tra.
- **`synchronizedList` có sửa được lỗi này không?** Không, đây không phải lỗi đa luồng.
- **Bẫy:** "CME chỉ xảy ra khi nhiều thread." Một thread xoá trong for-each cũng gây ra.
