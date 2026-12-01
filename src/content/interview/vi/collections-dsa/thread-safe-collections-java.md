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
---

## Trả lời ngắn

**`HashMap` không thread-safe**; **`Hashtable`/`synchronizedMap`** an toàn nhưng **khoá cả map**. **`ConcurrentHashMap`** khoá theo bucket, đọc không khoá: **lựa chọn mặc định**. **`CopyOnWriteArrayList`** copy mảng khi ghi, chỉ hợp **đọc rất nhiều, ghi rất ít**.

```mermaid
flowchart TD
  N["Dữ liệu dùng chung<br/>giữa nhiều thread?"] -->|"Không"| H["HashMap"]
  N -->|"Map, có ghi"| C["ConcurrentHashMap<br/>compute / merge"]
  N -->|"List, ghi rất ít"| W["CopyOnWriteArrayList"]
  N -->|"Producer–consumer"| B["BlockingQueue<br/>có giới hạn"]
```

**3 ý phải nói:**

1. **`HashMap`** nhiều thread ghi có thể mất entry, sai `size` (Java 7 còn lặp vô hạn khi resize); **`Hashtable`/`synchronizedMap`** khoá **cả map**.
2. **`ConcurrentHashMap`** là mặc định cho map chia sẻ; dùng **`putIfAbsent`/`compute`/`merge`** cho thao tác nguyên tử.
3. **`CopyOnWriteArrayList`** cho **đọc nhiều, ghi hiếm**; producer–consumer dùng **`BlockingQueue` có giới hạn**.

## 1. Năm lựa chọn khác nhau thế nào?

| Loại | Khoá | Iterator | `null` | Dùng khi |
|---|---|---|---|---|
| `HashMap` | không | fail-fast | cho phép | một thread, hoặc chỉ đọc sau khi publish an toàn |
| `Hashtable` | cả map | fail-fast | cấm | legacy, đừng dùng |
| `synchronizedMap` | cả map | phải tự `synchronized` khi duyệt | theo map gốc | bọc nhanh, tải thấp |
| `ConcurrentHashMap` | theo bucket + CAS | weakly consistent | cấm | mặc định cho map chia sẻ |
| `CopyOnWriteArrayList` | khoá khi ghi, copy mảng | snapshot | cho phép | danh sách listener, cấu hình |

## 2. Synchronized collection vẫn race ở đâu?

Mỗi method nguyên tử, nhưng **chuỗi method thì không**:

```java
if (!map.containsKey(k)) map.put(k, v);   // race, kể cả với synchronizedMap
map.putIfAbsent(k, v);                    // nguyên tử trên ConcurrentHashMap
map.merge(k, 1, Integer::sum);            // đếm an toàn
```

## 3. Chọn `ConcurrentHashMap` thay `synchronizedMap` vì sao?

- **Khoá**: `synchronizedMap` dùng một lock cho cả map; `ConcurrentHashMap` (Java 8+) chỉ khoá bucket đang ghi, đọc không khoá.
- **Duyệt**: `synchronizedMap` phải bọc vòng lặp trong `synchronized (map)`, nếu không có thể gặp `ConcurrentModificationException` (fail-fast chỉ cố gắng phát hiện, không đảm bảo). `ConcurrentHashMap` duyệt thoải mái, thấy dữ liệu "gần đúng".
- **Thao tác nguyên tử**: cache nạp một lần cho mỗi key:

```java
cache.computeIfAbsent(userId, id -> loadUser(id));  // mỗi key chỉ gọi loadUser một lần
```

## 4. Producer–consumer dùng queue nào?

**`BlockingQueue` có giới hạn**:
- **`ArrayBlockingQueue`**: một lock, bộ nhớ cố định.
- **`LinkedBlockingQueue(capacity)`**: hai lock tách put/take, throughput cao hơn.

Queue không giới hạn biến consumer chậm thành **`OutOfMemoryError` sau vài giờ**. Queue có giới hạn tạo **backpressure** (áp lực ngược): producer bị chặn (`put`), hoặc bị từ chối nhanh (`offer` có timeout) để trả 429/503.

Vì vậy `ThreadPoolExecutor` trên production nên có **queue bounded** và `RejectedExecutionHandler` rõ ràng.

## Câu hỏi nối tiếp

- **`ConcurrentHashMap.size()` có chính xác không?** Chỉ là ước lượng khi đang có ghi; map lớn dùng `mappingCount()`.
- **Vì sao `ConcurrentHashMap` cấm `null`?** `get(k) == null` phải có nghĩa duy nhất là "không có key"; nếu cho `null`, giữa `get` và `containsKey` thread khác có thể đổi map nên không phân biệt được.
- **Hàm trong `computeIfAbsent` có gì phải tránh?** Nó chạy khi đang giữ khoá bucket: đừng làm việc chậm (HTTP, DB lâu) hay sửa chính map đó bên trong. Việc chậm thì cache `CompletableFuture` thay vì giá trị.
- **`Collections.unmodifiableList` có bất biến không?** Chỉ là view: list gốc đổi thì view đổi theo; muốn bất biến thật dùng `List.copyOf`.
- **Bẫy:** "Dùng `ConcurrentHashMap` là code tự thread-safe." Logic nhiều bước (`get` rồi `put`) vẫn race nếu không dùng thao tác nguyên tử.

::::deep[Hashtable còn gì đáng nói, map có thứ tự cho nhiều thread]
- `Hashtable` có từ Java 1.0, mọi method `synchronized`, cấm key/value `null`, capacity mặc định 11, index tính bằng `%` chứ không phải `& (n - 1)`. Từ Java 1.2 nó cài `Map`, nhưng chỉ nên gặp trong code cũ.
- Cần map **có thứ tự** cho nhiều thread: `ConcurrentSkipListMap` / `ConcurrentSkipListSet` (O(log n), không khoá khi đọc). Bọc `TreeMap` bằng `synchronizedMap` thì quay lại một lock cho cả map.
- `ConcurrentHashMap` Java 7 chia 16 segment, mỗi segment một lock; từ Java 8 bỏ segment, khoá theo bucket và CAS khi bucket rỗng.
::::
