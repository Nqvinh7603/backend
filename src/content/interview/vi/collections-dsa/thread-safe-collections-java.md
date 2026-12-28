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

`HashMap` hỏng khi nhiều thread cùng ghi. `Hashtable` và `synchronizedMap` an toàn nhưng khoá cả map. `ConcurrentHashMap` khoá từng bucket, nên chọn mặc định.

```mermaid
flowchart TD
  N["Dữ liệu dùng chung<br/>giữa nhiều thread?"] -->|"Không"| H["HashMap"]
  N -->|"Map, có ghi"| C["ConcurrentHashMap<br/>compute / merge"]
  N -->|"List, ghi rất ít"| W["CopyOnWriteArrayList"]
  N -->|"Producer–consumer"| B["BlockingQueue<br/>có giới hạn"]
```

**3 ý phải nói:**

1. Đếm, cộng dồn: `merge`, `compute`.
2. `CopyOnWriteArrayList`: đọc nhiều, ghi hiếm.
3. Producer–consumer: `BlockingQueue` có giới hạn.

## 1. Đếm bằng `merge` để tránh race condition

Bài viết số 7 đang có 41 lượt xem, hai người mở cùng lúc. Thread nào cũng đọc ra 41 và ghi lại 42, thế là mất một lượt. Đổi sang `ConcurrentHashMap` mà giữ nguyên dòng đầu dưới đây thì vẫn mất:

```java
map.put(k, map.getOrDefault(k, 0) + 1);   // race: mất lượt đếm
map.merge(k, 1, Integer::sum);            // đúng, nguyên tử
```

Từng method an toàn, còn khoảng giữa lúc đọc và lúc ghi thì không ai giữ. `merge` làm cả hai việc trong một lần khoá bucket.

## 2. Khoá cả map và khoá từng bucket

`Hashtable` có từ Java 1.0, method nào cũng `synchronized`. `Collections.synchronizedMap` bọc một map có sẵn và cũng dùng một khoá chung. Với cả hai, một thread đang đọc thì các thread khác phải chờ.

`ConcurrentHashMap` đọc không cần khoá, ghi chỉ khoá bucket đang sửa, nên hai key ở hai bucket ghi song song được. Code mới cứ chọn nó. Đổi lại, nó không nhận key hay value `null`.

## 3. `CopyOnWriteArrayList` và `BlockingQueue`

`CopyOnWriteArrayList` chép lại cả mảng mỗi lần ghi, còn người đọc thì khỏi khoá. Danh sách listener đăng ký lúc khởi động rất hợp, danh sách ghi liên tục thì đừng.

Một bên tạo việc, một bên xử lý thì dùng `ArrayBlockingQueue`, hoặc `LinkedBlockingQueue` có truyền sức chứa. Hàng đầy thì bên tạo việc phải chờ ở `put`, bộ nhớ không phình mãi.

## Câu hỏi nối tiếp

- **Nhiều thread ghi `HashMap` thì bị gì?** Mất entry, sai `size`. Java 7 còn có thể lặp vô hạn khi resize.
- **Duyệt `synchronizedList` cần gì?** Bọc cả vòng lặp trong `synchronized (list)`.
- **Bẫy:** Đổi sang collection thread-safe rồi yên tâm luôn. Chỗ nào gọi hai method nối nhau vẫn race, phải tìm method gộp như `merge`, `putIfAbsent`.
