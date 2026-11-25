---
title: "Bên trong Java Collections: ArrayList, LinkedList, ArrayDeque và HashMap"
description: "ArrayList tăng kích thước thế nào, vì sao LinkedList và Stack hiếm khi là lựa chọn đúng, HashMap tính hash, treeify và resize ra sao, Sequenced Collections của Java 21, bảng Big-O tổng hợp, và tự viết lại ArrayList, LinkedList."
date: 2026-11-17
area: dsa
level: senior
kind: concept
series: backend-fundamentals
tags: [arraylist, hashmap, arraydeque, amortized-analysis, load-factor, sequenced-collections]
---

> Cụm bài **Cấu trúc dữ liệu**: [1. Array, Linked List, Stack, Queue](/posts/cau-truc-du-lieu) · [2. List, Set, Map](/posts/java-collections-list-set-map) · [3. TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator) · **4. Bên trong ArrayList, HashMap**

Dùng `ArrayList` và `HashMap` thì ai cũng biết; phỏng vấn senior hỏi tiếp chúng chạy thế nào bên trong JDK. Bài này giải thích `add` tốn bao nhiêu khi mảng đầy, vì sao `LinkedList` và `Stack` hiếm khi đúng, `HashMap` xử lý trùng bucket ra sao, rồi tự viết lại `ArrayList`, `LinkedList`. Nên đọc trước [phần 1](/posts/cau-truc-du-lieu), [phần 2](/posts/java-collections-list-set-map) và [phần 3](/posts/treemap-comparator-va-iterator).

:::summary
- `ArrayList`: mảng cấp phát lười, 10 ô ở lần `add` đầu, đầy thì tăng ~1.5 lần.
- `add` cuối O(1) amortized, riêng lần resize O(n); tăng theo hằng số (`+10`) mới sai: O(n²).
- `LinkedList` thường thua cả khi chèn giữa: tìm vị trí vẫn O(n), mỗi node ~24 byte, rải rác.
- Stack/queue dùng `ArrayDeque` (mảng vòng), không dùng `Stack` (kế thừa `Vector`, mọi method `synchronized`).
- `HashMap`: index = `hash & (n - 1)`; bucket ≥ 8 node, table ≥ 64 thì thành cây đỏ-đen; vượt 0.75 thì gấp đôi.
- Bẫy số 1: key mutable; đổi field tham gia `hashCode` sau `put` thì không `get` lại được.
- Producer/consumer: dùng queue **có giới hạn** để có backpressure, tránh `OutOfMemoryError`.

**Hình dung:** `ArrayList` như dãy ghế liền nhau trong rạp, hết chỗ thì cả nhóm chuyển sang dãy dài hơn; `LinkedList` như ghế rải khắp rạp, mỗi người cầm giấy ghi chỗ người kế tiếp.
:::

::::sheet
### ArrayList tăng kích thước
`ArrayList` là một mảng cấp phát **lười**; đầy thì tạo mảng lớn hơn ~1.5 lần rồi copy sang. Thêm vào cuối là **O(1) amortized** (trung bình trên cả chuỗi), riêng lần resize là O(n).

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
**Nhiệm vụ:** Dựng index 100.000 tài khoản trong bộ nhớ cho MiniWallet (Phase 0, package `miniwallet.core.index`), đo tra cứu với key tốt và key `hashCode` hằng, rồi gặp `ConcurrentModificationException`.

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
- `removeIf` tránh CME thế nào? Với `ConcurrentHashMap` thì sao?
- Key sai `equals` thay vì `hashCode` thì hỏng kiểu gì?
::::

## 1. Bên trong JDK (phần senior hay bị hỏi)

**Ý chính:** mỗi collection là một cấu trúc cụ thể (mảng, mảng vòng, danh sách liên kết, bảng băm); biết cấu trúc là suy ra được chi phí và bẫy.

### 1.1. ArrayList tăng kích thước thế nào

**Ý chính:** đầy thì tạo mảng lớn hơn ~1.5 lần rồi copy; tăng theo cấp số nhân nên thêm vào cuối là O(1) amortized.

| Điểm | Chi tiết |
| --- | --- |
| Cấp phát lười | `new ArrayList<>()` trỏ tới mảng rỗng dùng chung; lần `add` đầu mới tạo **capacity 10** |
| Khi đầy | Capacity mới = `old + (old >> 1)` (≈ 1.5 lần), rồi `Arrays.copyOf` |
| Chi phí | Tổng copy cho n lần `add` là O(n); riêng lần resize tốn O(n), thành "spike" latency |
| Biết trước kích thước | `new ArrayList<>(expectedSize)` hoặc `ensureCapacity(n)` |

::::deep[ArrayList: thread-safety, trimToSize, remove và fail-fast modCount]
- **Không thread-safe**: cần đa luồng thì cân nhắc `Collections.synchronizedList`, `CopyOnWriteArrayList` (đọc rất nhiều, ghi rất ít), hoặc thiết kế để không chia sẻ list.
- Câu "mặc định là 10" đúng con số, nhưng việc cấp phát là lười. **Amortized** (khấu hao) là chi phí trung bình trên cả chuỗi thao tác.
- `trimToSize()` thu mảng về đúng `size` để giảm bộ nhớ.
- `remove(index)` dùng `System.arraycopy` để dịch các phần tử sau sang trái, rồi gán ô cuối bằng `null` để GC thu hồi được object. Quên bước gán `null` này là một kiểu **memory leak** kinh điển khi tự viết cấu trúc dữ liệu.
- `ArrayList` có biến `modCount` đếm số lần bị sửa cấu trúc. Iterator kiểm tra nó để phát hiện list bị sửa trong lúc duyệt, rồi ném `ConcurrentModificationException`. Đây là cơ chế **fail-fast** (báo lỗi sớm để lộ bug), không phải cơ chế đồng bộ: đừng dựa vào nó cho tính đúng đắn đa luồng.
- Với `int` số lượng lớn, `ArrayList<Integer>` tốn hơn `int[]` nhiều lần do **boxing** (bọc giá trị primitive thành object; mỗi `Integer` ~16 byte). Code xử lý số liệu lớn nên dùng mảng primitive hoặc `IntStream`.
::::

### 1.2. LinkedList trong JDK

**Ý chính:** danh sách liên kết đôi; truy cập index vẫn O(n), mỗi phần tử thêm một object node. Chỉ rẻ khi chèn/xoá qua `ListIterator` đang đứng sẵn ở đó.

- Mỗi `Node` (item, next, prev) ~24 byte; `ArrayList` chỉ tốn 4 byte tham chiếu mỗi phần tử.
- Node rải rác trong heap: CPU cache kém, GC vất vả hơn. Làm queue/stack thì `ArrayDeque` tốt hơn.

::::deep[LinkedList: Deque, compressed oops và cache locality]
- `get(i)` đi từ đầu gần hơn: `i < size/2` thì từ `first`, ngược lại từ `last`. Vẫn O(n).
- Là **doubly linked list** (mỗi node trỏ cả node trước và node sau), implement cả `List` lẫn `Deque`.
- Con số 24 byte là với compressed oops (JVM nén tham chiếu 64-bit xuống 4 byte), chưa tính object phần tử.
- Mảng của `ArrayList` nằm liền nhau (cache locality tốt); nhiều object nhỏ làm GC vất vả hơn.
::::

### 1.3. Đừng dùng `Stack`, hãy dùng `ArrayDeque`

**Ý chính:** `Stack` khoá thừa và lộ thao tác theo index; `ArrayDeque` làm stack và queue đều O(1) amortized, không lock, không tạo node.

:::tradeoff[`java.util.Stack` hay `ArrayDeque` để làm stack]{level=mid}
| | `java.util.Stack` | `ArrayDeque` |
| --- | --- | --- |
| Cấu trúc | Class cũ từ Java 1.0, kế thừa `Vector` | **Mảng vòng** (`head`, `tail` chạy vòng quanh mảng) tự tăng kích thước |
| Lock | Mọi method `synchronized`, tốn lock cả khi một luồng | Không lock, không thread-safe |
| LIFO | Lộ `get(i)`, `add(i, e)`, `remove(i)`... | Chỉ hai đầu, O(1) amortized, thân thiện cache |

Javadoc của JDK khuyên dùng `Deque`. `ArrayDeque` **không cho phép `null`**, vì `null` là tín hiệu "rỗng" của `poll`/`peek`.
:::

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1);         // addFirst
stack.pop();           // removeFirst

Deque<Integer> queue = new ArrayDeque<>();
queue.offer(1);        // addLast
queue.poll();          // pollFirst
```

:::tradeoff[Queue có giới hạn hay không giới hạn cho producer/consumer]{level=senior}
Production nên dùng queue **có giới hạn** (`ArrayBlockingQueue`) để có **backpressure**: consumer chậm thì producer bị buộc chậm lại, thay vì dồn việc vào bộ nhớ tới `OutOfMemoryError`.
:::

::::deep[Các queue đa luồng]
| Queue đa luồng | Đặc điểm |
| --- | --- |
| `ArrayBlockingQueue` | Có giới hạn, một lock |
| `LinkedBlockingQueue` | Hai lock tách put/take |
| `ConcurrentLinkedQueue`/`ConcurrentLinkedDeque` | Lock-free |
::::

### 1.4. HashMap hoạt động thế nào

**Ý chính:** hash của key chọn bucket; key trùng bucket nối thành list (dài thì thành cây); quá 75% đầy thì gấp đôi mảng.

```mermaid
flowchart LR
  K["key.hashCode()"] --> M["h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> T["table[index]"]
  T --> B1["Node(k1,v1)"] --> B2["Node(k2,v2)"]
  T -. "bucket >= 8 node và table >= 64" .-> RB["Red-black tree"]
```

| Thành phần | Chi tiết |
| --- | --- |
| `table` | Capacity mặc định 16, luôn lũy thừa 2, nên index = `hash & (n - 1)` thay vì `%` |
| **Collision** | Nối linked list; từ **Java 8**, bucket ≥ 8 node **và** table ≥ 64 thì treeify thành **cây đỏ-đen** (worst case O(n) → O(log n)) |
| **Load factor** 0.75 | `size > capacity * 0.75` thì table **gấp đôi**, entry được chia lại |
| Hiệu năng | O(1) trung bình nếu `hashCode` phân bố tốt; `hashCode()` hằng số dồn mọi key vào một bucket |

- **Không thread-safe**: nhiều luồng cùng `put` có thể mất dữ liệu. Dùng `ConcurrentHashMap`.
- **Đừng dùng key mutable**: đổi field tham gia `hashCode` sau `put` thì không `get` lại được. Record và `String` là key tốt vì immutable.

::::deep[Chi tiết HashMap: trộn hash, chia lại khi resize, key null, HashSet]
- Hash được "trộn" bằng `h ^ (h >>> 16)` để các bit cao cũng ảnh hưởng tới index (vì `& (n - 1)` chỉ lấy các bit thấp).
- Khi resize gấp đôi, mỗi entry hoặc giữ nguyên index, hoặc dịch thêm đúng `oldCapacity`. Không cần tính lại hash đầy đủ.
- Table còn nhỏ hơn 64 thì HashMap resize thay vì treeify.
- Cây trong bucket giảm còn 6 node thì về lại linked list.
- Cho phép **một** key `null` (nằm ở bucket 0) và nhiều value `null`.
- Trước Java 8, nhiều luồng cùng resize còn có thể tạo vòng lặp vô hạn trong bucket.
- `HashSet` thực chất là một `HashMap` với value là một object dummy.
- `LinkedHashMap` giữ thứ tự chèn; dựng với `accessOrder = true` và override `removeEldestEntry` là thành **LRU cache** đơn giản. `TreeMap` là cây đỏ-đen, O(log n), có `floorKey`, `ceilingKey`, `subMap`.
::::

### 1.5. Java 21: Sequenced Collections

**Ý chính:** từ Java 21, `List`, `Deque`, `LinkedHashSet` có chung `getFirst()`, `getLast()`, `reversed()`, khỏi viết `list.get(list.size() - 1)`.

:::til[Java 21 Sequenced Collections: `getFirst()`, `getLast()`, `reversed()`]{level=mid}
JEP 431 thêm interface `SequencedCollection` với `getFirst()`, `getLast()`, `addFirst()`, `addLast()`, `removeFirst()`, `removeLast()`, `reversed()`. Bài tập bên dưới yêu cầu tự cài đúng những method này.
:::

### 1.6. Bảng Big-O tổng hợp

**Ý chính:** mảng mạnh ở truy cập index, `ArrayDeque` ở hai đầu, `HashMap` ở tìm theo key, `TreeMap` khi cần thứ tự.

| Cần | Dùng | Chi phí |
| --- | --- | --- |
| Truy cập index | `int[]`, `ArrayList` | O(1) |
| Thêm/xoá hai đầu | `ArrayDeque` | O(1)* |
| Tìm theo key | `HashMap`/`HashSet` | O(1) trung bình, O(log n) worst (Java 8+) |
| Key có thứ tự | `TreeMap`/`TreeSet` | O(log n) |
| Lấy min liên tục | `PriorityQueue` | `offer`, `poll` O(log n) |

\* amortized.

::::deep[Bảng Big-O đầy đủ theo thao tác]
| Cấu trúc | Truy cập index | Tìm theo giá trị | Thêm đầu | Thêm cuối | Thêm/xoá giữa | Xoá đầu | Xoá cuối |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `int[]` | O(1) | O(n) | không | không | không | không | không |
| `ArrayList` | O(1) | O(n) | O(n) | O(1)* | O(n) | O(n) | O(1) |
| `LinkedList` | O(n) | O(n) | O(1) | O(1) | O(n) tìm + O(1) nối | O(1) | O(1) |
| `ArrayDeque` | không | O(n) | O(1)* | O(1)* | không | O(1) | O(1) |
| `PriorityQueue` | không | O(n) | `offer` O(log n) | | | `poll` O(log n) | |
| `HashMap`/`HashSet` | không | O(1) trung bình, O(log n) worst (Java 8+) | | `put` O(1) TB | | `remove` O(1) TB | |
| `TreeMap`/`TreeSet` | không | O(log n) | | `put` O(log n) | | `remove` O(log n) | |

\* amortized. `LinkedList` chỉ rẻ khi đã đứng sẵn ở vị trí cần sửa.

`PriorityQueue` là min-heap mặc định; cách dùng nó cho top-K, gộp K danh sách và median của luồng có ở [bài luyện phỏng vấn cây và heap](/posts/cay-va-heap-cho-phong-van).
::::

:::pitfall[`List.of` là bất biến, `Arrays.asList` có kích thước cố định]{level=junior}
- `List.of(...)` **bất biến**: `add` ném `UnsupportedOperationException`, không nhận `null`.
- `Arrays.asList(...)` **kích thước cố định**, bọc mảng gốc: `set` được, `add`/`remove` thì không; sửa list là sửa mảng.
:::

## Bài tập

### Bài 1: Tự viết ArrayList và bổ sung method

Đề: từ một class ArrayList tự viết cơ bản, thêm `clear`, `contains`, `get`, `indexOf`, `lastIndexOf`, `set`, `trimToSize`, `addFirst`, `addLast`, `removeFirst`, `removeLast`, `getFirst`, `getLast`.

:::pitfall[ArrayList tự viết phải so `size` với `array.length`, không với trường `capacity` riêng]{level=junior}
Lỗi hay gặp: trường `capacity` khai báo nhưng không bao giờ được gán, nên luôn bằng 0. Lần `add` đầu `isFull()` trả `true` (0 == 0), mảng bị thay bằng mảng **1 phần tử**; từ lần thứ hai `isFull()` luôn `false` (size ≠ 0), nên `add` thứ hai ném `ArrayIndexOutOfBoundsException`.

Cách sửa: so `size` với `array.length`, bỏ trường `capacity`. Dùng generic `<E>` thay vì `Object`, ném exception thay vì in "Index is invalid" rồi lặng lẽ bỏ qua.
:::

::::deep[Lời giải Bài 1: hệ số tăng capacity và MyArrayList generic (đã chạy test)]
:::tradeoff[Hệ số tăng capacity: `size*2+1` hay 1.5x của JDK]{level=mid}
Nhiều bản tự viết tăng mảng lên `size * 2 + 1` trong `ensureCapacity`; JDK dùng `old + (old >> 1)` (≈ 1.5x), lời giải dưới làm theo JDK. Cả hai đều tăng theo **cấp số nhân** nên `add` cuối vẫn O(1) amortized; chỉ hằng số khác.
- **Hệ số lớn (2x)**: ít lần copy hơn, nhưng mảng có thể trống gần một nửa. Phần `+1` để capacity 0 không bị kẹt ở 0.
- **Hệ số nhỏ (1.5x)**: lãng phí tối đa khoảng một phần ba, đổi lại copy thường hơn. Với hệ số < 2, các khối nhớ cũ đã giải phóng có lúc cộng lại đủ chỗ cho mảng mới, nên allocator dễ tái sử dụng.
- Sai lầm thật sự là tăng theo **hằng số cộng** (ví dụ `+10` mỗi lần): n lần `add` tốn O(n²) copy.
:::

```java
import java.util.Arrays;
import java.util.NoSuchElementException;
import java.util.Objects;

public class MyArrayList<E> {
    private static final int DEFAULT_CAPACITY = 10;
    private Object[] data;
    private int size;

    public MyArrayList() { this(DEFAULT_CAPACITY); }

    public MyArrayList(int initialCapacity) {
        if (initialCapacity < 0) throw new IllegalArgumentException("capacity < 0");
        data = new Object[initialCapacity];
    }

    public int size() { return size; }
    public boolean isEmpty() { return size == 0; }

    private void growIfFull() {
        if (size == data.length) {
            // tăng ~1.5 lần giống JDK; max(...) để xử lý capacity 0 hoặc 1
            int newCap = Math.max(DEFAULT_CAPACITY, data.length + (data.length >> 1));
            data = Arrays.copyOf(data, newCap);
        }
    }

    private void checkIndex(int index) {
        if (index < 0 || index >= size)
            throw new IndexOutOfBoundsException("index=" + index + ", size=" + size);
    }

    public void add(E e) { add(size, e); }

    public void add(int index, E e) {
        if (index < 0 || index > size)        // index == size nghĩa là thêm vào cuối
            throw new IndexOutOfBoundsException("index=" + index + ", size=" + size);
        growIfFull();
        System.arraycopy(data, index, data, index + 1, size - index);
        data[index] = e;
        size++;
    }

    @SuppressWarnings("unchecked")
    public E get(int index) {
        checkIndex(index);
        return (E) data[index];
    }

    public E set(int index, E e) {
        E old = get(index);
        data[index] = e;
        return old;
    }

    public E remove(int index) {
        E old = get(index);
        System.arraycopy(data, index + 1, data, index, size - index - 1);
        data[--size] = null;                   // không giữ tham chiếu thừa -> tránh leak
        return old;
    }

    public int indexOf(Object o) {
        for (int i = 0; i < size; i++)
            if (Objects.equals(o, data[i])) return i;   // xử lý được cả null
        return -1;
    }

    public int lastIndexOf(Object o) {
        for (int i = size - 1; i >= 0; i--)
            if (Objects.equals(o, data[i])) return i;
        return -1;
    }

    public boolean contains(Object o) { return indexOf(o) >= 0; }

    public void clear() {
        data = new Object[DEFAULT_CAPACITY];   // đề yêu cầu trả về kích thước mặc định
        size = 0;
    }

    public void trimToSize() {
        if (data.length > size) data = Arrays.copyOf(data, size);
    }

    public void addFirst(E e) { add(0, e); }        // O(n)
    public void addLast(E e)  { add(size, e); }     // O(1) amortized
    public E removeFirst() { requireNotEmpty(); return remove(0); }
    public E removeLast()  { requireNotEmpty(); return remove(size - 1); }
    public E getFirst()    { requireNotEmpty(); return get(0); }
    public E getLast()     { requireNotEmpty(); return get(size - 1); }

    private void requireNotEmpty() {
        if (size == 0) throw new NoSuchElementException("list is empty");
    }

    @Override
    public String toString() {             // thay cho "show()": [a, b, c]
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < size; i++) {
            if (i > 0) sb.append(", ");     // dấu phẩy chỉ đặt GIỮA hai phần tử
            sb.append(data[i]);
        }
        return sb.append(']').toString();
    }
}
```

Giải thích nhanh:

- `System.arraycopy` xử lý đúng cả khi vùng nguồn và đích chồng nhau, nên dùng nó để dịch phải (khi chèn) và dịch trái (khi xoá), thay cho vòng `for` thủ công.
- `getFirst` trên list rỗng ném `NoSuchElementException`, giống `ArrayList.getFirst()` trong Java 21.
- `Objects.equals` giúp `indexOf(null)` hoạt động đúng.
- `toString()` thay cho kiểu method `show()` (in dạng `[a, b, c]`): dấu phẩy đặt **trước** mọi phần tử trừ phần tử đầu, nên không thừa dấu phẩy cuối. List rỗng in ra `[]`. Override `toString` tốt hơn method tự in ra `System.out`, vì chuỗi dùng được cho log, test và debugger.
::::

### Bài 2: Tự viết LinkedList và bổ sung method

Đề: từ một class LinkedList tự viết (singly, có `head`, `tail`, `size`), thêm `clear`, `contains`, `indexOf`, `lastIndexOf`, `set`, `getFirst`, `getLast`.

::::deep[Lời giải Bài 2: các lỗi hay gặp và MyLinkedList]
:::pitfall[Lỗi hay gặp khi tự viết singly linked list]{level=junior}
Bản singly linked list tự viết (có `head`, `tail`, `size`) hay mắc vài lỗi đáng học:
- `addLast` gọi `get(size - 1)` để tìm node cuối (O(n)) trong khi đã có sẵn `tail` (O(1)).
- `removeLast` khi list chỉ có 1 phần tử gọi `get(-1)` → trả về `null` → `NullPointerException`.
- `remove(i)` tìm `Node(i-1)` rồi duyệt lại từ đầu để tìm `Node(i+1)`, trong khi nó chính là `node(i-1).next.next`. Xoá đúng node cuối qua nhánh "giữa" thì `tail` không được cập nhật.
- `show()` gọi `get(i)` trong vòng lặp nên là **O(n²)**. Duyệt linked list luôn phải đi theo `next`.
- Class `Node` không có constructor `Node(e)` mà code lại gọi `new Node(e)`.
:::

Các lỗi nhỏ hơn nhưng vẫn nên biết: `get(n)` với `n` ngoài phạm vi lặng lẽ trả `null` thay vì ném exception; `add(i, e)` với `i > size` lặng lẽ thêm vào cuối thay vì báo lỗi; `remove(i)` với `i >= size` làm hỏng danh sách. Lời giải dưới kiểm tra index và ném `IndexOutOfBoundsException` cho tất cả các trường hợp này.

```java
import java.util.NoSuchElementException;
import java.util.Objects;

public class MyLinkedList<E> {
    private static final class Node<E> {
        E data;
        Node<E> next;
        Node(E data) { this.data = data; }
    }

    private Node<E> head;
    private Node<E> tail;
    private int size;

    public int size() { return size; }

    private Node<E> node(int index) {
        if (index < 0 || index >= size)
            throw new IndexOutOfBoundsException("index=" + index + ", size=" + size);
        Node<E> cur = head;
        for (int i = 0; i < index; i++) cur = cur.next;
        return cur;
    }

    public void addFirst(E e) {
        Node<E> n = new Node<>(e);
        n.next = head;
        head = n;
        if (tail == null) tail = n;     // list đang rỗng
        size++;
    }

    public void addLast(E e) {          // O(1) nhờ có tail
        Node<E> n = new Node<>(e);
        if (tail == null) {
            head = tail = n;
        } else {
            tail.next = n;
            tail = n;
        }
        size++;
    }

    public void add(int index, E e) {
        if (index < 0 || index > size)
            throw new IndexOutOfBoundsException("index=" + index + ", size=" + size);
        if (index == 0)    { addFirst(e); return; }
        if (index == size) { addLast(e);  return; }
        Node<E> prev = node(index - 1);
        Node<E> n = new Node<>(e);
        n.next = prev.next;             // nối node mới vào phần sau TRƯỚC
        prev.next = n;                  // rồi mới đổi con trỏ của prev
        size++;
    }

    public E removeFirst() {
        if (head == null) throw new NoSuchElementException();
        E val = head.data;
        head = head.next;
        if (head == null) tail = null;  // vừa xoá phần tử cuối cùng
        size--;
        return val;
    }

    public E removeLast() {             // vẫn O(n): singly list phải tìm node áp chót
        if (size <= 1) return removeFirst();
        Node<E> prev = node(size - 2);
        E val = tail.data;
        prev.next = null;
        tail = prev;
        size--;
        return val;
    }

    public E remove(int index) {
        if (index == 0) return removeFirst();
        Node<E> prev = node(index - 1);
        Node<E> target = prev.next;
        if (target == null) throw new IndexOutOfBoundsException("index=" + index);
        prev.next = target.next;
        if (target == tail) tail = prev;
        size--;
        return target.data;
    }

    public E get(int index) { return node(index).data; }

    public E set(int index, E e) {
        Node<E> n = node(index);
        E old = n.data;
        n.data = e;
        return old;
    }

    public int indexOf(Object o) {
        int i = 0;
        for (Node<E> cur = head; cur != null; cur = cur.next, i++)
            if (Objects.equals(o, cur.data)) return i;
        return -1;
    }

    public int lastIndexOf(Object o) {  // singly list không đi lùi được: duyệt một lượt, nhớ lần khớp cuối
        int i = 0, last = -1;
        for (Node<E> cur = head; cur != null; cur = cur.next, i++)
            if (Objects.equals(o, cur.data)) last = i;
        return last;
    }

    public boolean contains(Object o) { return indexOf(o) >= 0; }

    public void clear() {
        head = tail = null;             // các node không còn ai tham chiếu, GC sẽ dọn
        size = 0;
    }

    public E getFirst() {
        if (head == null) throw new NoSuchElementException();
        return head.data;
    }

    public E getLast() {
        if (tail == null) throw new NoSuchElementException();
        return tail.data;
    }

    @Override
    public String toString() {          // O(n), đi theo next thay vì gọi get(i)
        StringBuilder sb = new StringBuilder("[");
        for (Node<E> cur = head; cur != null; cur = cur.next) {
            sb.append(cur.data);
            if (cur.next != null) sb.append(" -> ");
        }
        return sb.append("]").toString();
    }
}
```

Đề có ghi `clear()` "đặt về kích thước mặc định", nhưng linked list không có capacity, nên ở đây chỉ cần bỏ hết tham chiếu.
::::

## Ghi nhớ

- [ ] `add` của `ArrayList` là O(1) amortized dù có lần O(n); tăng `+10` mỗi lần thì O(n²).
- [ ] `LinkedList` thường thua: cache locality kém, ~24 byte mỗi node; chỉ thắng khi đứng sẵn qua `ListIterator`.
- [ ] Bỏ `Stack` (`synchronized`, lộ index, Javadoc khuyên `Deque`), dùng `ArrayDeque`; nó không nhận `null`.
- [ ] Vẽ được `hashCode` → trộn hash → `hash & (n - 1)` → bucket → list/cây, với ngưỡng 8, 64, 0.75.
- [ ] Key mutable làm hỏng `HashMap`; đa luồng dùng `ConcurrentHashMap`.
- [ ] Queue production phải có giới hạn để có backpressure.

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
