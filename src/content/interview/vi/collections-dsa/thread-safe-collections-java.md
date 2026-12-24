---
title: "HashMap, Hashtable, synchronizedMap, ConcurrentHashMap và CopyOnWriteArrayList khác nhau thế nào khi dùng đa luồng?"
level: mid
access: pro
order: 420
subtopic: concurrent-collections
tags: [collections, concurrency, thread-safety]
posts: [java-collections-list-set-map, java-collections-ben-trong-jdk]
related: [concurrenthashmap-internals, fail-fast-iterator-cme, stack-queue-arraydeque, map-compute-merge-methods]
quiz:
  question: "Map đếm lượt xem được nhiều thread cùng cập nhật. Cách nào đúng?"
  options:
    - "`ConcurrentHashMap` với `map.merge(key, 1, Integer::sum)`"
    - "`HashMap` với `map.put(key, map.get(key) + 1)`, vì `put` nguyên tử"
    - "`ConcurrentHashMap` với `map.put(key, map.getOrDefault(key, 0) + 1)`"
    - "`Collections.synchronizedMap` với `get` rồi `put`, vì từng method đã khoá"
  answer: 0
  why: "`merge` trên `ConcurrentHashMap` gộp với giá trị cũ một cách nguyên tử. Ghép `get` rồi `put` vẫn race, kể cả khi từng method riêng lẻ đều thread-safe."
  wrong:
    - "`HashMap` không thread-safe và `put` không nguyên tử; ghi đồng thời có thể mất update hoặc hỏng cấu trúc map."
    - "Từng method thread-safe, nhưng giữa `getOrDefault` và `put` thread khác chen vào được, nên vẫn mất lượt đếm."
    - "Khoá được nhả giữa `get` và `put`, nên hai thread cùng đọc một giá trị rồi ghi đè nhau."
---

## Trả lời ngắn

**`HashMap` không an toàn** khi nhiều thread ghi. **`synchronizedMap`** an toàn nhưng **khoá cả map**. **`ConcurrentHashMap`** khoá từng bucket: **lựa chọn mặc định**.

```mermaid
flowchart TD
  N["Dữ liệu dùng chung<br/>giữa nhiều thread?"] -->|"Không"| H["HashMap"]
  N -->|"Map, có ghi"| C["ConcurrentHashMap<br/>compute / merge"]
  N -->|"List, ghi rất ít"| W["CopyOnWriteArrayList"]
  N -->|"Producer–consumer"| B["BlockingQueue<br/>có giới hạn"]
```

**3 ý phải nói:**

1. Dùng `merge`, `compute` cho thao tác nguyên tử.
2. `CopyOnWriteArrayList`: đọc nhiều, ghi hiếm.
3. Producer–consumer dùng `BlockingQueue` có giới hạn.

## 1. Các lựa chọn khác nhau thế nào?

Giống phòng họp: `synchronizedMap` khoá cả phòng, mỗi lần một người; `ConcurrentHashMap` khoá từng ghế, nhiều người làm cùng lúc.

| Loại | Cách an toàn | Hợp khi |
|---|---|---|
| `synchronizedMap` | một khoá cho cả map | ít thread |
| `ConcurrentHashMap` | khoá từng bucket | mặc định |
| `CopyOnWriteArrayList` | copy mảng khi ghi | đọc nhiều, ghi rất ít |
| `ArrayBlockingQueue` | khoá + chờ | producer–consumer |

## 2. Vẫn bị race ở đâu?

Từng method an toàn, nhưng ghép hai method thì không: giữa `get` và `put`, thread khác có thể chen vào.

```java
map.put(k, map.get(k) + 1);       // race: mất lượt đếm
map.merge(k, 1, Integer::sum);    // đúng, nguyên tử
```

## 3. Producer–consumer dùng queue nào?

`ArrayBlockingQueue` hoặc `LinkedBlockingQueue` **có giới hạn**: đầy thì producer chờ, nên bộ nhớ không phình mãi.

## Câu hỏi nối tiếp

- **`HashMap` nhiều thread ghi bị gì?** Mất entry, sai `size`; Java 7 còn có thể lặp vô hạn khi resize.
- **Duyệt `synchronizedList` cần gì?** Bọc vòng lặp trong `synchronized (list)`.
- **Bẫy:** "Collection thread-safe thì code dùng nó cũng an toàn." Ghép nhiều method vẫn race.
