---
title: "Bên trong Java Collections: ArrayList, LinkedList, ArrayDeque và HashMap"
description: "ArrayList tăng kích thước thế nào, vì sao LinkedList và Stack hiếm khi là lựa chọn đúng, HashMap tính hash, treeify và resize ra sao, Sequenced Collections của Java 21, bảng Big-O tổng hợp, và tự viết lại ArrayList, LinkedList."
date: 2026-11-17
area: dsa
level: senior
access: pro_only
kind: concept
series: backend-fundamentals
tags: [arraylist, hashmap, arraydeque, amortized-analysis, load-factor, sequenced-collections]
---

> Cụm bài **Cấu trúc dữ liệu**: [1. Array, Linked List, Stack, Queue](/posts/cau-truc-du-lieu) · [2. List, Set, Map](/posts/java-collections-list-set-map) · [3. TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator) · **4. Bên trong ArrayList, HashMap**

:::summary
```mermaid
flowchart LR
  K["key.hashCode()"] --> M["h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> T["table[index]"]
  T --> B1["Node"] --> B2["Node"]
  T -. "bucket >= 8 và table >= 64" .-> RB["Cây đỏ-đen"]
```

- `ArrayList`: mảng cấp phát lazy, 10 ô ở lần `add` đầu, đầy thì tăng ~1,5 lần; `add` cuối là O(1) **amortized**.
- `LinkedList` thường thua cả khi chèn giữa: tìm vị trí vẫn O(n), mỗi node ~24 byte, rải rác trong heap.
- Stack và queue dùng `ArrayDeque` (mảng vòng), không dùng `Stack` (kế thừa `Vector`, mọi method `synchronized`).
- `HashMap`: index = `hash & (n - 1)`; bucket ≥ 8 node và table ≥ 64 thì thành cây; vượt 0,75 thì gấp đôi.
- Key mutable: đổi field tham gia `hashCode` sau `put` thì không `get` lại được.

**Đọc tiếp nếu:** bạn sắp phỏng vấn senior Java, hoặc từng thấy `HashMap.get` trả `null` cho key vừa `put`.
:::

::::sheet
### ArrayList tăng kích thước
`ArrayList` là một mảng cấp phát **lazy**; đầy thì tạo mảng lớn hơn ~1.5 lần rồi copy sang. Thêm vào cuối là **O(1) amortized** (trung bình trên cả chuỗi), riêng lần resize là O(n).

```java
var list = new ArrayList<String>(); // chưa cấp phát
list.add("a");          // tạo mảng 10 ô
// đầy: newCap = old + (old >> 1), Arrays.copyOf
// 10 → 15 → 22 → 33 ...
var big = new ArrayList<String>(10_000); // biết trước
```

### Vì sao LinkedList hiếm khi đúng
`LinkedList` là danh sách liên kết đôi. Chèn giữa vẫn phải **tìm vị trí O(n)**, mỗi node tốn thêm bộ nhớ và nằm rải rác, nên CPU cache kém.

| | ArrayList | LinkedList |
| --- | --- | --- |
| `get(i)` | O(1) | O(n) |
| Bộ nhớ mỗi phần tử | 4 byte tham chiếu | ~24 byte node |
| Chèn giữa | O(n) dịch mảng | O(n) tìm + O(1) nối |

### Dùng ArrayDeque, đừng dùng Stack
`Stack` kế thừa `Vector`: mọi method `synchronized` và lộ `get(i)`, phá LIFO. **`ArrayDeque`** là mảng vòng, thêm xoá hai đầu O(1), không tạo node.

- Stack: `push`, `pop`; queue: `offer`, `poll`
- `ArrayDeque` không cho `null`, không thread-safe
- Đa luồng: `ArrayBlockingQueue`, `LinkedBlockingQueue`
- Production: queue **có giới hạn** để có backpressure

### HashMap bên trong
Mảng **bucket** luôn là lũy thừa 2; hash của key chọn bucket. Vượt load factor **0.75** thì table gấp đôi.

```mermaid
flowchart TD
  K["key.hashCode()"] --> M["Trộn: h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> B["Bucket: linked list"]
  B -->|"≥ 8 node, table ≥ 64"| T["Cây đỏ-đen O(log n)"]
```

### Chọn collection nào
Biết cấu trúc bên dưới là suy ra chi phí. `LinkedList` chỉ rẻ khi đã đứng sẵn ở vị trí cần sửa (qua `ListIterator`).

| Cần | Dùng | Chi phí |
| --- | --- | --- |
| Truy cập theo index | `ArrayList` | O(1) |
| Stack, queue | `ArrayDeque` | O(1) amortized |
| Tìm theo key | `HashMap` | O(1) trung bình |
| Key có thứ tự | `TreeMap` | O(log n) |

### Ghi nhớ
- Tăng theo cấp số nhân thì O(1) amortized; `+10` mỗi lần là O(n²).
- `HashMap` không thread-safe: dùng `ConcurrentHashMap`.
- `LinkedHashMap` + `removeEldestEntry` là LRU cache đơn giản.
- Java 21: `getFirst()`, `getLast()`, `reversed()` cho `List`.
### Điểm phỏng vấn
- Vì sao `add` là O(1) amortized? → Tăng 1.5 lần, tổng chi phí copy vẫn O(n).
- `hashCode()` luôn trả một số? → Mọi key dồn một bucket, chậm hẳn.
- Vì sao bounded queue? → Có backpressure, tránh `OutOfMemoryError` khi consumer chậm.
### Lỗi thường gặp
- Dùng object mutable làm key, đổi field trong `hashCode` thì không `get` lại được.
- Gọi `add` trên `List.of(...)` hoặc `Arrays.asList(...)`: `UnsupportedOperationException`.
- Dựa vào `ConcurrentModificationException` để đảm bảo đúng đắn đa luồng.
::::

::::lab
**Nhiệm vụ:** Dựng index 100.000 tài khoản trong bộ nhớ cho MiniWallet (Phase 0, `wallet-core`, package `miniwallet.core.index`), đo tra cứu với key tốt và key `hashCode` hằng, rồi gặp `ConcurrentModificationException`.

**Tự viết:** các key, `AccountIndex`, `IndexBench` · **Được nhờ agent:** đo thời gian, sinh dữ liệu.

1. Tạo `record AccountId(String value)` và `AccountIndex<K>` bọc `HashMap<K, Account>`, có `add`, `find(String id)`, `removeEmpty()`.
2. Tạo hai key xấu có `hashCode()` luôn trả 42: `BadComparableId` implements `Comparable`, `BadId` thì không.
3. Viết `IndexBench <n> <mode>`: `put` n tài khoản, rồi 10.000 lần `find`; in thời gian từng phần.
4. Chạy `good` và `badComparable` với n = 100.000; giải thích vì sao bucket thành cây đỏ-đen vẫn nhanh.
5. Viết `removeEmpty` bằng `values().removeIf(...)` và một bản `for`-each gọi `map.remove`; test bản sau bằng `assertThrows`.

### Kết quả phải thấy
```text
good          n=100,000  put all 38 ms  10,000 gets 13 ms
badComparable n=100,000  put all 173 ms  10,000 gets 42 ms
removeEmpty: 10000 removed, size 90000
removeEmptyBroken:
Exception in thread "main" java.util.ConcurrentModificationException
	at java.base/java.util.HashMap$HashIterator.nextNode(HashMap.java:1605)
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
```

### Thử phá
Chạy mode `bad`: key không `Comparable` nên cây không biết rẽ nhánh nào, mỗi `get` duyệt gần hết bucket. Máy tham chiếu đo `put all 282,434 ms  10,000 gets 8,901 ms` (gần 5 phút); `n=20000` thì `put all 2,954 ms`.

### Agent hỏi lại bạn
- Vì sao chỉ treeify khi bucket từ 8 node và bảng từ 64 ô?
- `removeIf` tránh CME thế nào? Với `ConcurrentHashMap`, vòng `for` đó chạy ra sao?
- Key sai cả `hashCode` lẫn `equals` thì index hỏng khác hôm nay thế nào?
::::

## 1. Vấn đề

Cache phiên đăng nhập dùng `HashMap<Session, User>` với `Session` có field `lastSeen` tham gia `hashCode`. Mỗi lần cập nhật `lastSeen`, entry "biến mất": `get` trả `null`, map phình lên **2 triệu entry** không ai lấy lại được, rồi `OutOfMemoryError`.

## 2. Ý chính

Mỗi collection là một cấu trúc cụ thể: mảng, mảng vòng, danh sách liên kết, bảng băm. Biết cấu trúc là suy ra được chi phí và bẫy.

| Cấu trúc | Bên trong | Bẫy |
| --- | --- | --- |
| `ArrayList` | mảng, đầy thì tạo mảng `old + (old >> 1)` rồi copy | lần resize tốn O(n): spike latency |
| `LinkedList` | node đôi (item, next, prev) | `get(i)` O(n); cache kém; GC vất vả |
| `ArrayDeque` | mảng vòng, `head`/`tail` chạy vòng | không nhận `null` |
| `HashMap` | mảng bucket lũy thừa 2, list hoặc cây trong bucket | key mutable; `hashCode()` hằng số dồn mọi key vào một bucket |

Tăng theo cấp số nhân nên tổng copy cho n lần `add` là O(n). Tăng theo hằng số cộng (`+10` mỗi lần) mới sai: O(n²).

### 2.1 Dùng gì khi nào?

| Cần | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `ArrayList` | truy cập index, thêm cuối, biết trước kích thước thì `new ArrayList<>(n)` | chèn xoá đầu liên tục |
| `ArrayDeque` | stack, queue một luồng | cần `null` hay đa luồng |
| `HashMap` | tìm theo key, O(1) trung bình | đa luồng: `ConcurrentHashMap` |
| `TreeMap` | key có thứ tự, range | chỉ cần tìm chính xác |
| `ArrayBlockingQueue` | producer/consumer có **backpressure** | queue không giới hạn: dồn việc tới OOM |

`List.of(...)` immutable; `Arrays.asList(...)` có kích thước cố định và bọc mảng gốc.

## 3. Trong Java

Key immutable, queue có giới hạn, stack bằng `ArrayDeque`.

```java
record SessionKey(String id) {}                       // record: equals, hashCode theo id, bất biến
Map<SessionKey, User> sessions = new HashMap<>();
sessions.put(new SessionKey("s1"), user);
sessions.get(new SessionKey("s1"));                   // user

Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2);
stack.pop();                                          // 2

BlockingQueue<Job> jobs = new ArrayBlockingQueue<>(1_000);
jobs.offer(job, 100, TimeUnit.MILLISECONDS);          // false khi đầy: báo quá tải thay vì OOM

List<Integer> ids = new ArrayList<>(10_000);          // biết trước: không resize
ids.add(42);
ids.getLast();                                        // Java 21, thay ids.get(ids.size() - 1)
```

Ngôn ngữ khác: Go `map` và slice (`append` cũng tăng theo cấp số nhân); Python `dict` và `list` cùng ý tưởng.

::::deep[HashMap và ArrayList: chi tiết hay bị hỏi]
- Hash được trộn bằng `h ^ (h >>> 16)` vì `& (n - 1)` chỉ lấy các bit thấp. Table luôn lũy thừa 2 để dùng `&` thay cho `%`.
- Resize gấp đôi: mỗi entry hoặc giữ index, hoặc dịch thêm đúng `oldCapacity`; không cần tính lại hash.
- Table nhỏ hơn 64 thì resize thay vì treeify; cây giảm còn 6 node thì về lại list. Cho phép một key `null` (bucket 0).
- Nhiều luồng cùng `put` vào `HashMap` có thể mất dữ liệu.
- `ArrayList.remove(index)` dịch phần tử bằng `System.arraycopy` rồi gán ô cuối `null`; tự viết mà quên bước này là memory leak.
- `modCount` cho iterator **fail-fast**: sửa list khi đang duyệt ném `ConcurrentModificationException`. Đó là cơ chế lộ bug, không phải đồng bộ.
- `ArrayList<Integer>` tốn hơn `int[]` nhiều lần do boxing (mỗi `Integer` ~16 byte).
::::

## 4. Làm việc với AI

**Giao cho AI:** chọn collection theo mẫu truy cập, test hiệu năng với JMH, cài lại một cấu trúc để học.

**Tự kiểm trong code AI viết:**

- [ ] Key của `HashMap`, phần tử của `HashSet` immutable (record, `String`).
- [ ] Không dùng `Stack`, `Vector`, `Hashtable` trong code mới.
- [ ] Queue giữa producer và consumer có giới hạn.
- [ ] `HashMap` không bị nhiều thread cùng ghi.
- [ ] Không sửa collection trong for-each; dùng `removeIf` hoặc `Iterator.remove()`.

## 5. Bài tập

### Bài 1: Duyệt `ArrayList` tự viết

AI viết, mô tả "đã test add một phần tử". Tìm lỗi, nêu test chứng minh, sửa.

```java
class MyList {
    private Object[] array = new Object[0];
    private int size, capacity;
    void add(Object e) {
        if (size == capacity) array = Arrays.copyOf(array, array.length + 1);
        array[size++] = e;
    }
}
```

::::deep[Lời giải Bài 1]
- `capacity` không bao giờ được gán, luôn 0. Lần đầu `size == capacity` đúng, mảng lên 1 ô. Lần hai `size = 1 ≠ 0` nên không tăng, `array[1]` ném `ArrayIndexOutOfBoundsException`.
- Tăng thêm 1 ô mỗi lần (nếu sửa đúng điều kiện) là tăng hằng số: n lần `add` tốn O(n²) copy.

Test: `add` 3 phần tử rồi kiểm `size() == 3`; và một test 100.000 phần tử đo thời gian.

Sửa: bỏ `capacity`, so `size == array.length`; tăng `Math.max(10, old + (old >> 1))`; dùng generic `<E>`.
::::

### Bài 2: Đọc sự cố map phình to

Sau release, heap tăng đều 200 MB mỗi giờ; histogram: `HashMap$Node` tăng không ngừng, nằm trong `SessionCache.map`. Code: `map.put(session, user)` khi đăng nhập, `session.touch()` (cập nhật `lastSeen`) mỗi request, `map.get(session)` để kiểm tra. Chẩn đoán, sửa.

::::deep[Lời giải Bài 2]
**Chẩn đoán:** `lastSeen` tham gia `hashCode`. Sau `touch()`, hash đổi, `get` tìm sai bucket và trả `null`; code đăng nhập lại và `put` thêm entry mới. Entry cũ vẫn bị map giữ nhưng không ai lấy được: memory leak.

**Sửa:** key là `record SessionKey(String id)`, immutable; `lastSeen` nằm trong value. Dùng cache có giới hạn và TTL (Caffeine) thay cho `HashMap` trần. Thêm test: `put`, đổi trạng thái, `get` vẫn ra.
::::

## Tóm tắt

- `ArrayList` tăng ~1,5 lần nên `add` cuối O(1) amortized.
- `LinkedList` hiếm khi đúng; stack và queue dùng `ArrayDeque`.
- `HashMap`: `hash & (n - 1)`, cây khi bucket ≥ 8 và table ≥ 64, gấp đôi khi vượt 0,75.
- Key phải immutable; đa luồng dùng `ConcurrentHashMap`.
- Queue production có giới hạn để có backpressure.

Đọc thêm: [Phần 3: TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| amortized | /ˈæmərtaɪzd/ | chi phí trung bình (khấu hao) | "Appending to an ArrayList is amortized O(1)." |
| capacity | /kəˈpæsəti/ | sức chứa | "Capacity is the length of the backing array, size is how many elements it holds." |
| resize / grow | /riːˈsaɪz/ | tăng kích thước | "When the array is full, it grows by about fifty percent." |
| collision | /kəˈlɪʒən/ | va chạm (trùng bucket) | "Collisions are chained in a bucket and treeified when they get long." |
| load factor | /loʊd ˈfæktər/ | hệ số tải | "The default load factor of 0.75 trades memory for fewer collisions." |
| bucket | /ˈbʌkɪt/ | ô chứa trong bảng băm | "The key's hash decides which bucket it lands in." |
| thread-safe | /θrɛd seɪf/ | an toàn đa luồng | "HashMap isn't thread-safe; use ConcurrentHashMap instead." |
| backpressure | /ˈbækˌprɛʃər/ | áp lực ngược | "A bounded queue gives us backpressure when consumers fall behind." |
| boxing | /ˈbɑːksɪŋ/ | đóng gói primitive thành object | "A List of Integer has boxing overhead compared with an int array." |
