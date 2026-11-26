---
title: "HashMap, Hashtable, synchronizedMap, ConcurrentHashMap và CopyOnWriteArrayList khác nhau thế nào khi dùng đa luồng?"
level: mid
access: pro
order: 210
tags: [collections, concurrency, thread-safety]
posts: [java-collections-list-set-map, java-collections-ben-trong-jdk]
related: [concurrenthashmap-internals, fail-fast-iterator-cme, stack-queue-arraydeque, map-compute-merge-methods]
---

## Trả lời ngắn

`HashMap` không thread-safe: nhiều thread cùng ghi có thể mất entry, sai `size`, và ở Java 7 còn tạo vòng lặp vô hạn khi resize. `Hashtable` và `Collections.synchronizedMap` an toàn nhưng khoá **toàn bộ map** cho mỗi thao tác. `ConcurrentHashMap` khoá theo bucket, đọc không khoá, có thao tác nguyên tử như `compute`/`merge` — là lựa chọn mặc định. `CopyOnWriteArrayList` copy cả mảng khi ghi, chỉ hợp với dữ liệu đọc rất nhiều, ghi rất ít.

## Giải thích sâu

| | Khoá | Iterator | null | Dùng khi |
|---|---|---|---|---|
| `HashMap` | không | fail-fast | cho phép | một thread / chỉ đọc sau khi publish an toàn |
| `Hashtable` | cả map | fail-fast | cấm | legacy, đừng dùng |
| `synchronizedMap` | cả map | phải tự `synchronized` khi duyệt | theo map gốc | bọc nhanh, tải thấp |
| `ConcurrentHashMap` | theo bucket + CAS | weakly consistent | cấm | mặc định cho map chia sẻ |
| `CopyOnWriteArrayList` | khoá khi ghi, copy mảng | snapshot | cho phép | danh sách listener, cấu hình |

### Synchronized collection vẫn có race

Mỗi method nguyên tử, nhưng **chuỗi** method thì không:

```java
if (!map.containsKey(k)) map.put(k, v);   // race, kể cả với synchronizedMap
map.putIfAbsent(k, v);                    // nguyên tử trên ConcurrentHashMap
map.merge(k, 1, Integer::sum);            // đếm an toàn
```

### Producer–consumer: chọn queue nào

Dùng `BlockingQueue` **có giới hạn**: `ArrayBlockingQueue` (một lock, bộ nhớ cố định) hoặc `LinkedBlockingQueue(capacity)` (hai lock tách put/take, throughput cao hơn). Queue không giới hạn biến sự chậm của consumer thành `OutOfMemoryError` sau vài giờ; queue có giới hạn tạo **backpressure**: producer bị chặn (`put`), hoặc bị từ chối nhanh (`offer` với timeout) để trả 429/503. Đó cũng là lý do `ThreadPoolExecutor` trong production nên có queue bounded và `RejectedExecutionHandler` rõ ràng.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: `ConcurrentHashMap.size()` chính xác không? Chỉ là ước lượng khi đang có ghi; dùng `mappingCount()` cho map lớn.
- `Collections.unmodifiableList` chỉ là view: list gốc đổi thì view đổi theo; muốn bất biến thật dùng `List.copyOf`.
- **Hiểu lầm thường gặp:** dùng `ConcurrentHashMap` là code tự động thread-safe. Logic gồm nhiều bước (`get` rồi `put`) vẫn race nếu không dùng thao tác nguyên tử.
