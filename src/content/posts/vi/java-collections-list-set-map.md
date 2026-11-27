---
title: "Java Collections: List, Set và Map"
description: "Vì sao một lệnh removeAll treo request vài chục giây: chọn List, Set, Map hay Queue theo thao tác gọi nhiều nhất, bảng chọn collection, equals và hashCode trong HashSet, collection không sửa được (List.of, toList), và cách duyệt code collection do AI viết."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [java-collections, arraylist, hashset, hashmap, equals-hashcode]
---

> Cụm bài **Cấu trúc dữ liệu**: [1. Array, Linked List, Stack, Queue](/posts/cau-truc-du-lieu) · **2. List, Set, Map** · [3. TreeMap, Comparator, Iterator](/posts/treemap-comparator-va-iterator) · [4. Bên trong ArrayList, HashMap](/posts/java-collections-ben-trong-jdk)

:::summary
```mermaid
flowchart LR
  Q{"Thao tác gọi nhiều nhất"} -->|"theo vị trí, cho trùng"| L["ArrayList"]
  Q -->|"đã có chưa"| S["HashSet"]
  Q -->|"tra theo key"| M["HashMap"]
  Q -->|"lấy ra lần lượt"| D["ArrayDeque, PriorityQueue"]
  Q -->|"gần nhất, theo khoảng"| T["TreeMap, TreeSet"]
```

- Chọn collection theo thao tác gọi nhiều nhất: `contains` trên `ArrayList` là O(n), trên `HashSet` là O(1) trung bình.
- Mặc định `ArrayList`, `HashSet`, `HashMap`, `ArrayDeque`; cần thứ tự chèn thì bản `Linked...`, cần sắp xếp thì bản `Tree...`.
- `HashSet`/`HashMap` dùng `hashCode` chọn bucket, `equals` quyết định trùng: override cả hai, trên cùng các field.
- `List.of`, `Map.of`, `stream().toList()` trả collection không sửa được: `add` ném `UnsupportedOperationException`.
- Xoá lúc duyệt dùng `removeIf`; `list.remove(1)` trên `List<Integer>` xoá theo index; `merge`/`computeIfAbsent` thay "`get`, kiểm `null`, `put`".

**Đọc tiếp nếu:** bạn đang chọn collection cho một tính năng mới, hoặc sắp duyệt code AI viết có `List`, `Set`, `Map`.
:::

::::sheet
### Collection và Map
Java có hai nhóm container: **`Collection`** chứa tập phần tử, **`Map`** chứa cặp key/value (không kế thừa `Collection`). Chọn theo dữ liệu: cần thứ tự, cần duy nhất hay tra theo key.

| Interface | Đặc điểm | Class hay dùng |
| --- | --- | --- |
| `List` | Có thứ tự, cho trùng | `ArrayList` |
| `Set` | Không trùng | `HashSet`, `TreeSet` |
| `Map` | Key/value, key duy nhất | `HashMap` |
| `Queue`/`Deque` | FIFO, LIFO, ưu tiên | `ArrayDeque`, `PriorityQueue` |

### ArrayList và cách xoá an toàn
**`ArrayList`** là mảng động. Khai báo bằng interface để đổi implementation chỉ sửa một dòng. Xoá lúc duyệt thì dùng **`removeIf`** hoặc `iterator.remove()`.

```java
List<Integer> list = new ArrayList<>();
for (Integer x : list) list.remove(x); // CME
list.removeIf(x -> x < 0);             // đúng
list.remove(1);                // xoá index 1
list.remove(Integer.valueOf(1)); // xoá giá trị 1
```

### HashSet tìm trùng thế nào
`HashSet` là `HashMap` chỉ dùng key: **`hashCode`** chọn bucket (ô bảng băm), **`equals`** quyết định trùng. Class phải override cả hai.

```mermaid
flowchart TD
  A["add(e)"] --> B["hashCode chọn bucket"]
  B --> C{"Bucket có phần tử equals e?"}
  C -->|có| D["Không thêm, trả false"]
  C -->|không| E["Thêm vào bucket, trả true"]
```

### Chọn loại Set
Mặc định **`HashSet`**; cần thứ tự thêm vào thì **`LinkedHashSet`**; cần sắp xếp hoặc truy vấn khoảng thì **`TreeSet`** (cây đỏ-đen).

| Set | Thứ tự duyệt | Chi phí |
| --- | --- | --- |
| `HashSet` | Không đảm bảo | O(1) trung bình |
| `LinkedHashSet` | Thứ tự thêm | O(1) trung bình |
| `TreeSet` | Tăng dần | O(log n) |

### Map gọn từ Java 8
Bỏ kiểu "`get`, kiểm `null`, `put`" bằng các method mới. Hàm trong `merge`/`compute` trả `null` nghĩa là **xoá entry**.

- `getOrDefault(k, 0)`: chỉ đọc
- `merge(word, 1, Integer::sum)`: đếm số lần
- `computeIfAbsent(k, x -> new ArrayList<>())`: tạo khi thiếu
- Nhiều thread dùng chung: `ConcurrentHashMap`

### Ghi nhớ
- `Map` không kế thừa `Collection`.
- Override `equals` thì phải override `hashCode`.
- Xoá lúc duyệt: `removeIf` hoặc `iterator.remove()`.
- Bọc tham số `removeAll` bằng `HashSet` để tránh O(n·m).
### Điểm phỏng vấn
- Vì sao override cả hashCode? → Bằng nhau phải cùng hash, bucket chọn trước.
- HashSet, LinkedHashSet, TreeSet? → Mặc định Hash; giữ thứ tự Linked; sắp xếp Tree.
- ConcurrentHashMap khác synchronizedMap? → Đọc không khoá, ghi chỉ khoá bucket.
### Lỗi thường gặp
- Quên `hashCode`, `HashSet` chứa hai object "bằng nhau".
- `list.remove(1)` trên `List<Integer>` xoá index chứ không phải giá trị.
- `Collections.copy` vào list rỗng: cần size đủ, capacity không tính.
::::

## 1. Vấn đề thật

Job đồng bộ gọi `active.removeAll(cancelled)` trên hai `ArrayList` 100.000 phần tử. Mỗi phần tử của `active` quét lại cả `cancelled`: khoảng 10¹⁰ phép so sánh, request treo vài chục giây. Bọc `new HashSet<>(cancelled)` thì còn khoảng 2·10⁵ phép.

## 2. Vì sao chọn sai collection lại đắt

**Ý chính:** mỗi collection được dựng để trả lời nhanh **một** câu hỏi; hỏi nó câu khác thì nó vẫn trả lời đúng, chỉ là bằng cách duyệt hết.

Hình dung: `List` là hàng người xếp số, `Set` là danh sách khách mời (mỗi người một lần), `Map` là danh bạ tra theo tên.

```mermaid
flowchart TD
  C["Dữ liệu"] --> A["Mảng liền: hỏi theo vị trí O(1)"]
  C --> H["Bảng băm: hỏi theo giá trị, key O(1)"]
  C --> T["Cây có thứ tự: hỏi gần nhất, khoảng O(log n)"]
  A --> X["hỏi 'có x không' thì duyệt hết: O(n)"]
```

Ngôn ngữ nào cũng có ba khối này: Python `list`/`set`/`dict`, Go slice/`map`, JavaScript `Array`/`Set`/`Map`. `array.includes` trong vòng lặp ở Node cũng là O(n²) như `List.contains` trong Java.

| Thao tác | `ArrayList` | `HashSet`/`HashMap` | `TreeSet`/`TreeMap` |
| --- | --- | --- | --- |
| `get(i)` theo vị trí | O(1) | không có | không có |
| `contains`, `get(key)` | O(n) | O(1) trung bình | O(log n) |
| Thêm/xoá ở đầu | O(n) | O(1) | O(log n) |
| Thứ tự duyệt | thứ tự thêm | không đảm bảo | tăng dần |

## 3. Mô hình tư duy

**Ý chính:** hỏi "thao tác nào gọi nhiều nhất, có cần thứ tự không, có ai sửa nó không" rồi tra bảng. Khai báo biến bằng interface (`List<String> x = new ArrayList<>()`) để đổi lựa chọn chỉ sửa một dòng.

| Cần | Chọn | Dùng khi | Không dùng khi |
| --- | --- | --- | --- |
| Dãy có thứ tự, cho trùng | `ArrayList` | duyệt, truy cập theo index, thêm cuối | hay hỏi "có x không" trên nhiều phần tử |
| Duy nhất, hỏi "đã có chưa" | `HashSet` | blocklist, id đã xử lý | cần thứ tự duyệt ổn định |
| Duy nhất, giữ thứ tự thêm | `LinkedHashSet` | bỏ trùng mà giữ thứ tự, "xem gần đây" | cần sắp theo giá trị |
| Tra theo key | `HashMap` | cache, đếm, nhóm theo key | key là object sửa được |
| Map giữ thứ tự chèn | `LinkedHashMap` | JSON trả ra, LRU cache | cần sắp theo key |
| Sắp xếp, gần nhất, khoảng | `TreeSet`, `TreeMap` ([phần 3](/posts/treemap-comparator-va-iterator)) | bảng xếp hạng, bậc phí | chỉ sort một lần lúc in |
| Hàng đợi, stack | `ArrayDeque` | FIFO, LIFO, một thread | nhiều thread: `BlockingQueue` |
| Lấy theo độ ưu tiên | `PriorityQueue` | job ưu tiên, top-k | cần duyệt theo thứ tự đã sắp |
| Hằng số, trả ra ngoài | `List.of`, `Map.of`, `List.copyOf` | không ai được sửa | caller cần `add` |
| Nhiều thread cùng ghi | `ConcurrentHashMap` | cache, bộ đếm dùng chung | một thread: `HashMap` đủ |

`Map` không kế thừa `Collection`. `java.util.Stack` là class cũ kế thừa `Vector`: dùng `ArrayDeque` thay.

## 4. Trong Java

**Ý chính:** phần lớn lỗi collection nằm ở bốn dòng: `equals`/`hashCode`, xoá lúc duyệt, `remove(int)` và collection không sửa được.

```java
List<String> names = new ArrayList<>(List.of("An", "Binh", "Chi")); // interface bên trái
names.removeIf(n -> n.startsWith("B"));          // xoá lúc duyệt: đúng
List<Integer> ids = new ArrayList<>(List.of(5, 1, 7));
ids.remove(1);                                   // xoá index 1 -> [5, 7]
ids.remove(Integer.valueOf(7));                  // xoá giá trị 7 -> [5]

record Email(String value) {}                    // record tự sinh equals/hashCode
Set<Email> emails = new HashSet<>();
emails.add(new Email("a@x.com"));
emails.add(new Email("a@x.com"));                // false: size() vẫn là 1

Map<String, Integer> counts = new HashMap<>();
counts.merge("java", 1, Integer::sum);           // chưa có -> 1, có rồi -> cộng 1

List<String> fixed = List.of("a", "b");
fixed.add("c");                                  // UnsupportedOperationException
```

Ngôn ngữ khác: Go không có set, dùng `map[K]struct{}`; C# có `List<T>`, `HashSet<T>`, `Dictionary<K,V>`; Node.js có `Set` và `Map` so key bằng `===` nên hai object cùng nội dung vẫn là hai key.

::::deep[Collection không sửa được: List.of, Map.of, toList và view]
- `List.of`, `List.copyOf`, `Set.of`, `Map.of` trả collection **không sửa được**: mọi method sửa (`add`, `remove`, `set`, `put`) luôn ném `UnsupportedOperationException`. Phần tử bên trong không tự thành bất biến: list chứa object sửa được thì nội dung vẫn có thể "đổi".
- Chúng **không nhận `null`**: `List.of("a", null)` ném `NullPointerException`, `List.of(...).contains(null)` cũng ném.
- `Map.of` ném `IllegalArgumentException` khi key trùng, nhận tối đa 10 cặp (nhiều hơn dùng `Map.ofEntries(entry(k, v), ...)`). Thứ tự duyệt **không xác định và có thể đổi**, nên đừng viết test dựa vào thứ tự in ra của `Map.of`/`Set.of`.
- `stream().toList()` (Java 16+) trả list không sửa được; `Collectors.toList()` không hứa kiểu trả về. Cần list sửa được thì `Collectors.toCollection(ArrayList::new)` hoặc `new ArrayList<>(...)`.
- `Collections.unmodifiableList(list)` là **view**: không sửa qua nó được, nhưng ai giữ `list` gốc sửa thì view thấy thay đổi. `List.copyOf(list)` là bản sao độc lập.
::::

::::deep[Java 21: SequencedCollection]
Từ Java 21 ([JEP 431](https://openjdk.org/jeps/431)), `List`, `Deque`, `LinkedHashSet`, `SortedSet` cùng implement `SequencedCollection`: `getFirst()`, `getLast()`, `addFirst()`, `addLast()`, `removeFirst()`, `removeLast()` và `reversed()` (một view đảo thứ tự). `list.getFirst()` thay `list.get(0)`, `list.getLast()` thay `list.get(list.size() - 1)`; collection rỗng thì ném `NoSuchElementException`.

`LinkedHashSet.addFirst(e)` khi `e` đã có thì **dời** nó lên đầu, còn `add(e)` không đổi thứ tự. Phía map là `SequencedMap` (`LinkedHashMap`, `TreeMap`), ở [phần 3](/posts/treemap-comparator-va-iterator).
::::

::::deep[Sơ đồ Collections Framework và khi nào dùng từng interface]
`Collection` chứa một tập phần tử, `Map` chứa cặp key/value và **không** kế thừa `Collection`; chọn theo việc cần thứ tự, cần duy nhất hay cần tra theo key.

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

| Interface | Đặc điểm | Class hay dùng |
| --- | --- | --- |
| `List` | Có thứ tự, có index, cho trùng | `ArrayList` |
| `Set` | Không trùng (theo `equals` hoặc theo `compareTo`) | `HashSet`, `LinkedHashSet`, `TreeSet` |
| `Map` | Cặp key/value, key không trùng | `HashMap`, `LinkedHashMap`, `TreeMap` |
| `Queue`/`Deque` | Lấy ra theo FIFO, LIFO hoặc độ ưu tiên | `ArrayDeque`, `PriorityQueue` |

Khai báo biến bằng **interface** (`List<String> names = new ArrayList<>()`): đổi sang implementation khác (ví dụ `CopyOnWriteArrayList`) chỉ sửa một dòng.

**Khi nào dùng từng interface**

| Interface | Dùng khi | Ví dụ đời thực |
| --- | --- | --- |
| `List` | Cần giữ đúng thứ tự thêm vào hoặc truy cập theo vị trí | Danh sách học viên theo thứ tự đăng ký |
| `Set` | Cần tính duy nhất, hỏi "đã có chưa" | Tập email đã đăng ký, mã nhân viên |
| `Map` | Cần tra cứu theo key | Danh bạ số điện thoại → tên, giỏ hàng mã sản phẩm → số lượng |
| `Queue`/`Deque` | Xử lý lần lượt, hàng đợi việc | Hàng đợi gửi email, lịch sử "Back" |

- Khai báo bằng interface thì code phía sau chỉ phụ thuộc hợp đồng của `List`, không phụ thuộc class cụ thể.
::::

::::deep[Collection và List]
`List` thêm thứ tự và method theo vị trí; bulk operation (`addAll`, `removeAll`, `retainAll`...) làm phép tập hợp nhưng sửa chính collection gọi nó.

Bulk operation trả `boolean` nghĩa là "collection này **có bị thay đổi** không", không phải "thành công hay thất bại".

| Method | Ý nghĩa | Tương đương tập hợp |
| --- | --- | --- |
| `addAll(c)` | Thêm mọi phần tử của `c` | Hợp (với `Set`) |
| `containsAll(c)` | Có chứa **mọi** phần tử của `c` không (chỉ đọc) | Kiểm tra tập con |
| `removeAll(c)` | Xoá mọi phần tử có trong `c` | Hiệu `A \ B` |
| `retainAll(c)` | Chỉ giữ lại phần tử có trong `c` | Giao `A ∩ B` |

```java
List<String> backend  = new ArrayList<>(List.of("java", "sql", "git", "docker"));
List<String> frontend = List.of("js", "git", "docker", "css");

List<String> common = new ArrayList<>(backend);
common.retainAll(frontend);                         // true, common = [git, docker]

List<String> onlyBackend = new ArrayList<>(backend);
onlyBackend.removeAll(new HashSet<>(frontend));     // [java, sql]

backend.containsAll(List.of("java", "git"));        // true

Object[] raw     = backend.toArray();                // Object[], không ép kiểu sang String[] được
String[] typed   = backend.toArray(new String[0]);   // String[]
String[] typed11 = backend.toArray(String[]::new);   // Java 11+, gọn hơn

new ArrayList<>(List.of(1, 2)).equals(new LinkedList<>(List.of(1, 2))); // true: List so theo thứ tự phần tử
List.of(1, 2).equals(List.of(2, 1));                                     // false
```

Muốn giữ bản gốc thì copy ra trước. `retainAll` trên `List.of(...)` (bất biến) ném `UnsupportedOperationException`.

:::pitfall[`removeAll`/`retainAll` với tham số là List lớn có thể thành O(n·m)]{level=mid}
`a.removeAll(b)` gọi `b.contains(x)` cho từng phần tử của `a`: `b` là `ArrayList` thì O(n·m), hai list 100.000 phần tử là ~10¹⁰ phép so sánh. Bọc `new HashSet<>(b)`: O(n + m), miễn `equals`/`hashCode` đúng. Tương tự `retainAll`, `containsAll`.
:::

**Các method còn lại của Collection và List**

- `Collection`: `add`, `remove`, `contains`, `size`, `isEmpty`, `iterator`, `stream`...
- `List` thêm: `get(i)`, `set(i, e)`, `add(i, e)`, `remove(i)`, `indexOf`, `lastIndexOf`, `subList`.

| Method | Ý nghĩa |
| --- | --- |
| `clear()` | Xoá hết |
| `toArray()` / `toArray(T[])` | Chép ra mảng |
| `equals(o)` | So nội dung theo hợp đồng của interface con |
::::

::::deep[ArrayList]
Mảng động (tự nới rộng khi đầy) implement `List`; có bốn cách duyệt, muốn xoá trong lúc duyệt thì chỉ dùng `iterator.remove()` hoặc `removeIf`.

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
Gọi `names.remove(...)` trong for-each trên `ArrayList` là lỗi; dùng `iterator.remove()` hoặc `names.removeIf(n -> n.startsWith("B"))`.
:::

:::pitfall[`list.remove(1)` trên `List<Integer>` xoá theo index, không theo giá trị]{level=junior}
`list.remove(1)` xoá phần tử ở **index 1**; `list.remove(Integer.valueOf(1))` mới xoá **giá trị 1**.
:::
::::

::::deep[Lớp tiện ích Collections]
`java.util.Collections` (có chữ **s**) là hộp đồ nghề static: sort, đảo, trộn, min/max, đếm, bọc thành list chỉ đọc hoặc đồng bộ.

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

**Thêm method: reverseOrder, binarySearch, copy, fill, disjoint**

```java
List<Integer> nums = new ArrayList<>(List.of(5, 1, 4, 2, 3));
Collections.sort(nums, Collections.reverseOrder());   // [5, 4, 3, 2, 1], sort theo Comparator
int min = Collections.min(nums);                      // 1 (cũng có min/max nhận Comparator)
String shortest = Collections.min(List.of("pear", "fig", "banana"),
                                  Comparator.comparing(String::length)); // "fig"

Collections.sort(nums);                               // [1, 2, 3, 4, 5]
int idx = Collections.binarySearch(nums, 4);          // 3; list phải đã sort
int miss = Collections.binarySearch(nums, 9);         // -6 = -(điểm chèn) - 1

List<Integer> dest = new ArrayList<>(Collections.nCopies(nums.size(), 0));
Collections.copy(dest, nums);                         // dest = [1, 2, 3, 4, 5]
Collections.fill(dest, -1);                           // [-1, -1, -1, -1, -1]
boolean noCommon = Collections.disjoint(List.of(1, 2), Set.of(3, 4)); // true: không có phần tử chung
```

- `Collections.sort(list, comparator)` tương đương `list.sort(comparator)` (Java 8+ nên dùng cách sau). Bên trong là TimSort, ổn định (giữ thứ tự các phần tử bằng nhau), xem [phần merge sort, quick sort](/posts/thuat-toan-co-ban-phan-2).
- `Collections.reverseOrder()` trả về một **Comparator** đảo thứ tự tự nhiên; `reverseOrder(cmp)` đảo một comparator có sẵn. Khác `Collections.reverse(list)` là đảo vị trí phần tử.
- `Collections.binarySearch` chỉ đúng khi list đã sắp xếp theo cùng thứ tự; thuật toán ở [tìm kiếm nhị phân](/posts/de-quy-va-tim-kiem-nhi-phan).

:::pitfall[`Collections.copy` cần dest có **size** đủ lớn, capacity không tính]{level=junior}
`Collections.copy(dest, src)` ghi đè từng vị trí bằng `dest.set(i, ...)`, nên cần `dest.size()` ≥ `src.size()`. `new ArrayList<>(10)` có **capacity** 10 nhưng size bằng 0, nên `Collections.copy(new ArrayList<>(10), src)` ném `IndexOutOfBoundsException: Source does not fit in dest`. Muốn bản sao mới thì viết `new ArrayList<>(src)` hoặc `List.copyOf(src)` (bất biến); chỉ dùng `copy` khi thật sự muốn ghi đè lên list đã có phần tử.
:::
::::

::::deep[Stack class và Queue]
`java.util.Stack` (`push`, `pop`, `peek`, `empty`, `search`) là class cũ từ Java 1.0, kế thừa `Vector`; `Queue` là interface, hay dùng `ArrayDeque`, `LinkedList`, `PriorityQueue`.

```java
Stack<Integer> st = new Stack<>();
st.push(1); st.push(2); st.push(3);   // đỉnh là 3
st.search(3);   // 1  (đỉnh cách đỉnh 1 bước, đếm từ 1)
st.search(1);   // 3  (đáy)
st.search(9);   // -1 (không có)
st.empty();     // false, tên cũ có từ Java 1.0
st.isEmpty();   // false, thừa hưởng từ Vector, cùng nghĩa
```

:::til[`Stack.search` trả khoảng cách từ đỉnh, đếm từ 1, không phải index]{level=junior}
`search(o)` trả vị trí của `o` đếm từ **đỉnh**, bắt đầu bằng **1** (không có: `-1`). Sau `push(1)`, `push(2)`, `push(3)`: `search(3) == 1`, `search(1) == 3`, nhưng `indexOf(3) == 2` (từ `Vector`, đếm từ đáy, từ 0).
:::

- `PriorityQueue` lấy ra theo độ ưu tiên, không theo FIFO; đa luồng có các `BlockingQueue`.

**Thêm về Stack: empty, isEmpty, search**

- `empty()` là tên cũ, `isEmpty()` đến từ `Vector`/`Collection`, cùng kết quả.
- `search` so bằng `equals`. `ArrayDeque` không có `search`; cần thì dùng `contains` hoặc tự duyệt.
::::

::::deep[Set và HashSet]
`Set` không chứa hai phần tử `e1.equals(e2)`; `HashSet` cần override **cả** `hashCode` (chọn bucket) lẫn `equals` (quyết định trùng).

:::pitfall[Override `equals` mà không override `hashCode` làm HashSet chứa trùng]{level=junior}
Hai object bằng nhau theo `equals()` nhưng khác `hashCode()` rơi vào hai bucket, và set giữ cả hai.
:::

```java
// record tự sinh equals/hashCode theo tất cả field
record Email(String value) {}

Set<Email> emails = new HashSet<>();
emails.add(new Email("a@x.com"));
emails.add(new Email("a@x.com"));
System.out.println(emails.size()); // 1
```

`HashSet` thực chất là `HashMap` chỉ dùng key, nên `set.add(x)` đi qua bốn bước của `HashMap.put`:

| Bước | Việc |
| --- | --- |
| 1 | `x.hashCode()` ra một số nguyên |
| 2 | Tính **bucket**; trống thì đặt `x` vào, xong |
| 3 | Đã có phần tử (collision): duyệt chúng |
| 4 | `equals` bằng `x` thì **không thêm** (`add` trả `false`), không thì thêm |

| | `HashSet` | `LinkedHashSet` | `TreeSet` |
| --- | --- | --- | --- |
| Bên trong | Bảng băm | Bảng băm + danh sách liên kết đôi | Cây đỏ-đen |
| Thứ tự duyệt | Không đảm bảo | Thứ tự thêm vào | Tăng dần theo `compareTo`/Comparator |
| Xác định trùng bằng | `hashCode` + `equals` | `hashCode` + `equals` | `compareTo`/`compare` |
| Phần tử `null` | Một | Một | Không (natural ordering ném `NullPointerException`) |
| `add`/`contains`/`remove` | O(1) trung bình | O(1) trung bình | O(log n) |

Mặc định `HashSet`; cần thứ tự thêm thì `LinkedHashSet`; cần sắp xếp hoặc "phần tử nhỏ nhất lớn hơn x" thì `TreeSet` ([phần 3](/posts/treemap-comparator-va-iterator)).

**Hiểu lầm "thiếu hashCode thì mọi phần tử dồn một bucket"**

Không đúng: `hashCode` mặc định của `Object` dựa trên danh tính object nên phân tán rất đều. Lỗi thật là hai object **bằng nhau** theo `equals` nhận hai hash khác nhau, rơi vào hai bucket, và set giữ **cả hai**. Chi tiết bảng băm (trộn bit, treeify, resize) ở [phần 4](/posts/java-collections-ben-trong-jdk).
::::

::::deep[Map và HashMap]
`Map` tra value theo key duy nhất, `HashMap` dùng nhiều nhất; từ Java 8, `getOrDefault`, `putIfAbsent`, `merge`, `compute`, `computeIfAbsent` thay kiểu "`get`, kiểm tra `null`, rồi `put`".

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

| Chi tiết ít người để ý | Hệ quả |
| --- | --- |
| Hàm trong `merge`/`compute`/`computeIfPresent` trả `null` | **Xoá** entry: `merge("pear", -3, (a, b) -> a + b == 0 ? null : a + b)` xoá `pear` khi về 0 |
| Duyệt `keySet()` rồi gọi `get(key)` | Tra hash hai lần mỗi phần tử (`TreeMap`: thêm một lần O(log n)); dùng `entrySet()` hoặc `forEach((k, v) -> ...)` |
| Hàm của `computeIfAbsent` sửa chính map đó | `HashMap` ném `ConcurrentModificationException` từ Java 9; tính giá trị trước rồi mới `put` |

**Method của Map và computeIfAbsent đệ quy**

- Method chính: `put`, `get`, `getOrDefault`, `containsKey`, `remove`, `keySet`, `values`, `entrySet`, `putIfAbsent`, `merge`, `computeIfAbsent`. Bên trong `HashMap` (bucket, hash, treeify, resize) ở [phần 4](/posts/java-collections-ben-trong-jdk).
- Hai list 100.000 phần tử qua `removeAll` treo request vài chục giây; `new HashSet<>(b)` tạo mất O(m), mỗi `contains` O(1).
- Ví dụ hay gặp: memo hoá Fibonacci đệ quy bằng `memo.computeIfAbsent(n, k -> fib(k - 1) + fib(k - 2))` ném `ConcurrentModificationException` trên `HashMap` từ Java 9; với `ConcurrentHashMap` có thể treo hoặc ném `IllegalStateException`.
::::

## 5. Làm việc với AI

**Ý chính:** AI chọn collection theo thói quen (`List` cho mọi thứ) và sinh `equals`/`hashCode` nhanh; phần bạn tự kiểm là thao tác gọi nhiều nhất và hợp đồng `equals`/`hashCode`.

**Giao cho AI:** đổi vòng "`get`, kiểm `null`, `put`" sang `merge`/`computeIfAbsent`, sinh `equals`/`hashCode` theo field bạn chỉ định, viết test có phần tử trùng, `null`, list rỗng.

**Tự kiểm trong code AI viết:**

- [ ] Không có `List.contains`, `indexOf`, `removeAll(List)` trong vòng lặp trên dữ liệu lớn; tham số `removeAll`/`retainAll` lớn được bọc `HashSet`.
- [ ] `equals` và `hashCode` dùng đúng cùng một tập field; field đó không có setter.
- [ ] Không có `list.remove(...)` trong for-each; xoá bằng `removeIf` hoặc `iterator.remove()`.
- [ ] `remove(1)` trên `List<Integer>` là cố ý xoá index, không phải giá trị.
- [ ] Collection từ `List.of`, `Map.of`, `toList()` không bị caller gọi `add`, `put`, `sort`.
- [ ] Collection dùng chung giữa các request (bean singleton) là bản đồng thời, không phải `HashMap`/`ArrayList`.

**Prompt mẫu:**

```text
Đây là service xử lý đơn hàng (code bên dưới). Dữ liệu thật: 2 triệu khách, 100.000 đơn mỗi lần chạy.
1. Liệt kê mọi collection, thao tác gọi nhiều nhất trên mỗi cái và Big-O của thao tác đó.
2. Chỉ ra class nào dùng làm key hoặc phần tử Set mà equals/hashCode không khớp nhau.
3. Chỉ ra chỗ nào sửa một collection không sửa được (List.of, Map.of, toList()).
4. Đề xuất collection thay thế, kèm test chứng minh kết quả không đổi.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện ba việc: bắt hợp đồng `equals`/`hashCode` lệch nhau, chọn collection trong đề xuất của AI, đọc một `UnsupportedOperationException` sau refactor.

### Bài 1: Duyệt class `Product` AI viết

AI sinh class dưới, mô tả "hai sản phẩm cùng id là một, dùng được trong `HashSet`". Test của nó thêm hai lần `new Product(1, "Laptop", 1500)`, `size()` ra 1. Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
final class Product {
    private final int id;
    private String name;
    private double price;
    // constructor, getter, setter ...
    @Override public boolean equals(Object o) {
        return o instanceof Product p && p.id == id;
    }
    @Override public int hashCode() { return Objects.hash(id, name, price); }
}
```

::::deep[Lời giải Bài 1]
- Lỗi: `equals` theo `id`, nhưng `hashCode` theo cả ba field. Hai sản phẩm cùng id, khác tên có `equals` là `true` nhưng hash khác, rơi vào hai bucket: set giữ cả hai. Vi phạm hợp đồng "bằng nhau thì cùng hash".
- Test chứng minh: thêm `new Product(1, "Laptop", 1500)` rồi `new Product(1, "Laptop Pro", 2000)`, assert `size() == 1`; test đỏ (trừ khi hai hash tình cờ trùng).
- Lỗi thứ hai: `name`, `price` có setter và nằm trong `hashCode`; sửa giá sau khi đã bỏ vào set làm phần tử nằm sai bucket, `contains` trả `false`.
- Sửa: `hashCode()` trả `Integer.hashCode(id)`, giống lời giải bài luyện 4 bên dưới. Không dùng record cho trường hợp này: record so mọi field.
::::

### Bài 2: Chọn trong ba đề xuất collection của AI

Ba nhu cầu, AI đề xuất một collection cho mỗi cái. Nhận hoặc loại từng đề xuất, nêu lý do.

1. Blocklist 2 triệu email, kiểm ở mỗi request đăng ký (300 request/giây). AI: `List<String>` nạp từ database lúc khởi động.
2. "Sản phẩm xem gần đây": tối đa 20, không trùng, mới xem nhất đứng đầu. AI: `TreeSet<Product>` sắp theo thời gian xem.
3. Gom 100.000 đơn theo khách để gửi email tổng hợp. AI: `HashMap<Long, List<Order>>` với `computeIfAbsent`.

::::deep[Lời giải Bài 2]
1. **Loại.** `contains` trên `List` 2 triệu phần tử là O(n): 300 × 2·10⁶ = 6·10⁸ phép mỗi giây, một mình nó chiếm vài core. Dùng `HashSet<String>` (chuẩn hoá chữ thường trước khi thêm và khi tra). Nếu nhiều instance cùng cập nhật blocklist lúc chạy: Redis set hoặc bảng có index.
2. **Loại.** `TreeSet` xác định trùng bằng `compare`: cùng sản phẩm với thời gian xem khác là hai phần tử, nên vẫn trùng; sửa thời gian của phần tử đang nằm trong cây còn làm cây sai. Dùng `LinkedHashSet<Product>` (equals theo id): `recent.addFirst(p)` (Java 21, dời lên đầu nếu đã có), rồi `if (recent.size() > 20) recent.removeLast()`.
3. **Nhận.** `byCustomer.computeIfAbsent(order.customerId(), k -> new ArrayList<>()).add(order)` là O(n). Hoặc `Collectors.groupingBy(Order::customerId)`. Điều kiện đổi: dữ liệu đã ở database thì `GROUP BY` hoặc sắp theo khách rồi xử lý từng nhóm để không giữ 100.000 đơn trong bộ nhớ.
::::

### Bài 3: Đọc một sự cố

AI refactor `PriceService` với mô tả "chỉ đổi sang cú pháp hiện đại, không đổi hành vi": `collect(Collectors.toList())` thành `.toList()`. CI xanh. Hai ngày sau, đúng các đơn có mã khuyến mãi trả 500; log: `java.lang.UnsupportedOperationException at java.util.ImmutableCollections.uoe`, gọi từ `PromoApplier.addGift`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: `.toList()` (Java 16+) trả list không sửa được; `Collectors.toList()` trên thực tế trả `ArrayList`. `PromoApplier.addGift` gọi `items.add(gift)` trên list đó. Không test nào đi qua nhánh có khuyến mãi, nên CI xanh.
- 15 phút: revert commit refactor hoặc đổi riêng chỗ đó về `collect(Collectors.toCollection(ArrayList::new))`.
- Sửa gốc: quyết định ai sở hữu list. Service trả list không sửa được (an toàn hơn), còn `PromoApplier` tự tạo bản sao `new ArrayList<>(items)` trước khi thêm. Thêm test cho nhánh khuyến mãi, và dặn AI rằng đổi `Collectors.toList()` sang `toList()` là **đổi hành vi**.
::::

::::deep[Bài luyện 1: Dùng ArrayList để quản lý một dãy số, lời giải]
Đề: chương trình cho phép thêm, sửa, xoá và xem một tập các số.

**Lời giải bài 1**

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
::::

::::deep[Bài luyện 2: Dùng HashMap đếm số lần xuất hiện của từ, lời giải]
Đề: nhập một đoạn văn, đếm mỗi từ xuất hiện bao nhiêu lần và in kết quả.

**Lời giải bài 2**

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

- Chuẩn hoá chữ hoa/thường; tách theo ký tự **không phải chữ/số** (`\p{L}` khớp cả chữ tiếng Việt có dấu).
- Dùng `merge` thay cặp `containsKey` + `put`.
- Chỉ cần đếm, không cần thứ tự thì `HashMap` nhanh hơn. Stream API cũng làm được: `Collectors.groupingBy(w -> w, Collectors.counting())`. Collectors, `toMap` gặp key trùng và các bẫy khác của stream có ở [bài Lambda và Stream API](/posts/lambda-va-stream-api).
::::

::::deep[Bài luyện 3: Dùng HashSet đếm số phân biệt, lời giải]
Đề: đếm có bao nhiêu giá trị khác nhau trong một dãy số, ví dụ `1, 2, 2, 3, 4, 5, 4` có 5 số khác nhau.

**Lời giải bài 3**

```java
static int countDistinct(int[] nums) {
    Set<Integer> seen = new HashSet<>();
    for (int n : nums) seen.add(n);   // add trùng sẽ bị bỏ qua
    return seen.size();
}
// hoặc: Arrays.stream(nums).distinct().count()
```

O(n) thời gian, O(n) bộ nhớ. Không được dùng thêm bộ nhớ thì sort rồi đếm số lần giá trị thay đổi: O(n log n).
::::

::::deep[Bài luyện 4: `ArrayList<Student>` theo index và `HashSet<Product>` theo id, lời giải]
Đề, hai bài nhỏ:

- (a) Record `Student(name, age)` in ra dạng `Name: <name>, Age: <age>`. Thêm ba sinh viên vào `ArrayList`, in; chèn một sinh viên vào **index 1**, in; xoá sinh viên ở **index 0**, in.
- (b) Class `Product(id, name, price)` có getter/setter, override `toString`, `equals`, `hashCode`. Thêm vào `HashSet` năm sản phẩm, trong đó một sản phẩm **trùng id** nhưng khác tên/giá và một sản phẩm trùng hoàn toàn; in set; rồi xoá sản phẩm có id 3.

**Lời giải bài 4**

```java
import java.util.*;

public class StudentProduct {

    record Student(String name, int age) {
        @Override
        public String toString() { return "Name: " + name + ", Age: " + age; }
    }

    // Định danh nghiệp vụ là id: hai Product cùng id là "cùng một sản phẩm"
    static final class Product {
        private final int id;
        private String name;
        private double price;

        Product(int id, String name, double price) {
            this.id = id;
            this.name = name;
            this.price = price;
        }

        int getId() { return id; }
        String getName() { return name; }
        double getPrice() { return price; }
        void setName(String name) { this.name = name; }       // không tham gia equals/hashCode
        void setPrice(double price) { this.price = price; }   // nên sửa được mà không phá HashSet

        @Override
        public boolean equals(Object o) {
            return this == o || (o instanceof Product p && p.id == id);
        }

        @Override
        public int hashCode() { return Integer.hashCode(id); }

        @Override
        public String toString() { return "Product{id=" + id + ", name=" + name + ", price=" + price + "}"; }
    }

    static void print(String title, List<Student> students) {
        System.out.println(title);
        students.forEach(s -> System.out.println("  " + s));
    }

    public static void main(String[] args) {
        List<Student> students = new ArrayList<>();
        students.add(new Student("Alice", 20));
        students.add(new Student("Bob", 22));
        students.add(new Student("Charlie", 21));
        print("Initial:", students);

        students.add(1, new Student("David", 23));   // chèn: dịch Bob, Charlie sang phải
        print("After add at index 1:", students);    // Alice, David, Bob, Charlie

        students.remove(0);                          // remove(int): theo vị trí
        print("After remove index 0:", students);    // David, Bob, Charlie

        Set<Product> products = new HashSet<>();
        products.add(new Product(1, "Laptop", 1500.0));       // true
        products.add(new Product(2, "Mouse", 20.0));          // true
        products.add(new Product(3, "Keyboard", 45.0));       // true
        products.add(new Product(1, "Laptop Pro", 2000.0));   // false: trùng id
        products.add(new Product(1, "Laptop", 1500.0));       // false: trùng hoàn toàn
        products.forEach(System.out::println);                // 3 sản phẩm, "Laptop" bản đầu được giữ

        products.removeIf(p -> p.getId() == 3);      // hoặc products.remove(new Product(3, "", 0))
        System.out.println("After removing id 3: " + products.size() + " products");   // 2
    }
}
```

Giải thích:

- `add(1, x)` và `remove(0)` trên `ArrayList` đều dịch các phần tử phía sau, O(n). Ba phần tử thì không thấy, nhưng xoá đầu list lớn trong vòng lặp là O(n²); khi đó dùng `ArrayDeque` hoặc duyệt ngược.
- "Trùng" là quyết định **nghiệp vụ**: ở đây hai sản phẩm cùng id là một, nên `equals`/`hashCode` chỉ dùng `id`. Nếu dùng record `Product(id, name, price)` thì record so **mọi field**, và `"Laptop Pro"` cùng id 1 được thêm như một sản phẩm khác. Không có đáp án đúng chung; phải chọn có chủ đích.
- `add` trùng **không ghi đè**: set giữ object cũ (`"Laptop"`, 1500.0). Muốn "cập nhật nếu đã có" thì dùng `Map<Integer, Product>` với `put`.
- Field tham gia `hashCode` (`id`) là `final`; `name`, `price` sửa được vì không ảnh hưởng bucket. Cho sửa `id` sau khi đã bỏ vào set là cách chắc chắn làm "mất" phần tử.

Mình đã chạy chương trình với JDK 21, output khớp các comment ở trên.
::::

## Ghi nhớ

- [ ] Chọn `List`, `Set`, `Map`, `Queue` theo thao tác gọi nhiều nhất bằng bảng ở mục 3; khai báo biến bằng interface.
- [ ] Bốn bước của `HashSet.add`: `hashCode` chọn bucket, `equals` quyết định trùng; hai method dùng cùng tập field.
- [ ] Xoá khi đang duyệt: `removeIf` hoặc `iterator.remove()`; `remove(1)` trên `List<Integer>` xoá theo index.
- [ ] `removeAll(ArrayList lớn)` (cả `retainAll`) là O(n·m): bọc tham số bằng `HashSet`.
- [ ] `List.of`, `Map.of`, `toList()` không sửa được và không nhận `null`; cần sửa thì `new ArrayList<>(...)`.
- [ ] Dùng `getOrDefault`, `putIfAbsent`, `computeIfAbsent`, `merge`; hàm trả `null` là xoá entry.
- [ ] Hỏi AI thao tác gọi nhiều nhất và `n` thật trước khi nhận collection nó chọn.

Tham khảo (kiểm tháng 11/2026): [JEP 431: Sequenced Collections](https://openjdk.org/jeps/431), [`List` (Java SE 25): Unmodifiable Lists](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html), [`Map` (Java SE 25): Unmodifiable Maps](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html), [`Stream.toList()` (Java SE 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Stream.html).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| fail-fast | /feɪl fæst/ | phát hiện lỗi sớm | "ArrayList iterators are fail-fast, not thread-safe." |
| immutable | /ɪˈmjuːtəbəl/ | bất biến | "Map keys should be immutable." |
| key-value pair | /kiː ˈvæljuː pɛər/ | cặp khoá/giá trị | "A map stores key-value pairs, and keys are unique." |
| duplicate | /ˈduːplɪkət/ | phần tử trùng | "The set rejects duplicates, so `add` returns false." |
| hash code | /hæʃ koʊd/ | mã băm | "The hash code picks the bucket; equals settles the tie." |
| bucket | /ˈbʌkɪt/ | ô chứa trong bảng băm | "Two equal objects must land in the same bucket." |
| program to an interface | /ˈproʊɡræm/ | khai báo theo interface | "I program to the List interface so the implementation can change." |
| intersection / difference | /ˌɪntərˈsɛkʃən/ /ˈdɪfrəns/ | phần giao / phần hiệu | "retainAll gives me the intersection, removeAll gives me the difference." |
| business identity | /ˈbɪznəs aɪˈdɛntəti/ | định danh nghiệp vụ | "Equals should be based on the business identity, usually the id." |

