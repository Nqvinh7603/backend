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

Iterator fail-fast nhớ số lần collection bị sửa (`modCount`). Thêm hay xoá không qua nó thì `next()` ném `ConcurrentModificationException` (CME), dù chỉ một thread. Fail-safe thì không ném.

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

## 1. Stack trace dừng ở `ArrayList$Itr.next`

Log báo `ConcurrentModificationException`, dòng code bị chỉ tới là một vòng for-each trông vô hại. For-each thật ra chạy bằng iterator. `list.remove(s)` làm `modCount` của list tăng, còn iterator vẫn giữ con số cũ, nên lần `next()` kế tiếp thấy lệch và ném lỗi.

```java
for (String s : list) if (s.isEmpty()) list.remove(s);   // CME
list.removeIf(String::isEmpty);                          // đúng
Iterator<String> it = list.iterator();
while (it.hasNext()) if (it.next().isEmpty()) it.remove();   // đúng
```

Chọn `removeIf` cho gọn. Dùng `it.remove()` khi trong vòng lặp còn việc khác phải làm với phần tử đó.

## 2. `CopyOnWriteArrayList` và `ConcurrentHashMap` không ném

`CopyOnWriteArrayList` duyệt trên bản chụp lúc tạo iterator, phần tử thêm sau đó không hiện ra. Mỗi lần ghi nó copy cả mảng, nên chỉ hợp khi đọc nhiều mà ghi rất ít.

`ConcurrentHashMap` duyệt thẳng trên dữ liệu đang có, nên thay đổi giữa chừng có thể thấy hoặc không. Tài liệu Java gọi kiểu này là weakly consistent; "fail-safe" chỉ là tên quen miệng khi phỏng vấn.

## 3. Hai thread cùng ghi thì đừng chờ CME báo

CME không được bảo đảm. Hai thread cùng sửa một `ArrayList` có thể ra CME, cũng có thể lặng lẽ mất phần tử. Nhiều thread cùng ghi thì dùng collection an toàn luồng ngay từ đầu, và đừng viết code bắt CME để chạy tiếp.

## Câu hỏi nối tiếp

- **Vì sao xoá phần tử áp chót lại không lỗi?** Size giảm đúng bằng vị trí đang đứng, `hasNext()` trả `false` nên vòng lặp kết thúc trước khi `next()` kiểm tra. Phần tử cuối bị bỏ qua.
- **`synchronizedList` có sửa được lỗi này không?** Không, đây không phải lỗi đa luồng.
- **Bẫy:** Chữ "Concurrent" trong tên khiến nhiều người đi tìm thread thứ hai và thêm lock, rồi lỗi vẫn y nguyên.
