---
title: "Java Collections: TreeSet, TreeMap, Comparator và Iterator"
description: "Vì sao bảng xếp hạng dùng TreeSet mất người chơi và vòng lặp xoá phần tử ném ConcurrentModificationException; cách nghĩ về dữ liệu có thứ tự, Comparator nhất quán với equals, NavigableMap cho truy vấn gần nhất, theo khoảng; cách duyệt code collection do AI viết."
date: 2026-11-17
area: dsa
level: mid
kind: concept
series: backend-fundamentals
tags: [treemap, navigablemap, comparator, comparable, fail-fast-iterator, listiterator]
---

> Cụm bài **Cấu trúc dữ liệu**: [1. Array, Linked List, Stack, Queue](/posts/cau-truc-du-lieu) · [2. List, Set, Map](/posts/java-collections-list-set-map) · **3. TreeMap, Comparator, Iterator** · [4. Bên trong ArrayList, HashMap](/posts/java-collections-ben-trong-jdk)

:::summary
```mermaid
flowchart LR
  C["compare(a, b) == 0"] --> D["cây coi là một phần tử"]
  D --> L["mất dữ liệu, không báo lỗi"]
  T["thêm khoá phân biệt: id"] --> OK["đủ phần tử"]
```

- Cấu trúc có thứ tự (`TreeSet`, `TreeMap`) coi hai phần tử là trùng khi `compare` trả 0, không hỏi `equals`.
- Comparator thiếu khoá phân biệt cuối (id) là mất phần tử âm thầm: 1.000 người chơi, bảng chỉ còn 880.
- Chọn `TreeMap` khi cần hỏi "gần nhất" hoặc "theo khoảng" (`floorEntry`, `subMap`); còn lại dùng `HashMap`.
- Sửa collection khi đang duyệt thì sửa qua iterator hoặc `removeIf`; đường khác thì fail-fast ném CME, nhưng chỉ best effort.
- Nhiều thread cùng duyệt và ghi: chọn weakly consistent (`ConcurrentHashMap`) hoặc snapshot (`CopyOnWriteArrayList`) theo tỉ lệ đọc/ghi.

**Đọc tiếp nếu:** code của bạn có `TreeSet`, `TreeMap`, `Comparator` hay vòng lặp vừa duyệt vừa xoá, hoặc bạn sắp duyệt code collection do AI viết.
:::

::::sheet
### TreeMap là cây đỏ-đen
`TreeMap` giữ key luôn sắp xếp nhờ **cây đỏ-đen** (cây tìm kiếm tự cân bằng): mọi thao tác O(log n). `TreeSet` là `TreeMap` chỉ dùng key.

```java
var slots = new TreeMap<Integer, String>();
slots.put(9, "A"); slots.put(14, "B");
slots.floorEntry(12);   // 9=A, gần nhất <= 12
slots.ceilingKey(12);   // 14
slots.subMap(8, 15);    // {9=A, 14=B}
```

### Chọn HashMap, LinkedHashMap hay TreeMap
Mặc định là `HashMap`. Chọn `TreeMap` khi cần thứ tự theo key hoặc truy vấn **gần nhất, theo khoảng**.

| Loại | Thứ tự duyệt | `get`/`put` |
| --- | --- | --- |
| `HashMap` | Không đảm bảo | O(1) trung bình |
| `LinkedHashMap` | Thứ tự chèn | O(1) trung bình |
| `TreeMap` | Key tăng dần | O(log n) |

### Trùng theo compareTo
`TreeSet`/`TreeMap` không bao giờ gọi `equals`. Hai phần tử có **`compare == 0`** bị coi là một: `add` trả `false`, không báo gì.

```java
// compareTo theo tuổi, rồi tên; quên id
ranking.add(new Member(1, "An", 20));
ranking.add(new Member(2, "An", 20));
ranking.size();   // 1: mất một thành viên
```

### Comparable hay Comparator
**`Comparable`** là thứ tự tự nhiên trong class, mỗi class một cái. **`Comparator`** là thứ tự bên ngoài, bao nhiêu cũng được.

- Số, ngày, phiên bản: `Comparable`
- Giá, tên, điểm theo màn hình: `Comparator`
- Thêm khoá phân biệt cuối: `.thenComparingInt(Member::id)`
- Null: `Comparator.nullsLast(...)`

### Sửa trong lúc duyệt
Iterator **fail-fast** so `modCount` mỗi lần `next()`, lệch thì ném `ConcurrentModificationException`. Muốn sửa thì sửa qua iterator hoặc `removeIf`.

```mermaid
flowchart TD
  A{"Sửa khi đang duyệt"} -->|"Một luồng"| B["iterator.remove, removeIf"]
  A -->|"Nhiều luồng"| C["ConcurrentHashMap: weakly consistent"]
  A -->|"Đọc nhiều, ghi hiếm"| D["CopyOnWriteArrayList: snapshot"]
  A -->|"Đường khác"| E["CME, best effort"]
```

### Ghi nhớ
- `TreeMap` để hỏi "gần nhất" và "theo khoảng".
- Thứ tự tự nhiên nên nhất quán với `equals`.
- `ListIterator` duyệt hai chiều, `add`/`set` tại chỗ.
- "Fail-safe" không có trong Javadoc.
### Điểm phỏng vấn
- `TreeSet` thêm hai object mà `size()` là 1? → `compareTo` trả 0, coi là trùng.
- Fail-fast khác fail-safe? → Ném CME so với weakly consistent hoặc snapshot.
- Sửa field phần tử đang trong `TreeSet`? → Cây sai vị trí, tìm không thấy.
### Lỗi thường gặp
- Comparator thiếu khoá phân biệt, mất phần tử âm thầm.
- Tin CME luôn ném: xoá phần tử áp chót trong for-each thì không.
- Dùng `CopyOnWriteArrayList` khi ghi thường xuyên: mỗi lần ghi copy O(n).
::::


## 1. Vấn đề thật

Bảng xếp hạng 1.000 người chơi lưu trong `TreeSet` sắp theo điểm giảm dần. Trang top chỉ hiện **880 người**: 120 người trùng điểm đã biến mất. Không exception, test 5 người khác điểm vẫn xanh.

## 2. Vì sao cấu trúc có thứ tự nuốt dữ liệu

**Ý chính:** cấu trúc có thứ tự lấy phép so sánh làm định nghĩa "trùng"; so sánh không phân biệt được hai phần tử thì cấu trúc chỉ giữ một.

Cây tìm kiếm chỉ biết đi trái, đi phải hoặc dừng. `compare` trả 0 nghĩa là "đã có rồi": `add` trả `false`, `put` ghi đè value.

```mermaid
flowchart TD
  N["Thêm Bình, 4.200 điểm"] --> Q{"So với An, 4.200 điểm"}
  Q -->|"< 0"| L["đi trái"]
  Q -->|"> 0"| R["đi phải"]
  Q -->|"= 0"| X["coi là đã có, bỏ Bình"]
```

Lỗi này không riêng Java: C# `SortedSet<T>` định nghĩa trùng bằng comparer; SQL `ORDER BY score LIMIT 10` thiếu cột duy nhất thì mỗi lần có thể trả tập khác. Redis sorted set thì giữ member duy nhất, cùng điểm xếp theo chuỗi member. Ba dạng lỗi hay gặp:

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Comparator thiếu khoá phân biệt | thiếu phần tử, `size()` nhỏ hơn số đã thêm | `compare == 0` cho hai phần tử khác nhau |
| Sửa field đang làm key | `contains` trả `false` với phần tử vừa thêm | phần tử nằm sai vị trí trong cây |
| Sửa collection khi đang duyệt | `ConcurrentModificationException`, có lúc không ném mà bỏ sót phần tử | đổi cấu trúc ngoài iterator |

## 3. Mô hình tư duy

**Ý chính:** trước khi chọn cấu trúc, hỏi "có cần thứ tự hay truy vấn gần nhất không"; nếu có, comparator phải phân biệt được mọi phần tử khác nhau.

Hình dung: `HashMap` là tủ đồ đánh số, mở đúng ô rất nhanh. `TreeMap` là kệ sách xếp theo vần: tìm chậm hơn một chút, nhưng hỏi được "cuốn gần nhất trước chữ M".

| Cấu trúc | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `HashMap`, `HashSet` | tra theo key, không cần thứ tự (mặc định) | cần duyệt theo thứ tự hoặc hỏi khoảng |
| `LinkedHashMap` | giữ thứ tự chèn (JSON, báo cáo), LRU cache | cần sắp theo giá trị key |
| `TreeMap`, `TreeSet` | gần nhất, theo khoảng, luôn duyệt tăng dần | chỉ sắp một lần lúc in: `HashMap` rồi sort rẻ hơn |
| `ConcurrentSkipListMap` | nhiều thread và cần thứ tự | một thread |
| `CopyOnWriteArrayList` | đọc rất nhiều, ghi rất hiếm (listener) | ghi thường xuyên: mỗi lần ghi copy O(n) |

Ba quy tắc giữ an toàn:

- Comparator luôn kết thúc bằng một khoá duy nhất (id), để `compare == 0` chỉ khi `equals`.
- Phần tử đã nằm trong cây hay làm key thì không sửa field tham gia so sánh; dùng record bất biến.
- Muốn xoá khi duyệt: `removeIf` hoặc `iterator.remove()`, không gọi `list.remove` trong for-each.

## 4. Trong Java

**Ý chính:** ba thói quen sửa được cả ba lỗi; phần lớn chỉ là một dòng.

```java
// Khoá phân biệt cuối: không ai cùng điểm bị nuốt
Comparator<Player> ranking = Comparator.comparingInt(Player::score).reversed()
        .thenComparingLong(Player::id);
NavigableSet<Player> board = new TreeSet<>(ranking);   // 1.000 vào, 1.000 ra

// Truy vấn gần nhất: hạng theo tổng chi tiêu
NavigableMap<Integer, String> tiers = new TreeMap<>(
        Map.of(0, "STANDARD", 5_000_000, "SILVER", 20_000_000, "GOLD"));
tiers.floorEntry(7_500_000).getValue();                // "SILVER"

// Xoá khi duyệt: không dùng list.remove trong for-each
emails.removeIf(e -> e.endsWith("@test.local"));
```

Ngôn ngữ khác: C# có `SortedSet<T>`, `SortedDictionary` với `IComparer`; Go và Node.js không có cây sắp xếp trong thư viện chuẩn (Go hay dùng `slices.SortFunc` hoặc thư viện B-tree). Nên đọc [phần 2](/posts/java-collections-list-set-map) trước (`equals`/`hashCode`). Demo đã chạy trên JDK 21.

::::deep[Sơ đồ chọn cấu trúc và thao tác]
```mermaid
flowchart TD
  A{"Cần gì?"} -->|"Tra key nhanh"| B["HashMap O(1)"]
  A -->|"Thứ tự, gần nhất, khoảng"| C["TreeMap O(log n)"]
  C --> D["floorEntry, ceilingKey, subMap"]
  C --> E["Trùng theo compareTo"]
  E --> F{"Thứ tự nào?"}
  F -->|"Tự nhiên"| G["Comparable"]
  F -->|"Nghiệp vụ"| H["Comparator"]
  I["Sửa khi đang duyệt"] -->|"Qua iterator"| J["iterator.remove, removeIf"]
  I -->|"Đường khác"| K["ConcurrentModificationException"]
```
::::

::::deep[TreeSet, TreeMap và NavigableMap]
Key luôn được sắp xếp, đổi lại mỗi thao tác O(log n) thay vì O(1).

`TreeMap` là **cây đỏ-đen** (red-black tree, BST tự cân bằng, không bao giờ lệch thành một đường thẳng); Javadoc bảo đảm `containsKey`, `get`, `put`, `remove` tốn log(n). `TreeSet` là `TreeMap` chỉ dùng key. Thứ tự lấy từ `compareTo` của phần tử (*natural ordering*, implement `Comparable`) hoặc một `Comparator` truyền vào constructor.

BST bên dưới (inorder ra dãy tăng, kiểm tra BST bằng khoảng min–max) và bài lịch đặt phòng dùng `floorEntry`/`ceilingKey`: xem [bài cây và heap cho phỏng vấn](/posts/cay-va-heap-cho-phong-van).

:::pitfall[TreeSet/TreeMap xác định trùng bằng `compareTo`, không bằng `equals`]{level=mid}
Không bao giờ gọi `equals`/`hashCode`: `compare(a, b) == 0` là **một** phần tử; `add` trả `false`, `put` ghi đè value, không báo gì.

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

`HashSet` giữ cả hai (record so `equals` theo mọi field). Sửa: thêm khoá phân biệt cuối, ví dụ `.thenComparingInt(Member::id)`. Tương tự: `String.CASE_INSENSITIVE_ORDER` gộp `"Java"` và `"JAVA"`, `BigDecimal` coi `1.0` và `1.00` là một.
:::

Lý do chính để chọn `TreeMap` là `NavigableMap`: truy vấn mà `HashMap` không làm được.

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
::::

::::deep[Java 21: SequencedMap và SequencedCollection]
Từ Java 21 (JEP 431), `NavigableMap`, `SortedMap` là interface con của `SequencedMap`; `TreeMap`, `LinkedHashMap`, `ConcurrentSkipListMap` đều implement nó. Nhờ vậy `firstEntry()`, `lastEntry()`, `pollFirstEntry()` và `reversed()` có chung một tên cho cả map giữ thứ tự chèn lẫn map sắp xếp.

```java
tiers.reversed().firstEntry();   // 20000000=GOLD: view ngược, không copy
```

`TreeMap.putFirst`/`putLast` luôn ném `UnsupportedOperationException`: thứ tự do comparator quyết định, không đặt vị trí bằng tay được. `LinkedHashMap.putFirst` thì chạy được.
::::

::::deep[Key `null` trong HashMap, TreeMap và ConcurrentHashMap]
- `HashMap` cho một key `null`, `HashSet` cho một phần tử `null`.
- `TreeMap`/`TreeSet` với natural ordering ném `NullPointerException` khi gặp key `null`, vì phải gọi `compareTo`. Chúng chỉ chấp nhận `null` nếu Comparator tự xử lý, ví dụ `Comparator.nullsFirst(...)`.
- `ConcurrentHashMap` cấm `null` cả ở key lẫn value.
::::

::::deep[So sánh HashMap, LinkedHashMap và TreeMap]
:::tradeoff[HashMap, LinkedHashMap hay TreeMap]{level=mid}
| | `HashMap` | `LinkedHashMap` | `TreeMap` |
| --- | --- | --- | --- |
| Thứ tự duyệt | Không đảm bảo | Thứ tự chèn (hoặc thứ tự truy cập) | Tăng dần theo key |
| `get`/`put` | O(1) trung bình | O(1) trung bình | O(log n) |
| Key `null` | Một key | Một key | Không (natural ordering) |
| Truy vấn khoảng, gần nhất | Không | Không | Có (`floor`, `subMap`...) |
| Bộ nhớ mỗi entry | Ít nhất | Thêm 2 con trỏ | Node cây: 3 con trỏ + màu |

- Mặc định `HashMap`; thứ tự chèn (JSON, báo cáo) hoặc LRU cache: `LinkedHashMap`.
- Sắp theo key, khoảng/gần nhất: `TreeMap`. Chỉ sắp một lần lúc in thì `HashMap` rồi sort entry thường rẻ hơn.
- Đa luồng: `ConcurrentHashMap`, hoặc `ConcurrentSkipListMap` khi cần cả thứ tự.
:::
::::

::::deep[Comparable và Comparator]
`Comparable` là thứ tự tự nhiên trong class (một cái); `Comparator` là thứ tự bên ngoài, cho nghiệp vụ hoặc class không sửa được.

| | Method | Ví dụ |
| --- | --- | --- |
| **`Comparable<T>`** | `compareTo` | `String` theo chữ cái, `Integer` theo giá trị, `LocalDate` theo thời gian |
| **`Comparator<T>`** | `compare` | Bao nhiêu cái cũng được, kể cả cho class của thư viện |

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

Thứ tự "hiển nhiên" (số, ngày, phiên bản): `Comparable`. Theo nghiệp vụ hay màn hình (giá, tên, điểm): `Comparator`, đừng nhét vào `compareTo`.

Javadoc khuyến nghị thứ tự tự nhiên **nhất quán với `equals`** (`a.compareTo(b) == 0` khi và chỉ khi `a.equals(b)`); vi phạm thì `TreeSet` và `HashSet` cho kết quả khác nhau (như `Member` ở trên). Javadoc `TreeMap` nói rõ: thứ tự không nhất quán với `equals` thì map vẫn chạy xác định, chỉ là không còn tuân theo hợp đồng của `Map`. Bẫy khi viết Comparator (phép trừ tràn số, vi phạm contract, `null`): [Merge sort, quick sort và cách Java sắp xếp](/posts/thuat-toan-co-ban-phan-2).
::::

::::deep[Iterator, ListIterator và fail-fast]
Sửa trong lúc duyệt thì sửa qua iterator (`iterator.remove()`, `ListIterator.add/set`) hoặc `removeIf`; đường khác thì fail-fast ném `ConcurrentModificationException` (CME), nhưng không phải lúc nào cũng ném.

`Iterator` dùng cho mọi `Collection` (`hasNext`, `next`, `remove`). `ListIterator` chỉ có ở `List`: duyệt hai chiều, biết vị trí, thêm và sửa ngay tại chỗ.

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

**Fail-fast:** collection đếm `modCount` (số lần sửa cấu trúc); iterator nhớ giá trị lúc tạo, so lại mỗi lần `next()`, lệch thì ném CME. Đây là phát hiện lỗi **best effort**, không phải đồng bộ: như chuông cửa, kêu thì chắc có người vào, không kêu chưa chắc không ai vào. Javadoc nói thẳng: viết chương trình dựa vào exception này để đúng là sai; chỉ dùng nó để phát hiện bug.

:::tradeoff[Iterator fail-fast, weakly consistent hay snapshot]{level=mid}
| Loại | Ví dụ | Bị sửa trong lúc duyệt | Chi phí |
| --- | --- | --- | --- |
| Fail-fast | `ArrayList`, `HashMap`, `HashSet` | Ném CME (best effort) | Không tốn gì thêm |
| Weakly consistent | `ConcurrentHashMap`, `ConcurrentLinkedQueue`, `ConcurrentSkipListMap` | Không ném; có thể thấy hoặc không thấy thay đổi sau khi iterator được tạo, không bao giờ trả một phần tử hai lần | Cấu trúc đồng thời phức tạp hơn |
| Snapshot (copy-on-write) | `CopyOnWriteArrayList`, `CopyOnWriteArraySet` | Không ném; duyệt trên bản chụp lúc tạo iterator; `iterator.remove()` ném `UnsupportedOperationException` | Mỗi lần ghi copy cả mảng: O(n) |

- Một luồng, xoá khi duyệt: `iterator.remove()` hoặc `removeIf` là đủ.
- Nhiều luồng, đọc ghi đều: `ConcurrentHashMap`; duyệt không phải ảnh chụp, nên `size()` hay tổng tính lúc đang ghi chỉ là ước lượng.
- Đọc rất nhiều, ghi rất hiếm (listener, cấu hình): `CopyOnWriteArrayList`; ghi thường xuyên thì tốn CPU, sinh rác.
- "Fail-safe" là tên hay gọi cho hai loại sau; Javadoc dùng "weakly consistent" và "snapshot".
:::
::::

::::deep[Vì sao fail-fast chỉ là best effort: ca xoá phần tử áp chót]
:::til[Xoá phần tử áp chót trong for-each không ném `ConcurrentModificationException`]{level=senior}
```java
List<String> l = new ArrayList<>(List.of("a", "b", "c"));
for (String s : l) if (s.equals("b")) l.remove(s);   // không ném gì, l = [a, c]
```

for-each gọi `hasNext()` trước `next()`, và `hasNext()` của iterator `ArrayList` là `cursor != size`. Sau khi xoá `"b"`, `cursor = 2` và `size = 2`, nên vòng lặp dừng trước khi `next()` kịp kiểm tra `modCount`. Phần tử `"c"` **không bao giờ được duyệt**; xoá `"a"` thì lại ném CME. Đừng dựa vào việc không thấy exception để kết luận code đúng.
:::
::::

## 5. Làm việc với AI

**Ý chính:** AI viết comparator và vòng lặp collection rất nhanh, và hay chỉ test với dữ liệu không trùng; phần bạn tự kiểm là trường hợp hoà và trường hợp vừa duyệt vừa sửa.

**Giao cho AI:** viết chuỗi `Comparator` theo đặc tả, sinh dữ liệu test có phần tử trùng điểm, trùng tên, có `null`; đổi for-each có `remove` thành `removeIf`.

**Tự kiểm trong code AI viết:**

- [ ] Mọi comparator dùng cho `TreeSet`/`TreeMap` kết thúc bằng một khoá duy nhất (id).
- [ ] Không có comparator viết bằng phép trừ (`a.score - b.score`); dùng `Integer.compare` hoặc `Comparator.comparingInt`.
- [ ] Test có ít nhất hai phần tử hoà ở mọi khoá trừ id, và assert `size()` bằng số đã thêm.
- [ ] Không có `list.remove`/`map.remove` trong for-each; xoá bằng `removeIf` hoặc `iterator.remove()`.
- [ ] Phần tử nằm trong cây hay làm key là record bất biến, không có setter cho field so sánh.
- [ ] Collection dùng chung giữa các request (bean singleton) là cấu trúc đồng thời, không phải `ArrayList`/`TreeMap` trần.

**Prompt mẫu:**

```text
Đây là comparator và TreeSet dùng cho bảng xếp hạng (code bên dưới).
1. Liệt kê các cặp phần tử khác nhau mà comparator trả 0.
2. Viết test JUnit thêm 1.000 người chơi điểm ngẫu nhiên trong [0, 5000),
   assert size() == 1000; test phải đỏ nếu comparator thiếu khoá phân biệt.
3. Chỉ ra chỗ nào sửa collection trong lúc duyệt.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: tìm lỗi hoà trong comparator AI viết, chọn cấu trúc theo tỉ lệ đọc/ghi, đọc một CME từ log.

### Bài 1: Duyệt bảng xếp hạng AI viết

AI sinh đoạn dưới, kèm mô tả "đã test, sắp đúng theo điểm giảm dần". Test của nó có 5 người chơi điểm 100, 90, 80, 70, 60. Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
record Player(long id, String name, int score) {}

NavigableSet<Player> board =
        new TreeSet<>(Comparator.comparingInt(Player::score).reversed());

void submit(Player p) { board.add(p); }
List<Player> top(int k) { return board.stream().limit(k).toList(); }
```

::::deep[Lời giải Bài 1]
Lỗi: comparator chỉ so điểm. Hai người cùng điểm có `compare == 0`, `TreeSet` giữ người đến trước và bỏ người sau; `add` trả `false` nhưng `submit` không nhìn kết quả.

Test chứng minh: 1.000 người chơi, điểm ngẫu nhiên `new Random(42).nextInt(5000)`, assert `board.size() == 1000`. Chạy trên JDK 21:

```text
bad=880 good=1000
```

Sửa: `.thenComparingLong(Player::id)`. Thêm một lỗi nữa nằm ngoài đoạn code: người chơi đổi điểm thì phải `remove` bản cũ rồi `add` bản mới; sửa field tại chỗ làm cây sai vị trí. Ghi chú senior: nhiều instance hoặc nhiều thread thì `TreeSet` không đủ; Redis sorted set (`ZADD`, `ZREVRANGE`) giữ member duy nhất và tự xếp người cùng điểm theo chuỗi member.
::::

### Bài 2: Chọn giữa hai thiết kế tra hạng thành viên

4 hạng theo tổng chi tiêu, đọc 2.000 lần/giây, mốc đổi mỗi quý. AI đưa hai phương án: **chuỗi `if/else`** và **`TreeMap.floorEntry`** với mốc nạp từ cấu hình. Chọn một, nêu lý do và điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn `TreeMap.floorEntry`: mốc là dữ liệu chứ không phải code, đổi hạng không cần deploy; O(log n) với 4 mốc là không đáng kể. Chuỗi `if/else` chấp nhận được khi hạng gần như không bao giờ đổi và chỉ có 2–3 mốc.

Lựa chọn đổi khi: mốc được nạp lại lúc đang chạy từ nhiều thread. Lúc đó dựng một `TreeMap` mới rồi gán vào field `volatile` (hoặc `AtomicReference`), không sửa map đang được đọc; hoặc dùng `ConcurrentSkipListMap`. Mốc nằm trong database thì `SELECT ... WHERE min_spend <= ? ORDER BY min_spend DESC LIMIT 1` làm cùng việc.
::::

### Bài 3: Đọc một sự cố

Job dọn dẹp chạy 2 giờ sáng thỉnh thoảng hỏng; log có `java.util.ConcurrentModificationException at java.util.ArrayList$Itr.checkForComodification`. Chạy lại tay thì qua. Job duyệt `activeSessions`, một `ArrayList` trong bean singleton, trong khi request đăng nhập vẫn `add` vào. Đây là lỗi gì, làm gì trong 15 phút, sửa gốc thế nào?

::::deep[Lời giải Bài 3]
- Lỗi: một thread duyệt, thread khác sửa cấu trúc; fail-fast bắt được **một số** lần (best effort), nên lúc hỏng lúc không. Lần không ném còn tệ hơn: `ArrayList` không thread-safe, có thể mất phần tử hoặc bỏ sót.
- 15 phút: chạy lại job tay để dọn phiên hết hạn, thêm log số phần tử trước/sau.
- Sửa gốc: không giữ trạng thái chia sẻ trong `ArrayList`. Phiên theo id thì `ConcurrentHashMap` và `removeIf` trên `values()` (iterator weakly consistent, không ném CME); đọc rất nhiều ghi rất hiếm thì `CopyOnWriteArrayList`. Nhiều instance thì phiên phải nằm ở Redis hoặc database, kèm TTL.
::::

::::deep[Lab 09: quản lý thành viên câu lạc bộ, lời giải và nhận xét]
Đề: class `Member` gồm `id`, `name`, `age`, sắp xếp tự nhiên theo **tuổi tăng dần, cùng tuổi thì theo tên**. Sau đó:

1. `ArrayList<Member>`: thêm 5 thành viên, in ra.
2. `HashSet<Integer>`: bỏ id của các thành viên vào, thử thêm một id trùng, in tập id.
3. `TreeSet<Member>`: bỏ các thành viên vào để có bảng xếp hạng theo tuổi, in ra.
4. `HashMap<Integer, Integer>`: điểm thưởng theo id cho 3 thành viên, cộng thêm 10 điểm cho thành viên id 1 **nếu có**, in ra.
5. `TreeMap<Integer, String>`: id → tên của mọi thành viên, in ra và để ý thứ tự key.

Gợi ý: đề có một cái bẫy ở bước 3. Thử thêm hai thành viên cùng tên, cùng tuổi.

```java
import java.util.*;

public class MemberLab {

    // record: immutable, equals/hashCode/toString tự sinh theo cả ba field
    record Member(int id, String name, int age) implements Comparable<Member> {
        private static final Comparator<Member> ORDER = Comparator
                .comparingInt(Member::age)
                .thenComparing(Member::name)
                .thenComparingInt(Member::id);          // khoá phân biệt cuối cùng

        Member {
            if (id <= 0) throw new IllegalArgumentException("id must be > 0");
            Objects.requireNonNull(name, "name");
            if (age < 0) throw new IllegalArgumentException("age must be >= 0");
        }

        @Override
        public int compareTo(Member other) {
            return ORDER.compare(this, other);
        }
    }

    public static void main(String[] args) {
        // 1. Danh sách đăng ký: giữ thứ tự thêm vào, cho phép trùng
        List<Member> members = new ArrayList<>(List.of(
                new Member(3, "Chi", 22),
                new Member(1, "An", 25),
                new Member(5, "Binh", 22),
                new Member(2, "Dung", 30),
                new Member(4, "An", 25)));               // cùng tên, cùng tuổi với id 1
        System.out.println("Registered: " + members);

        // 2. Tập id duy nhất: Integer đã có sẵn equals/hashCode
        Set<Integer> memberIds = new HashSet<>();
        for (Member m : members) memberIds.add(m.id());
        boolean added = memberIds.add(1);                // id trùng
        System.out.println("Add duplicate id 1 -> " + added + ", ids = " + memberIds);

        // 3. Xếp hạng theo tuổi, rồi tên, rồi id
        NavigableSet<Member> ranked = new TreeSet<>(members);
        System.out.println("Ranked:");
        ranked.forEach(m -> System.out.println("  " + m));
        System.out.println("Ranked size = " + ranked.size() + " (list size = " + members.size() + ")");

        // 4a. Điểm thưởng: id -> điểm
        Map<Integer, Integer> pointMap = new HashMap<>();
        pointMap.put(1, 50);
        pointMap.put(3, 20);
        pointMap.put(5, 70);
        pointMap.computeIfPresent(1, (id, p) -> p + 10);   // chỉ cộng khi id 1 đã có
        pointMap.computeIfPresent(9, (id, p) -> p + 10);   // id 9 không có: không làm gì
        System.out.println("Points: " + pointMap);

        // 4b. id -> tên, luôn duyệt theo id tăng dần
        NavigableMap<Integer, String> idNameMap = new TreeMap<>();
        for (Member m : members) idNameMap.put(m.id(), m.name());
        System.out.println("Id -> name: " + idNameMap);
        System.out.println("First id >= 3: " + idNameMap.ceilingEntry(3));

        // Thử nghiệm: bỏ khoá phân biệt id thì TreeSet nuốt mất một thành viên
        Comparator<Member> byAgeThenName = Comparator.comparingInt(Member::age).thenComparing(Member::name);
        Set<Member> lossy = new TreeSet<>(byAgeThenName);
        lossy.addAll(members);
        System.out.println("Without id tie-breaker: size = " + lossy.size());
    }
}
```

Output khi chạy với JDK 21:

```text
Registered: [Member[id=3, name=Chi, age=22], Member[id=1, name=An, age=25], Member[id=5, name=Binh, age=22], Member[id=2, name=Dung, age=30], Member[id=4, name=An, age=25]]
Add duplicate id 1 -> false, ids = [1, 2, 3, 4, 5]
Ranked:
  Member[id=5, name=Binh, age=22]
  Member[id=3, name=Chi, age=22]
  Member[id=1, name=An, age=25]
  Member[id=4, name=An, age=25]
  Member[id=2, name=Dung, age=30]
Ranked size = 5 (list size = 5)
Points: {1=60, 3=20, 5=70}
Id -> name: {1=An, 2=Dung, 3=Chi, 4=An, 5=Binh}
First id >= 3: 3=Chi
Without id tie-breaker: size = 4
```

Giải thích:

- **`HashSet<Integer>` không cần viết `equals`/`hashCode`.** Đề gợi ý phải viết, nhưng `Integer` đã có sẵn cả hai. Chỉ khi bỏ chính `Member` vào `HashSet` mới phải lo, và record đã tự sinh.
- **Thứ tự "tuổi rồi tên" theo đúng đề sẽ làm mất dữ liệu.** Id 1 và id 4 cùng tên "An", cùng 25 tuổi nên `compareTo == 0`, `TreeSet` giữ một và bỏ âm thầm cái kia (dòng cuối output: size 4). Đề không nhắc tới chuyện này. Lời giải thêm `id` làm khoá phân biệt cuối, nhờ đó thứ tự nhất quán với `equals` của record.
- **"Cộng 10 điểm nếu tồn tại"** đúng là việc của `computeIfPresent`: một lần tra, không cần `containsKey` + `get` + `put`. Muốn "chưa có thì tạo với 10 điểm" thì dùng `merge(1, 10, Integer::sum)`.
- `TreeMap` luôn in theo id tăng dần dù thêm theo thứ tự 3, 1, 5, 2, 4. `HashMap` với key `Integer` nhỏ trông cũng "có thứ tự", nhưng đó là trùng hợp do hash của `Integer` là chính nó; đừng dựa vào.
- Khai báo bằng `NavigableSet`/`NavigableMap` thay vì `Set`/`Map` khi cần `ceilingEntry`, `headSet`...

Một senior sẽ cải thiện thêm:

- Giữ `Member` **immutable** (record, không setter). Đề yêu cầu setter, nhưng sửa `age` của phần tử đang nằm trong `TreeSet` làm hỏng cây (phần tử nằm sai vị trí, `contains` trả `false`), y như sửa key trong `HashMap`.
- Đừng nhét thứ tự "theo tuổi" vào `compareTo` nếu đó chỉ là thứ tự của một màn hình. Thứ tự tự nhiên hợp lý hơn là theo `id`; bảng xếp hạng dùng `Comparator` riêng.
- Nhiều luồng cùng cộng điểm thì `HashMap` không an toàn: dùng `ConcurrentHashMap.merge`, hoặc tốt hơn là để database cộng (`UPDATE ... SET points = points + 10`).
::::

## Ghi nhớ

- [ ] Giải thích được vì sao `TreeSet` "nuốt" phần tử khác `equals`, và sửa bằng khoá phân biệt.
- [ ] Biết khi nào chọn `TreeMap` thay `HashMap`.
- [ ] Viết được `floorEntry`/`subMap` cho bài toán hạng hoặc cửa sổ thời gian.
- [ ] Biết khi nào dùng `Comparable`, khi nào dùng `Comparator`.
- [ ] Giải thích được `modCount` và vì sao fail-fast chỉ là best effort.
- [ ] Phân biệt fail-fast, weakly consistent, snapshot và chọn theo tỉ lệ đọc/ghi.
- [ ] Duyệt comparator AI viết theo checklist ở mục 5 và đòi test có phần tử hoà.

Tham khảo (kiểm tháng 11/2026): [Javadoc `TreeMap` (Java 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/TreeMap.html), [Javadoc `SequencedMap`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/SequencedMap.html) và [JEP 431](https://openjdk.org/jeps/431), [Javadoc `CopyOnWriteArrayList`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/CopyOnWriteArrayList.html), [Redis sorted sets](https://redis.io/docs/latest/develop/data-types/sorted-sets/), [PostgreSQL: LIMIT và OFFSET](https://www.postgresql.org/docs/current/queries-limit.html).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| natural ordering | /ˈnætʃrəl ˈɔːrdərɪŋ/ | thứ tự tự nhiên (Comparable) | "TreeSet uses the natural ordering unless I pass a Comparator." |
| consistent with equals | | nhất quán với equals | "The comparator should be consistent with equals, or a TreeSet silently drops elements." |
| weakly consistent | /ˈwiːkli/ | nhất quán yếu (iterator) | "ConcurrentHashMap iterators are weakly consistent; they never throw CME." |
| range query | /reɪndʒ ˈkwɪri/ | truy vấn theo khoảng | "TreeMap handles range queries with subMap and floorEntry." |
| tie-breaker | /ˈtaɪ ˌbreɪkər/ | khoá phân biệt khi hoà | "I add the id as a final tie-breaker so the comparator never returns zero for different members." |
| red-black tree | /rɛd blæk triː/ | cây đỏ-đen | "TreeMap is a red-black tree, so lookups are O(log n)." |
| comparator | /kəmˈpærətər/ | bộ so sánh | "I pass a comparator when the ordering depends on the screen." |
| snapshot iterator | /ˈsnæpʃɑːt/ | iterator duyệt trên bản chụp | "CopyOnWriteArrayList gives a snapshot iterator, so it never sees later writes." |
