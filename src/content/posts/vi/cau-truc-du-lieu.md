---
title: "Cấu trúc dữ liệu: Array, Linked List, Stack, Queue và Java Collections"
description: "Từ mảng, danh sách liên kết, stack, queue đến cách ArrayList, LinkedList, ArrayDeque và HashMap thực sự hoạt động bên trong JDK."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [arraylist, linked-list, hashmap, arraydeque, big-o, cache-locality]
---

Chương trình nào cũng phải giữ dữ liệu ở đâu đó trong bộ nhớ. Cách mình **sắp xếp** dữ liệu quyết định thao tác nào nhanh, thao tác nào chậm: lấy phần tử thứ 1000, chèn vào đầu, tìm theo key, lấy phần tử mới nhất... Cấu trúc dữ liệu (data structure) là một cách tổ chức dữ liệu **kèm theo** các thao tác trên nó (thêm, sửa, xoá, tìm kiếm). Chọn sai cấu trúc thì code vẫn chạy đúng, nhưng có thể chậm hơn hàng trăm lần khi dữ liệu lớn.

Bài này đi qua bốn cấu trúc tuyến tính cơ bản (array, linked list, stack, queue), sau đó là Java Collections Framework, và cuối cùng là phần "bên trong JDK" mà phỏng vấn senior hay hỏi.

## 1. Array (mảng)

Ví dụ đơn giản: cần tính tổng 10 số. Khai báo 10 biến `a0`, `a1`, ... thì không ổn. Mảng giải quyết việc này: một dãy phần tử **cùng kiểu**, **có thứ tự**, nằm ở các ô nhớ **liền kề nhau**.

Vì liền kề, địa chỉ phần tử thứ `i` tính được ngay: `base + i * elementSize`. Đó là lý do truy cập theo index là O(1).

```java
int[] scores = new int[10];          // 10 phần tử, mặc định = 0
for (int i = 0; i < scores.length; i++) {
    scores[i] = i * 10;
}
int sum = 0;
for (int s : scores) sum += s;
```

### 1.1. Mảng tĩnh và mảng động

| | Mảng tĩnh (static array) | Mảng động (dynamic array) |
| --- | --- | --- |
| Kích thước | Cố định sau khi tạo | Tự tăng khi đầy |
| Ví dụ Java | `int[]`, `String[]` | `ArrayList<E>` |
| Cách hoạt động | Một khối nhớ liền kề | Bọc một mảng tĩnh, khi đầy thì tạo mảng lớn hơn và copy sang |

:::pitfall[Mảng trong Java luôn nằm trên heap, không phải stack]{level=junior}
Slide nói mảng tĩnh "được cấp phát lúc biên dịch" và "nằm trên stack". Điều này đúng với mảng cục bộ trong C/C++, **không đúng với Java**. Trong Java, mọi mảng đều là object, được tạo lúc chạy (runtime) bằng `new` và nằm trên **heap**. Thứ nằm trên stack chỉ là biến tham chiếu `scores`. Kích thước có thể là một biến (`new int[n]`), chỉ là sau khi tạo thì không đổi được. (JIT có thể tối ưu bằng escape analysis, nhưng đó là chi tiết của JVM, không phải ngữ nghĩa của ngôn ngữ.) Cú pháp đúng là `int[] nums = new int[10];`, không phải `int nums = new int[10]`.
:::

## 2. Linked List (danh sách liên kết)

Mảng có hai điểm yếu:

1. Cần một khối nhớ **liền kề** đủ lớn. Với dữ liệu rất lớn, việc này có thể khó.
2. Chèn/xoá ở giữa phải **dịch** cả đoạn phía sau.

Linked list giải quyết bằng cách để mỗi phần tử là một **node** riêng, node nằm ở đâu trong bộ nhớ cũng được. Mỗi node có hai phần: dữ liệu (`data`) và tham chiếu (`next`) tới node kế tiếp. Danh sách giữ `head` (node đầu), thường giữ thêm `tail` (node cuối) và `size`.

```mermaid
flowchart LR
  H([head]) --> A
  A["data: 10 | next"] --> B["data: 20 | next"]
  B --> C["data: 30 | next"]
  C --> N((null))
  T([tail]) --> C
```

### 2.1. Singly và doubly linked list

- **Singly linked list**: mỗi node chỉ trỏ tới node **sau**. Chỉ duyệt được một chiều, từ đầu về cuối.
- **Doubly linked list**: mỗi node trỏ tới cả node **trước** (`prev`) và node **sau** (`next`). Duyệt được hai chiều, xoá một node đã biết trong O(1), đổi lại tốn thêm một tham chiếu mỗi node.
- Biến thể khác: **circular linked list** (node cuối trỏ về node đầu), hữu ích cho round-robin.

`java.util.LinkedList` là **doubly linked list**.

### 2.2. Các thao tác cơ bản

- **get(index)**: phải đi từ `head` qua từng node, O(n).
- **insert(index, value)**: tìm node đứng trước vị trí đó (O(n)), rồi nối lại hai con trỏ (O(1)). Chèn vào đầu là O(1); chèn vào cuối là O(1) nếu có `tail`.
- **delete(index)**: tìm node đứng trước, cho nó trỏ "nhảy qua" node bị xoá. Xoá đầu O(1). Xoá cuối trên singly list vẫn O(n) vì phải tìm node áp chót, kể cả khi có `tail`.

```mermaid
flowchart LR
  subgraph "Chèn X vào giữa A và B"
    A1[A] -. "next cũ" .-> B1[B]
    A1 -- "1. A.next = X" --> X1[X]
    X1 -- "2. X.next = B" --> B1
  end
```

Thứ tự gán quan trọng: phải lưu `A.next` (tức B) **trước** khi ghi đè nó, nếu không sẽ mất phần còn lại của danh sách.

### 2.3. So sánh Array và Linked List

:::tradeoff[Array/ArrayList hay Linked List]{level=junior}
| Tiêu chí | Array / ArrayList | Linked List |
| --- | --- | --- |
| Bộ nhớ | Liền kề; mảng thô có kích thước cố định | Rời rạc, co giãn theo từng node |
| Truy cập theo index | O(1), tính thẳng địa chỉ | O(n), phải duyệt |
| Chèn/xoá ở giữa | O(n), phải dịch phần tử | O(1) **nếu đã có node**, nhưng tìm node mất O(n) |
| Chèn/xoá ở đầu | O(n) | O(1) |
| Thêm vào cuối | O(1) amortized | O(1) nếu có `tail` |
| Cache | Rất thân thiện với CPU cache | Kém, mỗi node có thể nằm một nơi |
| Overhead / phần tử | 1 tham chiếu (4 byte với compressed oops) | 1 object node: header + 2–3 tham chiếu (~24 byte) |
| Hợp với | Đọc nhiều, truy cập ngẫu nhiên, biết trước kích thước | Thêm/xoá nhiều ở hai đầu, kích thước không biết trước |
:::

:::til[Cache locality khiến ArrayList thường nhanh hơn LinkedList, kể cả khi chèn giữa]{level=mid}
**Tại sao cache lại quan trọng đến vậy?** CPU không đọc RAM từng byte mà đọc từng **cache line** (thường 64 byte). Duyệt một `int[]` thì một lần đọc mang về 16 phần tử, và bộ prefetcher đoán trước được địa chỉ tiếp theo. Duyệt linked list thì mỗi bước là một lần nhảy con trỏ tới chỗ khác (pointer chasing), dễ cache miss; một lần miss xuống RAM tốn khoảng 100 ns, gấp hàng trăm lần một phép cộng. Vì vậy trong thực tế, kể cả việc chèn ở giữa, `ArrayList` thường **vẫn nhanh hơn** `LinkedList` với kích thước vừa phải: `System.arraycopy` dịch một khối nhớ liền kề cực nhanh, còn `LinkedList` mất phần lớn thời gian để *đi tới* vị trí cần chèn.

Quy tắc thực tế: mặc định dùng `ArrayList`. Cần hàng đợi/stack thì dùng `ArrayDeque`. `LinkedList` hiếm khi là lựa chọn tốt nhất.
:::

## 3. Stack (ngăn xếp)

Stack hoạt động theo kiểu **LIFO** (Last In, First Out): phần tử vào sau cùng được lấy ra đầu tiên, giống chồng đĩa. Người dùng chỉ được đụng vào **đỉnh** (top).

| Thao tác | Ý nghĩa | Độ phức tạp |
| --- | --- | --- |
| `push(x)` | Đặt x lên đỉnh | O(1) |
| `pop()` | Lấy và xoá phần tử ở đỉnh | O(1) |
| `peek()` | Xem phần tử ở đỉnh, không xoá | O(1) |
| `isEmpty()` | Stack có rỗng không | O(1) |
| `isFull()` | Stack đầy chưa (chỉ có nghĩa với stack có giới hạn) | O(1) |
| `size()` | Số phần tử hiện có | O(1) |

Ứng dụng: call stack khi gọi hàm, undo/redo, kiểm tra ngoặc hợp lệ, đổi biểu thức trung tố sang hậu tố, DFS, nút "Back" của trình duyệt.

**Hạn chế:** stack không cho truy cập ngẫu nhiên. Về mặt khái niệm, không có "phần tử thứ i" để lặp bằng `for` theo index; muốn xem hết thì phải lấy ra lần lượt cho đến khi rỗng:

```java
Deque<String> stack = new ArrayDeque<>();
stack.push("a");
stack.push("b");
stack.push("c");
while (!stack.isEmpty()) {
    System.out.println(stack.pop());   // c, b, a
}
```

> Lưu ý: `java.util.Stack` vì kế thừa `Vector` nên *lại có* `get(i)`. Đây chính là một lỗi thiết kế, xem phần 6.3.

## 4. Queue (hàng đợi)

Queue hoạt động theo kiểu **FIFO** (First In, First Out): ai đến trước được phục vụ trước, như xếp hàng mua vé. Thêm vào **cuối** (rear), lấy ra ở **đầu** (front).

| Thao tác | Ý nghĩa | Độ phức tạp |
| --- | --- | --- |
| `enqueue(x)` | Thêm x vào cuối | O(1) |
| `dequeue()` | Lấy và xoá phần tử ở đầu | O(1) |
| `peek()` | Xem phần tử ở đầu, không xoá | O(1) |
| `size()` | Số phần tử | O(1) |

Ứng dụng: BFS, hàng đợi job, buffer giữa producer và consumer, message queue (Kafka, RabbitMQ là "queue" ở mức hệ thống), thread pool (`ThreadPoolExecutor` dùng một `BlockingQueue`).

Giống stack, queue cũng không hỗ trợ truy cập ngẫu nhiên, phải xử lý lần lượt từng phần tử.

:::tradeoff[`offer/poll/peek` hay `add/remove/element` trên Queue]{level=junior}
Trong Java, `Queue` là **interface**, không phải class. Mỗi thao tác có hai phiên bản:

| | Ném exception khi lỗi | Trả giá trị đặc biệt |
| --- | --- | --- |
| Thêm | `add(e)` | `offer(e)` → `false` |
| Lấy & xoá | `remove()` | `poll()` → `null` |
| Xem | `element()` | `peek()` → `null` |

Với queue có giới hạn (ví dụ `ArrayBlockingQueue`), `offer` an toàn hơn `add`.
:::

## 5. Java Collections Framework

Java có hai nhóm "container":

- **Collection**: chứa một tập phần tử (`List`, `Set`, `Queue`/`Deque`).
- **Map**: chứa các cặp key/value. `Map` **không** kế thừa `Collection`.

```mermaid
flowchart TB
  Iterable --> Collection
  Collection --> List
  Collection --> Set
  Collection --> Queue
  Queue --> Deque
  List --> ArrayList
  List --> LinkedList
  List --> Vector --> Stack
  Deque --> ArrayDeque
  Deque --> LinkedList
  Queue --> PriorityQueue
  Set --> HashSet --> LinkedHashSet
  Set --> SortedSet --> TreeSet
  Map --> HashMap --> LinkedHashMap
  Map --> SortedMap --> TreeMap
```

### 5.1. Collection và List

- `Collection` là interface gốc: `add`, `remove`, `contains`, `size`, `isEmpty`, `iterator`, `stream`...
- `List` kế thừa `Collection`: phần tử **có thứ tự** và **được phép trùng**. Có thêm các method theo vị trí: `get(i)`, `set(i, e)`, `add(i, e)`, `remove(i)`, `indexOf`, `lastIndexOf`, `subList`.

### 5.2. ArrayList

`ArrayList` là mảng động implement `List`. Ba (thực ra là bốn) cách duyệt:

```java
List<String> names = new ArrayList<>(List.of("An", "Binh", "Chi"));

for (int i = 0; i < names.size(); i++) {        // 1. theo index
    System.out.println(names.get(i));
}
for (String name : names) {                      // 2. for-each
    System.out.println(name);
}
Iterator<String> it = names.iterator();          // 3. Iterator
while (it.hasNext()) {
    String name = it.next();
    if (name.startsWith("B")) it.remove();       // cách an toàn để xoá khi đang duyệt
}
names.forEach(System.out::println);              // 4. forEach + lambda (Java 8+)
```

:::pitfall[Xoá phần tử trong vòng for-each ném `ConcurrentModificationException`]{level=junior}
Bẫy hay gặp: xoá phần tử bằng `names.remove(...)` (ví dụ trên một `ArrayList`) **trong** vòng for-each sẽ ném `ConcurrentModificationException`. Dùng `iterator.remove()` hoặc `names.removeIf(n -> n.startsWith("B"))`.
:::

:::pitfall[`list.remove(1)` trên `List<Integer>` xoá theo index, không theo giá trị]{level=junior}
Với `List<Integer>`, `list.remove(1)` xoá phần tử ở **index 1**, còn `list.remove(Integer.valueOf(1))` mới xoá **giá trị 1**.
:::

### 5.3. Lớp tiện ích Collections

`java.util.Collections` (có chữ **s**) chứa các method static dùng cho collection:

```java
List<Integer> nums = new ArrayList<>(List.of(5, 3, 8, 1, 3));
Collections.sort(nums);                         // [1, 3, 3, 5, 8]
Collections.reverse(nums);                      // [8, 5, 3, 3, 1]
Collections.shuffle(nums);
int max = Collections.max(nums);                // 8
int freq = Collections.frequency(nums, 3);      // 2
Collections.swap(nums, 0, 1);
List<Integer> readOnly = Collections.unmodifiableList(nums);
List<Integer> syncList = Collections.synchronizedList(new ArrayList<>());
List<String> fives = Collections.nCopies(5, "x");
```

### 5.4. Stack class và Queue

- `java.util.Stack`: `push`, `pop`, `peek`, `empty`, `search`.
- `Queue` là interface; implementation hay dùng: `ArrayDeque`, `LinkedList`, `PriorityQueue` (lấy ra theo độ ưu tiên, không theo FIFO), và các `BlockingQueue` cho đa luồng.

### 5.5. Set và HashSet

`Set` kế thừa `Collection` nhưng **không cho trùng**: không bao giờ có hai phần tử `e1`, `e2` mà `e1.equals(e2)`.

:::pitfall[Override `equals` mà không override `hashCode` làm HashSet chứa trùng]{level=junior}
`HashSet` là implementation phổ biến nhất. Để `HashSet` nhận biết hai object "trùng nhau" theo ý mình, class phải override **cả** `equals()` **và** `hashCode()`. Chỉ override `equals` thì hai object bằng nhau vẫn có thể rơi vào hai bucket khác nhau và cùng tồn tại trong set.
:::

```java
// record tự sinh equals/hashCode theo tất cả field
record Email(String value) {}

Set<Email> emails = new HashSet<>();
emails.add(new Email("a@x.com"));
emails.add(new Email("a@x.com"));
System.out.println(emails.size()); // 1
```

Các lựa chọn khác: `LinkedHashSet` giữ thứ tự thêm vào, `TreeSet` giữ thứ tự sắp xếp (O(log n)).

### 5.6. Map và HashMap

`Map` lưu cặp key/value, key là duy nhất, cho phép lấy value theo key rất nhanh. Các method chính: `put`, `get`, `getOrDefault`, `containsKey`, `remove`, `keySet`, `values`, `entrySet`, `putIfAbsent`, `merge`, `computeIfAbsent`.

`HashMap` là implementation được dùng nhiều nhất. Cách nó hoạt động được nói kỹ ở phần 6.4.

Từ Java 8, `Map` có một nhóm method giúp bỏ được kiểu code "`get`, kiểm tra `null`, rồi `put`":

```java
Map<String, Integer> stock = new HashMap<>();

stock.getOrDefault("apple", 0);              // 0; KHÔNG ghi gì vào map
stock.putIfAbsent("apple", 10);              // chỉ put khi key chưa có (hoặc đang map tới null)
stock.merge("apple", 5, Integer::sum);       // có rồi thì cộng dồn: apple=15
stock.merge("pear", 3, Integer::sum);        // chưa có thì put 3
stock.compute("apple", (k, v) -> v == null ? 1 : v * 2);   // tính lại từ giá trị cũ

// Nhóm theo key (multimap) mà không cần if
Map<String, List<String>> byDept = new HashMap<>();
byDept.computeIfAbsent("dev", k -> new ArrayList<>()).add("An");
byDept.computeIfAbsent("dev", k -> new ArrayList<>()).add("Bình");   // {dev=[An, Bình]}

// Duyệt: entrySet lấy cả key lẫn value trong một lần, không phải tra lại bằng get
for (Map.Entry<String, Integer> e : stock.entrySet()) {
    System.out.println(e.getKey() + " = " + e.getValue());
}
stock.entrySet().removeIf(e -> e.getValue() == 0);   // xoá an toàn trong lúc duyệt
```

Vài chi tiết ít người để ý:

- Hàm trong `merge`/`compute`/`computeIfPresent` trả về `null` nghĩa là **xoá** entry. `merge("pear", -3, (a, b) -> a + b == 0 ? null : a + b)` sẽ xoá `pear` khi về 0.
- Duyệt `keySet()` rồi gọi `get(key)` trong vòng lặp là tra hash hai lần cho mỗi phần tử; với `TreeMap` là thêm một lần O(log n). Dùng `entrySet()` hoặc `forEach((k, v) -> ...)`.
- Hàm mapping của `computeIfAbsent` không được sửa chính map đó. Ví dụ memo hoá Fibonacci đệ quy bằng `memo.computeIfAbsent(n, k -> fib(k - 1) + fib(k - 2))` sẽ ném `ConcurrentModificationException` trên `HashMap` từ Java 9 (với `ConcurrentHashMap` thì có thể treo hoặc ném `IllegalStateException`). Tính giá trị trước rồi mới `put`.

### 5.7. TreeSet, TreeMap và NavigableMap

`TreeMap` là cây đỏ-đen (red-black tree, cây nhị phân tìm kiếm tự cân bằng) sắp xếp theo key; `TreeSet` thực chất là một `TreeMap` chỉ dùng phần key. Mọi thao tác `add`/`get`/`remove`/`contains` là **O(log n)**, duyệt luôn ra đúng thứ tự tăng dần. Thứ tự lấy từ `compareTo` của phần tử (*natural ordering*, phần tử phải implement `Comparable`) hoặc từ `Comparator` truyền vào constructor.

:::pitfall[TreeSet/TreeMap xác định trùng bằng `compareTo`, không bằng `equals`]{level=mid}
`TreeSet` và `TreeMap` không bao giờ gọi `equals` hay `hashCode`. Hai phần tử có `compare(a, b) == 0` bị coi là **một**, phần tử thứ hai bị bỏ qua âm thầm (`add` trả về `false`, `put` ghi đè value).

```java
record Member(int id, String name, int age) implements Comparable<Member> {
    public int compareTo(Member o) {                 // theo tuổi, rồi theo tên
        int c = Integer.compare(age, o.age);
        return c != 0 ? c : name.compareTo(o.name);
    }
}
Set<Member> ranking = new TreeSet<>();
ranking.add(new Member(1, "An", 20));
ranking.add(new Member(2, "An", 20));   // khác id nhưng compareTo == 0
ranking.size();                         // 1: mất một thành viên
```

Cùng dữ liệu đó, `HashSet` giữ cả hai (record so `equals` theo mọi field). Sửa: thêm một khoá phân biệt cuối chuỗi so sánh, ví dụ `.thenComparingInt(Member::id)`. Các trường hợp tương tự: `String.CASE_INSENSITIVE_ORDER` gộp `"Java"` và `"JAVA"`, `BigDecimal` coi `1.0` và `1.00` là một.
:::

`TreeMap` implement `NavigableMap`, và đây mới là lý do chính để chọn nó: các truy vấn "gần nhất" và "theo khoảng" mà `HashMap` không làm được.

```java
// Hạng thành viên theo tổng chi tiêu: key là mốc bắt đầu của mỗi hạng
NavigableMap<BigDecimal, String> tiers = new TreeMap<>();
tiers.put(BigDecimal.ZERO, "STANDARD");
tiers.put(new BigDecimal("5000000"), "SILVER");
tiers.put(new BigDecimal("20000000"), "GOLD");

tiers.floorEntry(new BigDecimal("7500000")).getValue();   // "SILVER": key lớn nhất <= 7 500 000

// Sự kiện theo timestamp: lấy các sự kiện trong một cửa sổ thời gian
NavigableMap<Long, String> events = new TreeMap<>();
events.subMap(from, true, to, false);   // [from, to)
events.headMap(t);                      // mọi key < t
events.tailMap(t, true);                // mọi key >= t
```

| Method | Trả về |
| --- | --- |
| `floorKey(k)` / `ceilingKey(k)` | key lớn nhất ≤ k / nhỏ nhất ≥ k (không có thì `null`) |
| `lowerKey(k)` / `higherKey(k)` | key lớn nhất < k / nhỏ nhất > k |
| `firstEntry()` / `lastEntry()` | entry nhỏ nhất / lớn nhất |
| `pollFirstEntry()` / `pollLastEntry()` | lấy ra và xoá entry nhỏ nhất / lớn nhất |
| `headMap`, `tailMap`, `subMap` | *view* theo khoảng, sửa view là sửa map gốc |
| `descendingMap()` | view theo thứ tự ngược |

`TreeSet` có bộ tương ứng: `floor`, `ceiling`, `lower`, `higher`, `headSet`, `tailSet`, `subSet`, `pollFirst`.

Về `null`: `HashMap` cho một key `null`, `HashSet` cho một phần tử `null`. `TreeMap`/`TreeSet` với natural ordering ném `NullPointerException` khi gặp key `null` (vì phải gọi `compareTo`); chỉ chấp nhận `null` nếu Comparator tự xử lý, ví dụ `Comparator.nullsFirst(...)`. `ConcurrentHashMap` thì cấm `null` cả ở key lẫn value.

:::tradeoff[HashMap, LinkedHashMap hay TreeMap]{level=mid}
| | `HashMap` | `LinkedHashMap` | `TreeMap` |
| --- | --- | --- | --- |
| Thứ tự duyệt | Không đảm bảo | Thứ tự chèn (hoặc thứ tự truy cập) | Tăng dần theo key |
| `get`/`put` | O(1) trung bình | O(1) trung bình | O(log n) |
| Key `null` | Một key | Một key | Không (natural ordering) |
| Truy vấn khoảng, gần nhất | Không | Không | Có (`floor`, `subMap`...) |
| Bộ nhớ mỗi entry | Ít nhất | Thêm 2 con trỏ | Node cây: 3 con trỏ + màu |

- Mặc định chọn `HashMap`.
- Cần output ổn định theo thứ tự chèn (JSON, báo cáo) hoặc LRU cache: `LinkedHashMap`.
- Cần sắp xếp theo key hoặc truy vấn khoảng/gần nhất: `TreeMap`. Nếu chỉ cần sắp xếp một lần lúc in ra thì `HashMap` rồi sort danh sách entry thường rẻ hơn giữ cây suốt vòng đời.
- Đa luồng: `ConcurrentHashMap`, hoặc `ConcurrentSkipListMap` khi cần cả thứ tự lẫn đồng thời.
:::

### 5.8. Comparable và Comparator

- **`Comparable<T>`** (`compareTo`) định nghĩa **thứ tự tự nhiên** nằm ngay trong class. Mỗi class chỉ có **một**. Ví dụ: `String` theo bảng chữ cái, `Integer` theo giá trị, `LocalDate` theo thời gian.
- **`Comparator<T>`** (`compare`) là thứ tự **từ bên ngoài**, viết bao nhiêu cái cũng được, kể cả cho class không sửa được (class của thư viện).

```java
// Thứ tự tự nhiên: nằm trong class
record Version(int major, int minor) implements Comparable<Version> {
    public int compareTo(Version o) {
        return Comparator.comparingInt(Version::major).thenComparingInt(Version::minor).compare(this, o);
    }
}

// Thứ tự bên ngoài: mỗi màn hình một kiểu sắp xếp
Comparator<Member> byAgeThenName = Comparator.comparingInt(Member::age)
        .thenComparing(Member::name)
        .thenComparingInt(Member::id);                      // khoá phân biệt cuối cùng
Comparator<Product> byPriceDescNullsLast =
        Comparator.comparing(Product::price, Comparator.nullsLast(Comparator.reverseOrder()));
members.sort(byAgeThenName);
```

Quy tắc chọn: class có một thứ tự "hiển nhiên" mà ai cũng đồng ý (số, ngày, phiên bản) thì implement `Comparable`. Thứ tự phụ thuộc nghiệp vụ hoặc màn hình (theo giá, theo tên, theo điểm) thì dùng `Comparator`, đừng nhét vào `compareTo`.

Javadoc khuyến nghị thứ tự tự nhiên **nhất quán với `equals`**: `a.compareTo(b) == 0` khi và chỉ khi `a.equals(b)`. Vi phạm thì `TreeSet` và `HashSet` cho ra kết quả khác nhau với cùng dữ liệu (như ví dụ `Member` ở 5.7). Các bẫy khi viết Comparator (phép trừ tràn số, vi phạm contract, `null`) có ở bài [Thuật toán cơ bản (phần 2)](/posts/thuat-toan-co-ban-phan-2).

### 5.9. Iterator, ListIterator và fail-fast

`Iterator` dùng được cho mọi `Collection` (`hasNext`, `next`, `remove`). `ListIterator` chỉ có ở `List` và làm được nhiều hơn: duyệt hai chiều, biết vị trí, thêm và sửa phần tử ngay tại chỗ đang đứng.

```java
List<Integer> nums = new ArrayList<>(List.of(10, 20, 30));
ListIterator<Integer> it = nums.listIterator();
while (it.hasNext()) {
    int v = it.next();
    if (v == 20) it.add(25);      // chèn ngay sau 20, không làm hỏng vòng lặp
    if (v == 30) it.set(31);      // thay phần tử vừa trả về bởi next()
}
// nums = [10, 20, 25, 31]
while (it.hasPrevious()) {        // đi ngược: 31, 25, 20, 10
    System.out.println(it.previousIndex() + ": " + it.previous());
}
```

Iterator của `ArrayList`, `HashMap`... là **fail-fast**: collection giữ một bộ đếm `modCount`, iterator ghi nhớ giá trị lúc tạo và kiểm tra mỗi lần `next()`. Collection bị sửa cấu trúc bằng đường khác ngoài chính iterator đó thì `next()` ném `ConcurrentModificationException`. Đây là cơ chế **phát hiện lỗi theo kiểu cố gắng hết sức** (best effort), không phải cơ chế đồng bộ.

:::tradeoff[Iterator fail-fast, weakly consistent hay snapshot]{level=mid}
| Loại | Ví dụ | Bị sửa trong lúc duyệt | Chi phí |
| --- | --- | --- | --- |
| Fail-fast | `ArrayList`, `HashMap`, `HashSet` | Ném `ConcurrentModificationException` (best effort) | Không tốn gì thêm |
| Weakly consistent | `ConcurrentHashMap`, `ConcurrentLinkedQueue`, `ConcurrentSkipListMap` | Không ném; có thể thấy hoặc không thấy thay đổi sau khi iterator được tạo, không bao giờ trả về một phần tử hai lần | Cấu trúc dữ liệu đồng thời phức tạp hơn |
| Snapshot (copy-on-write) | `CopyOnWriteArrayList`, `CopyOnWriteArraySet` | Không ném; duyệt trên bản chụp lúc tạo iterator, không thấy thay đổi; `iterator.remove()` ném `UnsupportedOperationException` | Mỗi lần ghi copy toàn bộ mảng: O(n) |

- Một luồng, cần xoá trong lúc duyệt: `iterator.remove()` hoặc `removeIf`, collection thường là đủ.
- Nhiều luồng, đọc ghi đều: `ConcurrentHashMap`. Kết quả duyệt không phải ảnh chụp tại một thời điểm, nên `size()` hay tổng tính trong lúc ghi chỉ là ước lượng.
- Đọc rất nhiều, ghi rất hiếm (danh sách listener, cấu hình): `CopyOnWriteArrayList`. Ghi thường xuyên mà dùng nó thì vừa tốn CPU vừa sinh rác.
- Người ta hay gọi hai loại sau là "fail-safe", nhưng tên đó không có trong Javadoc; Javadoc dùng "weakly consistent" và "snapshot".
:::

:::til[Xoá phần tử áp chót trong for-each không ném `ConcurrentModificationException`]{level=senior}
```java
List<String> l = new ArrayList<>(List.of("a", "b", "c"));
for (String s : l) if (s.equals("b")) l.remove(s);   // không ném gì, l = [a, c]
```

for-each gọi `hasNext()` trước `next()`. Iterator của `ArrayList` cài `hasNext()` là `cursor != size`. Sau khi xoá `"b"`, `cursor = 2` và `size = 2`, nên `hasNext()` trả về `false`, vòng lặp kết thúc trước khi `next()` kịp kiểm tra `modCount`. Phần tử `"c"` **không bao giờ được duyệt**. Xoá `"a"` thì lại ném CME. Đây là lý do fail-fast chỉ là best effort: đừng dựa vào việc không thấy exception để kết luận code đúng.
:::

## 6. Bên trong JDK (phần senior hay bị hỏi)

### 6.1. ArrayList tăng kích thước thế nào

- `new ArrayList<>()` **chưa** cấp phát mảng 10 phần tử ngay. Nó trỏ tới một mảng rỗng dùng chung; lần `add` đầu tiên mới tạo mảng **capacity 10**. (Slide nói "mặc định là 10" là đúng về con số, nhưng nó được cấp phát lười.)
- Khi đầy, capacity mới ≈ **1.5 lần** capacity cũ: `old + (old >> 1)`. Sau đó `Arrays.copyOf` copy sang mảng mới.
- Vì mỗi lần tăng gấp 1.5, tổng chi phí copy cho n lần `add` vẫn là O(n), nên `add` cuối danh sách là **O(1) amortized**. Một lần `add` riêng lẻ có thể tốn O(n) (đúng lúc resize). Với hệ thống nhạy về latency, đó là một cú "spike".
- Biết trước kích thước thì khai báo luôn: `new ArrayList<>(expectedSize)` hoặc gọi `ensureCapacity(n)` để tránh nhiều lần resize.
- `trimToSize()` thu mảng về đúng `size` để giảm bộ nhớ.
- `remove(index)` dùng `System.arraycopy` để dịch, rồi gán ô cuối bằng `null` để GC thu hồi được object. Quên bước gán `null` này là một kiểu **memory leak** kinh điển khi tự viết cấu trúc dữ liệu.
- `ArrayList` có biến `modCount`; iterator kiểm tra nó để phát hiện danh sách bị sửa trong lúc duyệt và ném `ConcurrentModificationException` (cơ chế **fail-fast**, không phải cơ chế đồng bộ, đừng dựa vào nó cho tính đúng đắn đa luồng).
- `ArrayList` **không thread-safe**. Cần đa luồng thì cân nhắc `Collections.synchronizedList`, `CopyOnWriteArrayList` (đọc rất nhiều, ghi rất ít), hoặc thiết kế lại để không chia sẻ list.

### 6.2. LinkedList trong JDK

- Là **doubly linked list**, implement cả `List` lẫn `Deque`.
- `get(i)` đi từ đầu gần hơn: nếu `i < size/2` thì đi từ `first`, ngược lại đi từ `last`. Vẫn là O(n).
- Mỗi phần tử là một object `Node` (item, next, prev): khoảng 24 byte mỗi node với compressed oops, chưa tính object phần tử. `ArrayList` chỉ tốn 4 byte tham chiếu cho mỗi phần tử. Nhiều object nhỏ hơn cũng có nghĩa là GC phải làm việc nhiều hơn.
- Ưu điểm thật sự duy nhất: xoá/chèn **qua `ListIterator`** tại vị trí đang đứng là O(1). Còn làm queue/stack thì `ArrayDeque` tốt hơn.

### 6.3. Đừng dùng `Stack`, hãy dùng `ArrayDeque`

:::tradeoff[`java.util.Stack` hay `ArrayDeque` để làm stack]{level=mid}
`java.util.Stack` là class cũ từ Java 1.0:

- Kế thừa `Vector`, mọi method đều `synchronized`: tốn chi phí lock dù chỉ dùng một luồng.
- Vì là một `Vector`, nó lộ ra `get(i)`, `add(i, e)`, `remove(i)`... phá vỡ tính chất LIFO.
- Javadoc của chính JDK khuyên dùng `Deque` thay thế.

`ArrayDeque` là **mảng vòng** (circular array) có thể tự tăng kích thước, với hai chỉ số `head` và `tail`. Thêm/xoá ở cả hai đầu đều O(1) amortized, không tạo object node, thân thiện cache. Lưu ý: `ArrayDeque` **không cho phép `null`** (vì `null` được dùng làm tín hiệu "rỗng" của `poll`/`peek`), và không thread-safe.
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
Cho đa luồng: `ArrayBlockingQueue` (có giới hạn, một lock), `LinkedBlockingQueue` (hai lock tách put/take), `ConcurrentLinkedQueue`/`ConcurrentLinkedDeque` (lock-free). Trong production nên ưu tiên queue **có giới hạn** để có backpressure, tránh `OutOfMemoryError` khi consumer chậm hơn producer.
:::

### 6.4. HashMap hoạt động thế nào

```mermaid
flowchart LR
  K["key.hashCode()"] --> M["h ^ (h >>> 16)"]
  M --> I["index = hash & (n - 1)"]
  I --> T["table[index]"]
  T --> B1["Node(k1,v1)"] --> B2["Node(k2,v2)"]
  T -. "bucket >= 8 node và table >= 64" .-> RB["Red-black tree"]
```

- Bên trong là một mảng `table` các **bucket**. Capacity mặc định 16, luôn là lũy thừa của 2, nên tính index bằng phép AND `hash & (n - 1)` thay vì `%`.
- Hash được "trộn" bằng `h ^ (h >>> 16)` để các bit cao cũng ảnh hưởng tới index.
- Các key trùng bucket (collision) được nối thành linked list. Từ **Java 8**, khi một bucket có từ 8 node trở lên **và** table đã ≥ 64 ô, bucket đó chuyển thành **cây đỏ-đen**, nên worst case từ O(n) xuống O(log n). Nếu table còn nhỏ hơn 64 thì HashMap chọn resize thay vì treeify.
- **Load factor** mặc định 0.75: khi `size > capacity * 0.75`, table **gấp đôi** và các entry được chia lại. Mỗi entry hoặc giữ nguyên index hoặc dịch thêm đúng `oldCapacity`.
- `get`/`put` trung bình O(1) nếu `hashCode` phân bố tốt. `hashCode()` luôn trả về hằng số thì mọi key dồn vào một bucket.
- Cho phép **một** key `null` (nằm ở bucket 0) và nhiều value `null`.
- **Không thread-safe.** Nhiều luồng cùng `put` có thể mất dữ liệu (trước Java 8 còn có thể tạo vòng lặp vô hạn khi resize). Dùng `ConcurrentHashMap`.
- **Đừng dùng object mutable làm key**: đổi field tham gia vào `hashCode` sau khi `put` thì không bao giờ `get` lại được nữa. Record và `String` là key tốt vì immutable.
- `HashSet` thực chất là một `HashMap` với value là một object dummy.
- `LinkedHashMap` giữ thứ tự chèn; dựng với `accessOrder = true` và override `removeEldestEntry` là thành một **LRU cache** đơn giản. `TreeMap` là cây đỏ-đen, O(log n), có `floorKey`, `ceilingKey`, `subMap`.

### 6.5. Java 21: Sequenced Collections

:::til[Java 21 Sequenced Collections: `getFirst()`, `getLast()`, `reversed()`]{level=mid}
Java 21 (JEP 431) thêm interface `SequencedCollection` với `getFirst()`, `getLast()`, `addFirst()`, `addLast()`, `removeFirst()`, `removeLast()`, `reversed()`. `List`, `Deque`, `LinkedHashSet` đều có. Nghĩa là từ Java 21 viết `list.getLast()` thay cho `list.get(list.size() - 1)`. Thú vị là bài tập tự viết ArrayList/LinkedList trong khoá học yêu cầu tự cài đúng những method này.
:::

### 6.6. Bảng Big-O tổng hợp

| Cấu trúc | Truy cập index | Tìm theo giá trị | Thêm đầu | Thêm cuối | Thêm/xoá giữa | Xoá đầu | Xoá cuối |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `int[]` | O(1) | O(n) | không | không | không | không | không |
| `ArrayList` | O(1) | O(n) | O(n) | O(1)* | O(n) | O(n) | O(1) |
| `LinkedList` | O(n) | O(n) | O(1) | O(1) | O(n) tìm + O(1) nối | O(1) | O(1) |
| `ArrayDeque` | không | O(n) | O(1)* | O(1)* | không | O(1) | O(1) |
| `PriorityQueue` | không | O(n) | `offer` O(log n) | | | `poll` O(log n) | |
| `HashMap`/`HashSet` | không | O(1) trung bình, O(log n) worst (Java 8+) | | `put` O(1) TB | | `remove` O(1) TB | |
| `TreeMap`/`TreeSet` | không | O(log n) | | `put` O(log n) | | `remove` O(log n) | |

\* amortized.

Thêm một số điểm nhỏ mà hay bị quên:

:::pitfall[`List.of` là bất biến, `Arrays.asList` có kích thước cố định]{level=junior}
- `List.of(...)` trả về list **bất biến**: `add` ném `UnsupportedOperationException`, và không chấp nhận `null`.
- `Arrays.asList(...)` trả về list **kích thước cố định**, bọc mảng gốc: `set` được, `add`/`remove` thì không; sửa list là sửa mảng.
:::
- Với `int` số lượng lớn, `ArrayList<Integer>` tốn hơn `int[]` nhiều lần do boxing (mỗi `Integer` là một object ~16 byte). Code xử lý số liệu lớn nên dùng mảng primitive hoặc `IntStream`.

## Bài tập

### Bài 1 và 2: Quiz stack và queue

**Stack:** tạo stack rỗng, push 18, 2, 6; pop và in; push 17; pop và in; in peek; in size.

- Sau 3 lần push: `[18, 2, 6]` (đỉnh là 6). Pop → **6**.
- Push 17: `[18, 2, 17]`. Pop → **17**.
- Peek → **2**. Size → **2**.
- Đáp án: **6, 17, 2, 2**, tức là phương án B.

**Queue:** enqueue 11, 2, 16; dequeue và in; enqueue 17; dequeue và in; in peek; in size.

- Sau 3 lần enqueue: `[11, 2, 16]` (đầu là 11). Dequeue → **11**.
- Enqueue 17: `[2, 16, 17]`. Dequeue → **2**.
- Peek → **16**. Size → **2**.
- Đáp án: **11, 2, 16, 2**, tức là phương án C.

Mình đã chạy lại cả hai bằng `ArrayDeque` để chắc chắn.

### Bài 3: Tự viết ArrayList và bổ sung method

Đề: từ class ArrayList tự viết trong bài, thêm `clear`, `contains`, `get`, `indexOf`, `lastIndexOf`, `set`, `trimToSize`, `addFirst`, `addLast`, `removeFirst`, `removeLast`, `getFirst`, `getLast`.

:::pitfall[ArrayList tự viết phải so `size` với `array.length`, không với trường `capacity` riêng]{level=junior}
Trong code mẫu ArrayList tự viết của slide, trường `capacity` được khai báo nhưng không bao giờ được gán, nên luôn bằng 0. Lần `add` đầu tiên `isFull()` trả `true` (0 == 0) và mảng bị thay bằng mảng **1 phần tử**; từ lần thứ hai `isFull()` luôn `false` (size ≠ 0) nên `add` thứ hai ném `ArrayIndexOutOfBoundsException`. Cách sửa: so sánh `size` với `array.length`, bỏ hẳn trường `capacity`. Ngoài ra nên dùng generic `<E>` thay vì `Object`, và ném exception thay vì in "Index is invalid" rồi lặng lẽ bỏ qua.
:::

Lời giải của mình (generic, đã chạy test):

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
}
```

Giải thích nhanh:

- `System.arraycopy` xử lý đúng cả khi vùng nguồn và đích chồng nhau, nên dùng nó để dịch phải (khi chèn) và dịch trái (khi xoá), thay cho vòng `for` thủ công.
- `getFirst` trên list rỗng ném `NoSuchElementException`, giống hành vi của `ArrayList.getFirst()` trong Java 21.
- `Objects.equals` giúp `indexOf(null)` hoạt động đúng.

### Bài 4: Tự viết LinkedList và bổ sung method

Đề: từ class LinkedList (singly, có `head`, `tail`, `size`) trong bài, thêm `clear`, `contains`, `indexOf`, `lastIndexOf`, `set`, `getFirst`, `getLast`.

:::pitfall[Lỗi hay gặp khi tự viết singly linked list]{level=junior}
Code mẫu singly linked list (có `head`, `tail`, `size`) trong slide có vài lỗi đáng học:
- `addLast` gọi `get(size - 1)` để tìm node cuối (O(n)) trong khi đã có sẵn `tail` (O(1)).
- `removeLast` khi list chỉ có 1 phần tử gọi `get(-1)` → trả về `null` → `NullPointerException`.
- `remove(i)` tìm `Node(i-1)` rồi lại duyệt lại từ đầu để tìm `Node(i+1)`, trong khi `Node(i+1)` chính là `node(i-1).next.next`. Và nếu xoá đúng node cuối qua nhánh "giữa" thì `tail` không được cập nhật.
- `show()` gọi `get(i)` trong vòng lặp nên là **O(n²)**. Duyệt linked list luôn phải đi theo `next`.
- Class `Node` không có constructor `Node(e)` mà code lại gọi `new Node(e)`.
:::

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

### Bài 5: Dùng ArrayList để quản lý một dãy số

Đề: chương trình cho phép thêm, sửa, xoá và xem một tập các số.

```java
import java.util.ArrayList;
import java.util.List;
import java.util.Scanner;

public class NumberManager {
    public static void main(String[] args) {
        List<Integer> numbers = new ArrayList<>();
        Scanner in = new Scanner(System.in);
        while (true) {
            System.out.print("1-Add 2-Update 3-Delete 4-Show 0-Exit: ");
            int choice = in.nextInt();
            switch (choice) {
                case 1 -> {
                    System.out.print("Value: ");
                    numbers.add(in.nextInt());
                }
                case 2 -> {
                    System.out.print("Index and new value: ");
                    int idx = in.nextInt(), val = in.nextInt();
                    if (idx >= 0 && idx < numbers.size()) numbers.set(idx, val);
                    else System.out.println("Invalid index");
                }
                case 3 -> {
                    System.out.print("Value to delete: ");
                    // ép sang Integer để gọi remove(Object), không phải remove(int index)
                    boolean removed = numbers.remove(Integer.valueOf(in.nextInt()));
                    System.out.println(removed ? "Deleted" : "Not found");
                }
                case 4 -> System.out.println(numbers);
                case 0 -> { return; }
                default -> System.out.println("Unknown option");
            }
        }
    }
}
```

### Bài 6: Dùng HashMap đếm số lần xuất hiện của từ

Đề: nhập một đoạn văn, đếm mỗi từ xuất hiện bao nhiêu lần và in kết quả.

```java
static Map<String, Integer> countWords(String text) {
    Map<String, Integer> counts = new TreeMap<>();      // TreeMap để in theo thứ tự chữ cái
    for (String word : text.toLowerCase().split("[^\\p{L}\\p{N}]+")) {
        if (word.isEmpty()) continue;
        counts.merge(word, 1, Integer::sum);           // chưa có -> 1, có rồi -> cộng 1
    }
    return counts;
}
// "Java is fun. Java, is it? fun fun" -> {fun=3, is=2, it=1, java=2}
```

Điểm cần chú ý: chuẩn hoá chữ hoa/thường, tách theo ký tự **không phải chữ/số** (`\p{L}` khớp cả chữ tiếng Việt có dấu), và dùng `merge` thay cho cặp `containsKey` + `put`. Nếu chỉ cần đếm, không cần thứ tự, `HashMap` nhanh hơn. Stream API cũng làm được: `Collectors.groupingBy(w -> w, Collectors.counting())`.

### Bài 7: Dùng HashSet đếm số phân biệt

Đề: đếm có bao nhiêu giá trị khác nhau trong một dãy số, ví dụ `1, 2, 2, 3, 4, 5, 4` có 5 số khác nhau.

```java
static int countDistinct(int[] nums) {
    Set<Integer> seen = new HashSet<>();
    for (int n : nums) seen.add(n);   // add trùng sẽ bị bỏ qua
    return seen.size();
}
// hoặc: Arrays.stream(nums).distinct().count()
```

O(n) thời gian, O(n) bộ nhớ. Nếu không được dùng thêm bộ nhớ, có thể sort rồi đếm số lần giá trị thay đổi: O(n log n).

### Bài 8: Dùng Stack đảo ngược chuỗi

```java
static String reverse(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (char c : s.toCharArray()) stack.push(c);
    StringBuilder sb = new StringBuilder(s.length());
    while (!stack.isEmpty()) sb.append(stack.pop());
    return sb.toString();
}
```

Bài này để luyện LIFO; trong code thật thì dùng `new StringBuilder(s).reverse()`.

:::pitfall[Đảo chuỗi theo từng `char` làm hỏng emoji (surrogate pair)]{level=mid}
Đảo chuỗi bằng cách duyệt theo `char` (ví dụ push từng `char` vào stack rồi pop ra) sẽ làm hỏng các ký tự ngoài BMP như emoji (surrogate pair), còn `StringBuilder.reverse()` xử lý đúng trường hợp này.
:::

### Bài 9: Dùng Queue in dãy số theo đúng thứ tự nhập

```java
Scanner in = new Scanner(System.in);
int n = in.nextInt();
Queue<Integer> queue = new ArrayDeque<>();
for (int i = 0; i < n; i++) queue.offer(in.nextInt());
while (!queue.isEmpty()) System.out.print(queue.poll() + " ");
```

FIFO nên thứ tự in ra trùng với thứ tự nhập vào.

## Câu hỏi phỏng vấn

### Junior

:::interview[Array và ArrayList khác nhau thế nào?]{level=junior}
Array có kích thước cố định sau khi tạo, chứa được primitive (`int[]`). ArrayList là mảng động bọc một `Object[]`, tự tăng kích thước, chỉ chứa object (nên `int` bị boxing thành `Integer`), có sẵn nhiều method tiện ích và generic.
:::

:::interview[Stack và Queue khác nhau thế nào? Cho ví dụ ứng dụng.]{level=junior}
Stack là LIFO, chỉ thao tác ở đỉnh: call stack, undo, kiểm tra ngoặc, DFS. Queue là FIFO, thêm ở cuối lấy ở đầu: BFS, hàng đợi job, buffer producer/consumer.
:::

:::interview[Tại sao truy cập phần tử thứ i của mảng là O(1), còn của linked list là O(n)?]{level=junior}
Mảng nằm liền kề nên địa chỉ tính thẳng bằng `base + i * size`. Linked list không có công thức địa chỉ, phải đi theo `next` từ `head` qua i node.
:::

:::interview[Vì sao khi override equals thì phải override hashCode?]{level=junior}
Contract: hai object `equals` nhau phải có cùng `hashCode`. HashMap/HashSet dùng `hashCode` để chọn bucket trước rồi mới so `equals`. Nếu chỉ override `equals`, hai object "bằng nhau" có thể nằm ở hai bucket khác nhau, nên set chứa trùng và map không `get` lại được.
:::

:::interview[Comparable và Comparator khác nhau thế nào? Khi nào dùng cái nào?]{level=junior}
`Comparable` (`compareTo`) là thứ tự tự nhiên nằm trong class, mỗi class chỉ có một, ví dụ `String`, `Integer`, `LocalDate`. `Comparator` (`compare`) là thứ tự bên ngoài, viết được nhiều cái và dùng được cho class không sửa được. Thứ tự hiển nhiên thì implement `Comparable`; thứ tự theo nghiệp vụ hoặc theo màn hình thì dùng `Comparator.comparing(...).thenComparing(...)`.
:::

### Mid

:::interview[ArrayList tăng kích thước như thế nào và vì sao add là O(1) amortized?]{level=mid}
Constructor mặc định dùng mảng rỗng; lần add đầu cấp 10 ô. Khi đầy, tạo mảng mới khoảng 1.5 lần và copy sang. Vì capacity tăng theo cấp số nhân, tổng chi phí copy qua n lần add bị chặn bởi một hằng số nhân n, nên trung bình mỗi lần add là O(1), dù một lần riêng lẻ có thể là O(n).
:::

:::interview[Khi nào LinkedList thực sự tốt hơn ArrayList?]{level=mid}
Hiếm khi. Chỉ khi chèn/xoá nhiều ở giữa thông qua một `ListIterator` đang đứng sẵn ở vị trí đó, hoặc khi cần thêm/xoá ở đầu mà không muốn dùng `ArrayDeque`. Trong đa số benchmark, ArrayList thắng nhờ cache locality và ít object hơn; LinkedList tốn ~24 byte overhead mỗi node và làm GC vất vả hơn.
:::

:::interview[ConcurrentModificationException xảy ra khi nào? Xử lý ra sao?]{level=mid}
Khi collection bị sửa cấu trúc (thêm/xoá) trong lúc đang duyệt bằng iterator, kể cả trong cùng một luồng, ví dụ `list.remove(x)` bên trong for-each. Iterator so `modCount` với giá trị mong đợi và ném exception (fail-fast). Cách sửa: `iterator.remove()`, `removeIf`, duyệt trên bản copy, hoặc dùng collection concurrent.
:::

:::interview[Thêm hai object khác nhau vào `TreeSet` nhưng `size()` vẫn là 1. Vì sao?]{level=mid}
`TreeSet`/`TreeMap` xác định trùng bằng `compareTo` hoặc Comparator, không gọi `equals`/`hashCode`. Nếu thứ tự chỉ so một phần field (ví dụ tuổi rồi tên) thì hai object khác id nhưng cùng tuổi và tên có `compare == 0`, phần tử thứ hai bị bỏ qua âm thầm. Sửa bằng cách thêm khoá phân biệt cuối chuỗi (`thenComparingInt(Member::id)`) để thứ tự nhất quán với `equals`.
:::

:::interview[Iterator fail-fast và fail-safe khác nhau thế nào?]{level=mid}
Fail-fast (`ArrayList`, `HashMap`) kiểm tra `modCount` và ném `ConcurrentModificationException` nếu collection bị sửa bằng đường khác ngoài iterator; chỉ là best effort. "Fail-safe" là cách gọi không chính thức cho hai loại: weakly consistent (`ConcurrentHashMap`: không ném, có thể thấy hoặc không thấy thay đổi mới) và snapshot (`CopyOnWriteArrayList`: duyệt trên bản chụp, mỗi lần ghi copy cả mảng). Chọn theo tỉ lệ đọc/ghi và việc có nhiều luồng hay không.
:::

:::interview[Vì sao nên dùng ArrayDeque thay cho Stack?]{level=mid}
`Stack` kế thừa `Vector`: mọi method đều synchronized (chậm không cần thiết), và lộ các method truy cập theo index nên phá vỡ LIFO. `ArrayDeque` là mảng vòng, push/pop O(1) amortized, không lock, không tạo node. Javadoc khuyến nghị dùng `Deque`.
:::

:::interview[offer/poll/peek khác add/remove/element thế nào?]{level=mid}
Nhóm `offer/poll/peek` báo lỗi bằng giá trị trả về (`false`/`null`); nhóm `add/remove/element` ném exception (`IllegalStateException`, `NoSuchElementException`). Với queue có giới hạn hoặc khi rỗng là chuyện bình thường, dùng nhóm đầu.
:::

### Senior

:::interview[Mô tả cách HashMap hoạt động trong Java 8+.]{level=senior}
Mảng bucket kích thước lũy thừa 2 (mặc định 16). Hash được trộn bằng `h ^ (h >>> 16)`, index = `hash & (n-1)`. Collision nối thành list; bucket từ 8 node trở lên và table ≥ 64 thì chuyển thành cây đỏ-đen (worst case O(log n)), giảm còn 6 thì về lại list. Vượt `capacity * 0.75` thì gấp đôi table và chia lại entry. Không thread-safe; cho phép một key null.
:::

:::interview[Dùng object mutable làm key của HashMap có vấn đề gì?]{level=senior}
Nếu field tham gia `hashCode` bị đổi sau khi put, entry vẫn nằm ở bucket cũ còn `get` tính ra bucket mới, nên không tìm thấy. Entry đó thành "rác" không lấy lại được, gây memory leak. Dùng key immutable (String, record, Long).
:::

:::interview[Vì sao cache locality có thể quan trọng hơn Big-O?]{level=senior}
Big-O bỏ qua hằng số. Một cache miss tốn ~100 ns, còn đọc từ L1 ~1 ns. Duyệt mảng liền kề tận dụng cache line 64 byte và prefetcher; duyệt linked list là pointer chasing, mỗi bước có thể miss. Vì vậy chèn giữa O(n) của ArrayList (một lần `arraycopy` liền khối) thường nhanh hơn việc *tìm tới* vị trí O(n) trên LinkedList, dù cả hai đều O(n).
:::

:::interview[Chọn queue nào cho producer/consumer trong production? Vì sao bounded?]{level=senior}
`ArrayBlockingQueue` hoặc `LinkedBlockingQueue` **có capacity**. Queue không giới hạn che giấu việc consumer chậm hơn producer cho tới khi heap đầy và `OutOfMemoryError`. Queue có giới hạn tạo backpressure: producer bị chặn hoặc nhận `false` từ `offer`, từ đó có thể từ chối request, đổ ra chỗ khác hoặc scale consumer. `ThreadPoolExecutor` mặc định của `Executors.newFixedThreadPool` dùng `LinkedBlockingQueue` không giới hạn; đây là một cái bẫy hay gặp.
:::

:::interview[Thiết kế LRU cache bằng Java Collections như thế nào?]{level=senior}
Dùng `LinkedHashMap(capacity, 0.75f, true)` (accessOrder = true để mỗi lần get đẩy entry về cuối) và override `removeEldestEntry` trả về `size() > capacity`. Get/put O(1). Tự làm thì kết hợp HashMap (key → node) với doubly linked list. Đa luồng thì cần lock, hoặc dùng thư viện như Caffeine.
:::

:::interview[Xoá phần tử áp chót của `ArrayList` trong for-each không ném `ConcurrentModificationException`. Vì sao?]{level=senior}
for-each gọi `hasNext()` trước `next()`, và `hasNext()` của iterator `ArrayList` chỉ là `cursor != size`. Xoá phần tử áp chót làm `size` giảm đúng bằng `cursor`, nên `hasNext()` trả về `false` và vòng lặp dừng trước khi `next()` kịp kiểm tra `modCount`. Không có exception nhưng phần tử cuối bị bỏ qua. Bài học: fail-fast chỉ là best effort, phải dùng `iterator.remove()` hoặc `removeIf`.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| contiguous memory | /kənˈtɪɡjuəs/ | bộ nhớ liền kề | "Arrays store elements in contiguous memory, so index access is constant time." |
| node | /noʊd/ | nút | "Each node holds a value and a reference to the next node." |
| pointer / reference | /ˈpɔɪntər/ | con trỏ / tham chiếu | "Inserting only requires updating two references." |
| traverse | /trəˈvɜːrs/ | duyệt qua | "To find the k-th element we have to traverse the list from the head." |
| LIFO / FIFO | /ˈlaɪfoʊ/ /ˈfaɪfoʊ/ | vào sau ra trước / vào trước ra trước | "A stack is LIFO, while a queue is FIFO." |
| push / pop / peek | /pʊʃ/ /pɑːp/ /piːk/ | đẩy vào / lấy ra / xem đỉnh | "Peek returns the top element without removing it." |
| enqueue / dequeue | /ɛnˈkjuː/ /diːˈkjuː/ | thêm vào hàng đợi / lấy khỏi hàng đợi | "We enqueue at the tail and dequeue from the head." |
| amortized | /ˈæmərtaɪzd/ | chi phí trung bình (khấu hao) | "Appending to an ArrayList is amortized O(1)." |
| capacity | /kəˈpæsəti/ | sức chứa | "Capacity is the length of the backing array, size is how many elements it holds." |
| resize / grow | /riːˈsaɪz/ | tăng kích thước | "When the array is full, it grows by about fifty percent." |
| cache locality | /kæʃ loʊˈkæləti/ | tính cục bộ bộ nhớ đệm | "ArrayList usually wins because of better cache locality." |
| collision | /kəˈlɪʒən/ | va chạm (trùng bucket) | "Collisions are chained in a bucket and treeified when they get long." |
| load factor | /loʊd ˈfæktər/ | hệ số tải | "The default load factor of 0.75 trades memory for fewer collisions." |
| bucket | /ˈbʌkɪt/ | ô chứa trong bảng băm | "The key's hash decides which bucket it lands in." |
| fail-fast | /feɪl fæst/ | phát hiện lỗi sớm | "ArrayList iterators are fail-fast, not thread-safe." |
| thread-safe | /θrɛd seɪf/ | an toàn đa luồng | "HashMap isn't thread-safe; use ConcurrentHashMap instead." |
| backpressure | /ˈbækˌprɛʃər/ | áp lực ngược | "A bounded queue gives us backpressure when consumers fall behind." |
| immutable | /ɪˈmjuːtəbəl/ | bất biến | "Map keys should be immutable." |
| boxing | /ˈbɑːksɪŋ/ | đóng gói primitive thành object | "A List of Integer has boxing overhead compared with an int array." |
| natural ordering | /ˈnætʃrəl ˈɔːrdərɪŋ/ | thứ tự tự nhiên (Comparable) | "TreeSet uses the natural ordering unless I pass a Comparator." |
| consistent with equals | | nhất quán với equals | "The comparator should be consistent with equals, or a TreeSet silently drops elements." |
| weakly consistent | /ˈwiːkli/ | nhất quán yếu (iterator) | "ConcurrentHashMap iterators are weakly consistent; they never throw CME." |
| range query | /reɪndʒ ˈkwɪri/ | truy vấn theo khoảng | "TreeMap handles range queries with subMap and floorEntry." |

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
