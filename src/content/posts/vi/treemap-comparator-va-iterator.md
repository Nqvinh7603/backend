---
title: "Java Collections: TreeSet, TreeMap, Comparator và Iterator"
description: "Dữ liệu có thứ tự trong Java: TreeSet/TreeMap và NavigableMap cho truy vấn gần nhất, theo khoảng; Comparable và Comparator; Iterator, ListIterator, fail-fast và các loại iterator đồng thời; kèm Lab 09 có lời giải."
date: 2026-11-17
area: dsa
level: mid
kind: concept
series: backend-fundamentals
tags: [treemap, navigablemap, comparator, comparable, fail-fast-iterator, listiterator]
---

> Cụm bài **Cấu trúc dữ liệu**: [1. Array, Linked List, Stack, Queue](/posts/cau-truc-du-lieu) · [2. List, Set, Map](/posts/java-collections-list-set-map) · **3. TreeMap, Comparator, Iterator** · [4. Bên trong ArrayList, HashMap](/posts/java-collections-ben-trong-jdk)

[Phần 2](/posts/java-collections-list-set-map) dừng ở `HashSet` và `HashMap`: nhanh nhưng không có thứ tự. Phần này nói về dữ liệu **có thứ tự**: `TreeSet`, `TreeMap` và các truy vấn "gần nhất", "theo khoảng" của `NavigableMap`; cách định nghĩa thứ tự bằng `Comparable` và `Comparator`; rồi cách duyệt collection an toàn bằng `Iterator`, `ListIterator`, và vì sao iterator lại ném `ConcurrentModificationException`. Cuối bài là Lab 09: quản lý thành viên câu lạc bộ bằng đủ năm loại collection, có lời giải chạy thử.

Nên đọc phần 2 trước (List, Set, Map, `equals`/`hashCode`).

## 1. TreeSet, TreeMap và NavigableMap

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

## 2. Comparable và Comparator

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

Javadoc khuyến nghị thứ tự tự nhiên **nhất quán với `equals`**: `a.compareTo(b) == 0` khi và chỉ khi `a.equals(b)`. Vi phạm thì `TreeSet` và `HashSet` cho ra kết quả khác nhau với cùng dữ liệu (như ví dụ `Member` ở mục 1). Các bẫy khi viết Comparator (phép trừ tràn số, vi phạm contract, `null`) có ở bài [Merge sort, quick sort và cách Java sắp xếp](/posts/thuat-toan-co-ban-phan-2).

## 3. Iterator, ListIterator và fail-fast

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

## Bài tập

### Bài 1: Lab 09: quản lý thành viên câu lạc bộ

Đề (diễn đạt lại): class `Member` gồm `id`, `name`, `age`, sắp xếp tự nhiên theo **tuổi tăng dần, cùng tuổi thì theo tên**. Sau đó:

1. `ArrayList<Member>`: thêm 5 thành viên, in ra.
2. `HashSet<Integer>`: bỏ id của các thành viên vào, thử thêm một id trùng, in tập id.
3. `TreeSet<Member>`: bỏ các thành viên vào để có bảng xếp hạng theo tuổi, in ra.
4. `HashMap<Integer, Integer>`: điểm thưởng theo id cho 3 thành viên, cộng thêm 10 điểm cho thành viên id 1 **nếu có**, in ra.
5. `TreeMap<Integer, String>`: id → tên của mọi thành viên, in ra và để ý thứ tự key.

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

- **`HashSet<Integer>` không cần viết `equals`/`hashCode`.** Đề gợi ý phải viết, nhưng `Integer` đã có sẵn cả hai. Chỉ khi bỏ chính `Member` vào `HashSet` thì mới phải lo chuyện đó, và record đã tự sinh.
- **Thứ tự "tuổi rồi tên" theo đúng đề sẽ làm mất dữ liệu.** Hai thành viên khác nhau (id 1 và id 4) cùng tên "An", cùng 25 tuổi có `compareTo == 0`, nên `TreeSet` giữ một và bỏ âm thầm cái kia: dòng cuối của output cho thấy size còn 4. Đề không nhắc tới chuyện này. Lời giải thêm `id` làm khoá phân biệt cuối cùng, nhờ đó thứ tự nhất quán với `equals` của record (bằng nhau theo `compareTo` khi và chỉ khi trùng cả ba field).
- **"Cộng 10 điểm nếu tồn tại"** là đúng việc của `computeIfPresent`: một lần tra, không cần `containsKey` + `get` + `put`. Nếu muốn "chưa có thì tạo với 10 điểm" thì dùng `merge(1, 10, Integer::sum)`.
- `TreeMap` luôn in theo id tăng dần dù thêm theo thứ tự 3, 1, 5, 2, 4; `HashMap` với key `Integer` nhỏ trông cũng "có thứ tự" nhưng đó là trùng hợp do hash của `Integer` là chính nó, đừng dựa vào.
- Khai báo bằng `NavigableSet`/`NavigableMap` thay vì `Set`/`Map` khi cần dùng `ceilingEntry`, `headSet`...

Một senior sẽ cải thiện thêm:

- Giữ `Member` **immutable** (record, không setter). Đề yêu cầu setter, nhưng sửa `age` của một phần tử đang nằm trong `TreeSet` làm hỏng cây (phần tử nằm sai vị trí, `contains` trả `false`), y như sửa key trong `HashMap`.
- Đừng nhét thứ tự "theo tuổi" vào `compareTo` nếu đó chỉ là thứ tự của một màn hình. Thứ tự tự nhiên của thành viên hợp lý hơn là theo `id`; bảng xếp hạng dùng `Comparator` riêng (mục 2).
- Với điểm thưởng nhiều luồng cùng cộng, `HashMap` không an toàn: dùng `ConcurrentHashMap.merge`, hoặc tốt hơn là để database cộng (`UPDATE ... SET points = points + 10`).

## Câu hỏi phỏng vấn

### Junior

:::interview[Comparable và Comparator khác nhau thế nào? Khi nào dùng cái nào?]{level=junior}
`Comparable` (`compareTo`) là thứ tự tự nhiên nằm trong class, mỗi class chỉ có một, ví dụ `String`, `Integer`, `LocalDate`. `Comparator` (`compare`) là thứ tự bên ngoài, viết được nhiều cái và dùng được cho class không sửa được. Thứ tự hiển nhiên thì implement `Comparable`; thứ tự theo nghiệp vụ hoặc theo màn hình thì dùng `Comparator.comparing(...).thenComparing(...)`.
:::

:::interview[`TreeMap` khác `HashMap` thế nào? Khi nào chọn `TreeMap`?]{level=junior}
`HashMap` là bảng băm: `get`/`put` O(1) trung bình, không có thứ tự, cho một key `null`. `TreeMap` là cây đỏ-đen: O(log n), luôn duyệt theo key tăng dần, so key bằng `compareTo`/Comparator (natural ordering không nhận key `null`), và có các truy vấn của `NavigableMap` như `floorEntry`, `ceilingKey`, `subMap`, `headMap`. Chọn `TreeMap` khi cần sắp xếp theo key hoặc hỏi "key gần nhất/khoảng key", ví dụ bảng hạng theo mức chi tiêu hoặc sự kiện theo khung thời gian; còn lại dùng `HashMap`.
:::

### Mid

:::interview[Thêm hai object khác nhau vào `TreeSet` nhưng `size()` vẫn là 1. Vì sao?]{level=mid}
`TreeSet`/`TreeMap` xác định trùng bằng `compareTo` hoặc Comparator, không gọi `equals`/`hashCode`. Nếu thứ tự chỉ so một phần field (ví dụ tuổi rồi tên) thì hai object khác id nhưng cùng tuổi và tên có `compare == 0`, phần tử thứ hai bị bỏ qua âm thầm. Sửa bằng cách thêm khoá phân biệt cuối chuỗi (`thenComparingInt(Member::id)`) để thứ tự nhất quán với `equals`.
:::

:::interview[Iterator fail-fast và fail-safe khác nhau thế nào?]{level=mid}
Fail-fast (`ArrayList`, `HashMap`) kiểm tra `modCount` và ném `ConcurrentModificationException` nếu collection bị sửa bằng đường khác ngoài iterator; chỉ là best effort. "Fail-safe" là cách gọi không chính thức cho hai loại: weakly consistent (`ConcurrentHashMap`: không ném, có thể thấy hoặc không thấy thay đổi mới) và snapshot (`CopyOnWriteArrayList`: duyệt trên bản chụp, mỗi lần ghi copy cả mảng). Chọn theo tỉ lệ đọc/ghi và việc có nhiều luồng hay không.
:::

### Senior

:::interview[Xoá phần tử áp chót của `ArrayList` trong for-each không ném `ConcurrentModificationException`. Vì sao?]{level=senior}
for-each gọi `hasNext()` trước `next()`, và `hasNext()` của iterator `ArrayList` chỉ là `cursor != size`. Xoá phần tử áp chót làm `size` giảm đúng bằng `cursor`, nên `hasNext()` trả về `false` và vòng lặp dừng trước khi `next()` kịp kiểm tra `modCount`. Không có exception nhưng phần tử cuối bị bỏ qua. Bài học: fail-fast chỉ là best effort, phải dùng `iterator.remove()` hoặc `removeIf`.
:::

:::interview[Sửa field của một phần tử đang nằm trong `TreeSet` hoặc làm key `HashMap` thì chuyện gì xảy ra?]{level=senior}
Cấu trúc không biết field đã đổi. Với `HashMap`/`HashSet`, phần tử vẫn nằm ở bucket tính từ hash cũ, nên `get`/`contains` tính ra bucket mới và không thấy nó; với `TreeSet`/`TreeMap`, phần tử nằm sai vị trí trong cây, các phép tìm kiếm đi sai nhánh, và `remove` cũng thất bại. Không có exception nào, chỉ là dữ liệu "mất tích" và rò bộ nhớ. Cách phòng: chỉ dùng object immutable (record, `String`) cho key và phần tử của set; nếu buộc phải đổi thì `remove` ra, sửa, rồi thêm lại.
:::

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

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
