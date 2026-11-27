---
title: "Lambda và Stream API: functional interface, pipeline lười, Collectors và các bẫy"
description: "Khi nào stream làm code dễ đọc hơn và khi nào làm khó đọc: pipeline lười chạy từng phần tử, vì sao side effect và parallel làm mất dữ liệu, toMap trùng key, Optional, cái giá của boxing đo bằng benchmark, Stream Gatherers (JDK 24) và cách duyệt stream do AI viết. Code chạy trên JDK 21 và JDK 25."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [stream-api, lambda, functional-interface, collectors, optional, parallel-stream]
---

:::summary
```mermaid
flowchart LR
  S["Nguồn"] --> M["Trung gian: lười"]
  M --> T["Kết thúc: kéo từng phần tử"]
  T --> R["Kết quả"]
  M -.->|"side effect, parallel"| X["Mất dữ liệu"]
```

- Stream mô tả **kết quả cần có**; thư viện quyết định chạy lúc nào, theo thứ tự nào, trên thread nào.
- Không có thao tác kết thúc thì không gì chạy; phần tử đi từng cái một nên `findFirst`, `limit` dừng sớm.
- Lambda trong stream phải là **hàm thuần**: ghi ra biến ngoài kèm `parallel()` làm 100.000 phần tử còn 21.630.
- `toMap` gặp key trùng ném `IllegalStateException`; `Stream.toList()` trả list không sửa được.
- Stream khó đọc hơn vòng `for` khi cần thoát sớm nhiều điều kiện, checked exception hay trạng thái chạy dồn.

**Đọc tiếp nếu:** bạn sắp duyệt một refactor "for sang stream" do AI viết, hoặc từng gặp `parallelStream` làm chậm cả service.
:::

::::sheet
### Functional interface
Interface có đúng **một** abstract method. Lambda và method reference (`String::length`) chỉ là cách viết gọn một instance của nó.

| Interface | Chữ ký | Dùng cho |
| --- | --- | --- |
| `Function<T, R>` | `R apply(T)` | `map` |
| `Predicate<T>` | `boolean test(T)` | `filter` |
| `Consumer<T>` | `void accept(T)` | `forEach` |
| `Supplier<T>` | `T get()` | `orElseGet`, factory |

### Pipeline lười
Thao tác trung gian chỉ **mô tả** việc; thao tác kết thúc mới kéo dữ liệu qua. Phần tử đi **từng cái một** qua cả chuỗi, nên `findFirst` dừng được sớm.

```mermaid
flowchart TD
  S["Nguồn: a, bb, ccc, dddd"] --> F["filter: a bị loại, bb qua"]
  F --> M["map: BB"]
  M --> T["findFirst: dừng ngay"]
  T -.-> X["ccc, dddd không bao giờ được đọc"]
```

### Collectors hay dùng
`groupingBy` chia theo key, nhận thêm collector để gộp từng nhóm. `toMap` gặp **key trùng** thì ném `IllegalStateException`, nên truyền hàm merge.

```java
// doanh thu theo khách, map có thứ tự
orders.stream().collect(groupingBy(
    Order::customer, TreeMap::new,
    summingLong(Order::amount)));
// key trùng: giữ đơn lớn nhất
orders.stream().collect(toMap(
    Order::customer, Order::amount, Math::max));
```

### Optional dùng đúng
`Optional` là **kiểu trả về** cho "có thể không có kết quả". Không dùng làm field, tham số hay phần tử collection.

- `orElse(x)` luôn tính `x`; `orElseGet` chỉ tính khi rỗng
- Thiếu là lỗi nghiệp vụ: `orElseThrow(...)`
- `isPresent()` + `get()` chỉ là null-check dài hơn
- Collection rỗng tốt hơn `Optional<List<T>>`

### Cái giá của boxing
`Stream<Integer>` chứa object, mỗi phép tính có thể tạo object mới. `IntStream`, `LongStream` làm việc thẳng trên primitive. Đo thô 10 triệu số, JDK 21:

| Cách viết | Median |
| --- | --- |
| Vòng `for` trên `int[]` | ~21 ms |
| `IntStream` | ~30 ms |
| `Stream<Long>` + `reduce` | ~73 ms |
| `IntStream` parallel, 10 nhân | ~6 ms |

### Parallel stream
`parallel()` chạy trên `ForkJoinPool.commonPool()` dùng chung cả JVM. Chỉ lời khi dữ liệu lớn, việc tốn CPU, **không side effect**, không I/O.

```java
List<Integer> unsafe = new ArrayList<>();
IntStream.range(0, 100_000).parallel()
    .forEach(unsafe::add); // size = 21630
List<Integer> safe = IntStream.range(0, 100_000)
    .parallel().boxed().toList(); // 100000
```

### Ghi nhớ
- Không có thao tác kết thúc thì không gì chạy.
- `Stream.toList()` trả list không sửa được.
- `sorted` trên stream vô hạn treo; đặt `limit` trước.
- Stream chỉ dùng được một lần.
### Điểm phỏng vấn
- `map` khác `flatMap`? → `flatMap` biến mỗi phần tử thành stream rồi trải phẳng.
- Stream chậm hơn `for` không? → Chút ít ở vòng cực nóng; boxing mới là chênh lớn.
- Khi nào không dùng parallel? → Trong request handler, có I/O, nguồn chia kém.
### Lỗi thường gặp
- Đặt logic nghiệp vụ trong `peek`: `count()` có thể bỏ qua cả pipeline.
- Bắt checked exception trong lambda rồi `return null`, lỗi biến mất.
- Dùng `toMap` không có hàm merge, test qua, production lỗi khi trùng key.
::::

## 1. Vấn đề thật

AI đổi vòng `for` tính doanh thu thành một stream và thêm `.parallel()` "cho nhanh". Test 50 đơn qua. Production 100.000 đơn: tổng doanh thu lệch khoảng 10% mỗi lần chạy, có lần ném `ConcurrentModificationException`; tuần sau `toMap` ném `IllegalStateException` vì một khách có hai đơn.

## 2. Vì sao stream sai theo kiểu khác vòng `for`

**Ý chính:** vòng `for` là lệnh "làm bước này rồi bước kia"; stream là **mô tả** kết quả, và thư viện tự quyết định chạy lúc nào, theo thứ tự nào, trên bao nhiêu thread. Code trong lambda giả định thứ tự hay thời điểm là sai.

```mermaid
flowchart TD
  S["Nguồn: a, bb, ccc, dddd"] --> F["filter: a bị loại, bb qua"]
  F --> M["map: BB"]
  M --> T["findFirst: dừng ngay"]
  T -.-> X["ccc, dddd không bao giờ được đọc"]
```

| Giả định quen từ vòng `for` | Trong stream | Hậu quả |
| --- | --- | --- |
| Mọi dòng trong thân đều chạy | trung gian lười, `count()` có thể bỏ qua cả pipeline | `peek` gửi event không chạy |
| Chạy tuần tự trên một thread | `parallel()` chia cho `commonPool` | ghi vào `HashMap` ngoài mất cập nhật |
| Chạy lại được | stream chỉ dùng một lần | `IllegalStateException` |
| Ném lỗi gì cũng được | `Function.apply` không khai báo `throws` | checked exception bị nuốt |
| Key trùng thì ghi đè | `toMap` ném lỗi khi trùng | chỉ hỏng với dữ liệu thật |

Ngôn ngữ nào có pipeline lười cũng vậy: LINQ của C# (duyệt hai lần là chạy hai lần), Kotlin `Sequence`, iterator của Rust. Mảng JavaScript chạy ngay, nhưng chuyện hàm thuần hay side effect vẫn y hệt.

## 3. Mô hình tư duy

**Ý chính:** dùng stream khi kết quả mô tả được bằng một câu ("doanh thu PAID theo khách"); quay về vòng `for` khi phải kể một câu chuyện có trạng thái. Tiêu chí là người review hiểu trong vài giây, không phải số dòng.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Stream | lọc, biến đổi, nhóm, đếm, nối chuỗi | thoát sớm theo nhiều điều kiện, cộng dồn có trạng thái, checked exception |
| Vòng `for` | `break`/`continue` phức tạp, sửa nhiều biến, vòng cực nóng trên mảng primitive | chỉ là `filter` + `map` + `toList` |
| `parallel()` | hàng triệu phần tử, tốn CPU, không side effect, chạy batch | trong request handler, có I/O, `LinkedList`, cần thứ tự |
| `toMap` | key chắc chắn duy nhất, hoặc có hàm merge | key "thường" duy nhất: dùng `groupingBy` |
| `Optional` | kiểu trả về "có thể không có" | field, tham số, phần tử collection, DTO |
| `peek` | debug tạm | log nghiệp vụ, gửi event, sửa object |

Pipeline quá 4–5 bước hay collector lồng ba tầng thì tách method có tên, hoặc dùng vòng `for`.

## 4. Trong Java

**Ý chính:** một pipeline điển hình chỉ cần `filter`, `map` và một collector; phần còn lại là bảng tra và bẫy, để trong các mục gập.

```java
record Order(String id, String customer, String status, long amount, List<String> skus) {}

// Doanh thu PAID theo khách, map có thứ tự
Map<String, Long> revenue = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, TreeMap::new, summingLong(Order::amount)));
// {an=320, binh=300}

// Key có thể trùng: luôn nói rõ cách gộp
Map<String, Long> maxByCustomer = orders.stream()
    .collect(toMap(Order::customer, Order::amount, Math::max, LinkedHashMap::new));
// {an=200, binh=300, chi=50}

// Kết quả chỉ đọc: Stream.toList() (JDK 16), add() ném UnsupportedOperationException
List<String> bigIds = orders.stream().filter(o -> o.amount() >= 100).map(Order::id).toList();
// [o1, o3, o5]
```

Ngôn ngữ khác: C# có LINQ (`Where`, `GroupBy`); Kotlin có `groupBy`, `associateBy`; Node.js có `Object.groupBy`. Code ở mục 4 và mục 6 mình đã chạy trên JDK 21; đoạn Gatherers chạy trên JDK 25.

::::deep[Sơ đồ tổng quan của Stream API]
```mermaid
flowchart LR
  SRC["Nguồn: list, array, Stream.of"] --> MID["Trung gian (lười): filter, map, flatMap, sorted"]
  MID --> TERM["Kết thúc: collect, reduce, findFirst"]
  TERM --> RES["Kết quả"]
  MID -.->|"thiếu terminal"| NONE["Không chạy gì"]
  TERM -.->|"dừng sớm"| SC["findFirst, anyMatch, limit"]
  TERM --> COL["Collectors: groupingBy, toMap + merge"]
  MID -.->|"bẫy"| SE["Side effect, peek, dùng lại stream"]
```
::::

::::deep[Functional interface: hợp đồng một method]
Interface có đúng một abstract method (thêm `default`, `static` tuỳ ý); lambda nào khớp chữ ký đều là instance hợp lệ.

| Interface | Chữ ký | Dùng khi |
| --- | --- | --- |
| `Function<T, R>` | `R apply(T)` | Biến đổi (`map`) |
| `Predicate<T>` | `boolean test(T)` | Lọc (`filter`) |
| `Consumer<T>` | `void accept(T)` | `forEach` |
| `Supplier<T>` | `T get()` | Tạo giá trị lười (`orElseGet`) |
| `BinaryOperator<T>` | `T apply(T, T)` | `reduce` |

Tự định nghĩa khi tên nghiệp vụ dễ đọc hơn, hoặc cần ném checked exception:

```java
@FunctionalInterface
interface PriceRule {
    long apply(long price);                                   // abstract method duy nhất
    default PriceRule then(PriceRule next) { return p -> next.apply(apply(p)); }
    static PriceRule percentOff(int pct) { return p -> p * (100 - pct) / 100; }
}

PriceRule rule = PriceRule.percentOff(10).then(p -> p - 5);
rule.apply(100);                                              // 85
```

`@FunctionalInterface` không bắt buộc nhưng nên ghi: compiler chặn ai đó thêm abstract method thứ hai. `java.util.function` có sẵn đủ cho hầu hết trường hợp.

| Interface | Chữ ký | Dùng khi |
| --- | --- | --- |
| `Predicate<T>` | `boolean test(T)` | có `and`, `or`, `negate`, `Predicate.not` |
| `Consumer<T>` | `void accept(T)` | Làm gì đó với giá trị |
| `Supplier<T>` | `T get()` | factory |
| `UnaryOperator<T>` / `BinaryOperator<T>` | `T apply(T)` / `T apply(T, T)` | Cùng kiểu vào ra; `reduce` dùng `BinaryOperator` |
| `BiFunction<T, U, R>` | `R apply(T, U)` | Hai tham số, như hàm merge của `Map.merge` |
| `IntFunction`, `ToLongFunction`, `IntPredicate`… | bản primitive | Tránh boxing (xem mục primitive stream) |
::::

::::deep[Lambda và method reference]
Lambda trong stream nên là **hàm thuần** (kết quả chỉ phụ thuộc đầu vào, không đổi state ngoài); chỉ gọi một method có sẵn thì dùng method reference. Phần cơ bản về lambda ở [Nested class và lambda](/posts/nested-class-va-lambda).

| Loại | Ví dụ | Tương đương lambda |
| --- | --- | --- |
| Static method | `Integer::parseInt` | `s -> Integer.parseInt(s)` |
| Instance method của object cụ thể (bound) | `prefix::concat` | `s -> prefix.concat(s)` |
| Instance method của tham số đầu (unbound) | `String::length` | `s -> s.length()` |
| Constructor | `ArrayList::new` | `() -> new ArrayList<>()` |

:::pitfall[Bound method reference đánh giá object ngay lúc tạo, lambda thì lúc gọi]{level=mid}
`config.prefix()::concat` gọi `config.prefix()` **một lần** khi tạo; trả `null` là `NullPointerException` ngay dòng đó. Lambda `s -> config.prefix().concat(s)` gọi lại mỗi lần chạy.
:::

- Lambda không phải anonymous class viết ngắn: `this` trỏ về class bao quanh, chỉ capture được biến cục bộ effectively final (bản sao giá trị). Chi tiết ở [bài nested class và lambda](/posts/nested-class-va-lambda).
- Mình đã chạy thử trường hợp `null` ở trên. Hai cách khác nhau khi object nguồn có thể đổi hoặc `null`.
::::

::::deep[Stream pipeline: nguồn, trung gian, kết thúc]
Trung gian chỉ **mô tả** việc; thao tác kết thúc mới kéo dữ liệu qua, từng phần tử dọc cả chuỗi, nên short-circuit dừng được sớm.

```java
Stream<String> s = Stream.of("a", "bb", "ccc", "dddd")
    .filter(x -> { System.out.println("filter " + x); return x.length() > 1; })
    .map(x -> { System.out.println("map " + x); return x.toUpperCase(); });
System.out.println("pipeline built, nothing ran yet");
System.out.println("first = " + s.findFirst().orElseThrow());
```

```text
pipeline built, nothing ran yet
filter a
filter bb
map bb
first = BB
```

`"ccc"` và `"dddd"` không bao giờ được đọc. Nhờ lười, dùng được nguồn vô hạn (`Stream.iterate`) miễn có `limit` hoặc `takeWhile`.

| Nhóm | Ví dụ |
| --- | --- |
| Trung gian stateless | `filter`, `map`, `flatMap`, `peek` |
| Trung gian stateful | `sorted`, `distinct`, `limit`, `skip`: `sorted` đọc **hết** nguồn |
| Kết thúc short-circuit | `findFirst`, `findAny`, `anyMatch`, `allMatch`, `noneMatch` |
| Kết thúc thường | `collect`, `reduce`, `count`, `forEach`, `toList` |

:::pitfall[`sorted` hoặc `distinct` trên stream vô hạn treo chương trình]{level=mid}
`Stream.iterate(1, x -> x + 1).sorted().limit(5)` không bao giờ xong. Đặt `limit` **trước**, hoặc dùng `Stream.iterate(seed, hasNext, next)` có điều kiện dừng.
:::

- Lười gộp các bước vào một lần duyệt và cho dừng sớm.
- Stateless xử lý từng phần tử độc lập; stateful phải nhớ phần tử đã thấy, `sorted` đọc hết nguồn mới trả phần tử đầu. Short-circuit dừng khi đủ câu trả lời; kết thúc thường duyệt hết.
::::

::::deep[Các thao tác hay dùng: map, flatMap, sorted, reduce]
`map` một ra một; `flatMap` một ra **một stream** rồi trải phẳng; `reduce` gộp về một giá trị, `collect` gộp vào container.

```java
orders.stream().map(Order::skus).toList();                        // [[A, B], [B], [C, A], [D], [A]]
orders.stream().flatMap(o -> o.skus().stream()).distinct().sorted().toList();   // [A, B, C, D]

orders.stream()
    .sorted(Comparator.comparing(Order::customer)
        .thenComparing(Order::amount, Comparator.reverseOrder()))
    .map(Order::id).toList();                                     // [o3, o1, o5, o2, o4]

long total = orders.stream().mapToLong(Order::amount).sum();      // 750, không boxing
```

`reduce(identity, op)` cần `op` **kết hợp** (`(a op b) op c == a op (b op c)`) và `identity` trung tính, nếu không bản parallel sai. Cộng, nhân, `max` kết hợp; trừ thì không.
::::

::::deep[Collectors: groupingBy, partitioningBy, toMap, joining và chọn collector cho list]
`groupingBy` chia theo key và nhận "downstream collector" gộp từng nhóm; `toMap` phải nói rõ làm gì khi key trùng.

```java
// Luôn có cả hai key true và false
Map<Boolean, List<String>> bigSmall = orders.stream()
    .collect(partitioningBy(o -> o.amount() >= 100, mapping(Order::id, toList())));
// {false=[o2, o4], true=[o1, o3, o5]}

orders.stream().collect(toMap(Order::customer, Order::amount));
// IllegalStateException: Duplicate key an (attempted merging values 120 and 200)

orders.stream().map(Order::id).collect(joining(", ", "[", "]"));   // [o1, o2, o3, o4, o5]
```

Downstream collector hay dùng: `counting()`, `summingLong`, `mapping`, `filtering`, `maxBy`, `toSet()`, `collectingAndThen`.

:::pitfall[`toMap` trùng key chỉ lỗi khi dữ liệu thật có trùng]{level=mid}
Test mỗi khách một đơn thì chạy; production gặp khách hai đơn là `IllegalStateException`. Key không chắc duy nhất thì truyền hàm merge (`Math::max`, `Long::sum`) hoặc dùng `groupingBy`.
:::

| Collector | Sửa được | `null` |
| --- | --- | --- |
| **`Stream.toList()`** (Java 16) | Không (`add` ném `UnsupportedOperationException`) | Cho phép |
| **`Collectors.toList()`** | Hiện là `ArrayList`, nhưng không được hứa | Cho phép |
| **`Collectors.toUnmodifiableList()`** (Java 10) | Không | Từ chối (`NullPointerException`) |

- `groupingBy` mặc định cho `Map<K, List<V>>`; `toMap` cho mỗi key đúng một giá trị.
- `toMap` cũng ném `NullPointerException` nếu **value** là `null` (vì dùng `Map.merge`). Mỗi lần viết `toMap`, hỏi: key có chắc duy nhất không?
- `Stream.toList()` ngắn, là mặc định cho kết quả chỉ đọc. Javadoc JDK 25 ghi list trả về không sửa được và không hứa kiểu cài đặt hay khả năng serialize.
- Javadoc của `Collectors.toList()` không hứa kiểu, độ mutable hay thread-safety. Muốn sửa được thì viết rõ `toCollection(ArrayList::new)`.
::::

::::deep[Optional dùng đúng cách]
`Optional` là kiểu **trả về** cho "có thể không có kết quả"; không làm field, tham số hay phần tử collection, không `get()` khi chưa chắc.

```java
String customer = orders.stream()
    .filter(o -> o.amount() > 250).findFirst()
    .map(Order::customer)
    .orElse("none");                                    // binh
```

| Viết | Khi nào |
| --- | --- |
| `orElse(x)` | `x` rẻ: nó **luôn** được tính, kể cả khi đã có giá trị |
| `orElseGet(() -> x)` | `x` tốn kém (query DB, object lớn): chỉ tính khi rỗng |
| `orElseThrow(() -> new OrderNotFoundException(id))` | Thiếu là lỗi nghiệp vụ |
| `map`, `filter`, `ifPresentOrElse` | Thay cho `isPresent()` + `get()` |

- Bẫy hay gặp: `orElse` tính sớm. Mình chạy `Optional.of("cached").orElse(expensive())` và `expensive()` vẫn được gọi.
- `isPresent()` + `get()` chỉ là `if (x != null)` dài hơn. Collection rỗng tốt hơn `Optional<List<T>>`.

:::til[Spring Data trả `Optional` từ `findById`, nhưng không nên đưa `Optional` vào JPA entity hay DTO]{level=junior}
`Optional` không `Serializable` và được thiết kế cho kiểu trả về (theo Brian Goetz, người thiết kế API). Field `Optional` trong entity hay DTO làm JPA và Jackson khó xử lý; để field nullable, trả `Optional` từ getter nếu cần.
:::
::::

::::deep[Primitive stream và cái giá của boxing: số đo và code benchmark]
`Stream<Integer>` chứa object, mỗi phép tính có thể boxing; `IntStream`, `LongStream`, `DoubleStream` chạy thẳng trên primitive.

Tổng bình phương số chẵn trên 10 triệu số, JDK 21 (đo thô, không phải JMH):

| Cách viết | Median (ms) |
| --- | --- |
| Vòng `for` trên `int[]` | ~21 |
| `IntStream` trên `int[]` | ~30 |
| `Stream<Integer>` → `map` ra `Long` + `reduce(0L, Long::sum)` | ~73 |
| `IntStream` parallel (10 nhân) | ~6 |

Chênh lớn nhất đến từ **boxing** (73 so với 30, tức `Stream<Long>` + `reduce` chậm hơn `IntStream` khoảng 2,4 lần), không phải stream. Chọn theo độ dễ đọc; dùng `mapToLong`/`IntStream` khi dữ liệu lớn.

Máy Apple M4 10 nhân, median của 15 lần sau 15 lần warm-up, đo bằng `System.nanoTime`, chỉ để thấy bậc độ lớn. Primitive stream có sẵn `sum`, `average`, `summaryStatistics`; boxing tạo object `Integer` mới và bắt đọc qua con trỏ.

| Cách viết | Median (ms) |
| --- | --- |
| Vòng `for` trên `List<Integer>` | ~28–34 |
| `Stream<Integer>` + `mapToLong` + `sum` | ~28–32 |

Vòng `for` nhanh hơn stream cỡ 1,5 lần ở vòng lặp cực nóng. Với vài trăm phần tử có I/O, khác biệt này không đáng kể so với một query DB.

```java
cases.put("IntStream over int[]",
    () -> Arrays.stream(arr).filter(x -> x % 2 == 0).asLongStream().map(x -> x * x).sum());
cases.put("Stream<Long> boxed + reduce",
    () -> list.stream().filter(x -> x % 2 == 0).map(x -> (long) x * x).reduce(0L, Long::sum));

for (var e : cases.entrySet()) {
    for (int i = 0; i < 15; i++) check += e.getValue().getAsLong();   // warm-up cho JIT
    long[] t = new long[15];
    for (int i = 0; i < t.length; i++) {
        long s = System.nanoTime();
        check += e.getValue().getAsLong();                             // dùng kết quả, tránh dead-code elimination
        t[i] = System.nanoTime() - s;
    }
    Arrays.sort(t);
    System.out.printf("%-30s median %6.1f ms%n", e.getKey(), t[t.length / 2] / 1e6);
}
```

Vì sao "thô": các case chung một JVM nên JIT profile ảnh hưởng nhau, GC không kiểm soát, ba lần chạy dao động 10–20%. Con số cho tài liệu thiết kế thì dùng JMH (fork riêng, `Blackhole`). Kết luận định tính (boxing tốn, parallel chỉ lời khi dữ liệu lớn) ổn định qua các lần chạy.
::::

::::deep[Parallel stream: khi nào không dùng]
`parallel()` chạy trên `ForkJoinPool.commonPool()` dùng chung cả JVM; chỉ lời khi dữ liệu lớn, tốn CPU, nguồn chia tốt, không side effect.

1.000 phần tử: tuần tự ~0,4 µs/lần, parallel ~16 µs/lần. 10 triệu phần tử thì ngược lại (~6 ms so với ~30 ms).

| Không dùng khi | Vì sao |
| --- | --- |
| **Trong request handler** | Một request nặng chiếm hết `commonPool`, request khác chậm theo |
| **Có I/O hoặc blocking** | Thread của pool bị chặn; dùng executor riêng hoặc virtual thread ([ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread)) |
| **Nguồn chia kém** hoặc **cần thứ tự** | `LinkedList`, `Stream.iterate`; `forEachOrdered`, `limit` mất phần lớn lợi ích |

:::pitfall[Ghi vào collection bên ngoài từ lambda của parallel stream làm mất dữ liệu]{level=senior}
`IntStream.range(0, 100_000).parallel().forEach(unsafe::add)` vào một `ArrayList`: lần chạy của mình còn size = 21630, có lần khác ném `ArrayIndexOutOfBoundsException`; bản `.parallel().boxed().toList()` ra đủ 100000. `ArrayList` không thread-safe, và không có cảnh báo nào. Để stream tự gộp (`toList`, `collect`). Liên quan: [race condition](/posts/race-condition-volatile-deadlock).
:::

- `commonPool` mặc định có số luồng = số nhân - 1 (máy 10 nhân của mình: parallelism = 9). Parallel chia nguồn thành nhiều phần rồi gộp lại; với ít phần tử, chi phí chia việc lớn hơn chính công việc.
- Số thread của `commonPool` nhỏ, nên gọi HTTP, query DB trong lambda rất tệ.
- `Collections.synchronizedList` đúng nhưng mất lợi ích song song. Side effect ở stream tuần tự cũng sẽ hỏng khi ai đó thêm `.parallel()`.
::::

::::deep[Những bẫy khác: dùng lại stream, thứ tự, peek, checked exception]
Stream chỉ dùng được một lần, `peek` không đảm bảo chạy, lambda không ném được checked exception; cả ba đều biên dịch được.

- **Dùng lại stream** ném `IllegalStateException: stream has already been operated upon or closed`: trả về collection, hoặc `Supplier<Stream<T>>`.
- **Thứ tự**: `groupingBy` mặc định trả `HashMap`; cần thứ tự thì truyền `TreeMap::new`.

:::pitfall[`peek` không phải chỗ đặt logic: có thể không chạy]{level=mid}
`List.of(1, 2, 3).stream().peek(System.out::println).count()` in ra **không gì cả** trên JDK 21 và trả 3. Đừng dùng `peek` cho log nghiệp vụ, gửi event hay sửa object.
:::

:::pitfall[Checked exception trong lambda: đừng nuốt im lặng]{level=mid}
`map(Files::readString)` không biên dịch. Đừng `catch` rồi `return null`; bọc thành `UncheckedIOException` giữ cause.
:::

- Đừng lưu `Stream` vào field hay trả về để gọi nhiều lần.
- `peek`: từ Java 9, `count()` biết kích thước nguồn nên bỏ qua cả pipeline; thêm `filter` thì `peek` lại chạy. Javadoc nói `peek` "chủ yếu để debug", và ghi chú của `count()` nói implementation có thể không chạy pipeline nếu tính được số lượng thẳng từ nguồn.
- `Function.apply` không khai báo `throws`. Nếu nghiệp vụ cho bỏ phần tử lỗi, trả `Stream.empty()` qua `flatMap`.
- Chi tiết về checked và unchecked ở [bài exception](/posts/exception-trong-java).

```java
@FunctionalInterface
interface ThrowingFunction<T, R> {
    R apply(T t) throws Exception;

    static <T, R> Function<T, R> unchecked(ThrowingFunction<T, R> f) {
        return t -> {
            try { return f.apply(t); }
            catch (IOException e) { throw new UncheckedIOException(e); }
            catch (Exception e) { throw new RuntimeException(e); }
        };
    }
}

paths.stream().map(ThrowingFunction.unchecked(Files::readString)).toList();
// file không tồn tại -> UncheckedIOException, cause = NoSuchFileException

static Stream<Integer> tryParse(String s) {
    try { return Stream.of(Integer.parseInt(s)); }
    catch (NumberFormatException e) { return Stream.empty(); }       // bỏ phần tử lỗi, có chủ đích
}
List.of("1", "x", "3").stream().flatMap(Main::tryParse).toList();   // [1, 3]
```
Bỏ qua phần tử lỗi chỉ hợp lý khi nghiệp vụ cho phép (dữ liệu import có dòng rác). Thực tế nên đếm hoặc log số dòng bị bỏ để không mất dữ liệu trong im lặng.

:::tradeoff[Stream hay vòng `for`]{level=mid}
- **Stream**: lọc, nhóm, đếm, nối chuỗi; đọc như mô tả kết quả, đổi sang song song dễ.
- **Vòng `for`**: thoát sớm nhiều điều kiện, checked exception, sửa nhiều biến, vòng cực nóng trên mảng primitive.
:::

Stream cho ít biến tạm. Vòng `for` hợp khi cần `break`/`continue` phức tạp. Tiêu chí là người review đọc hiểu trong vài giây, không phải số dòng.
::::

::::deep[Stream Gatherers (JDK 24): thao tác trung gian tự định nghĩa]
Trước JDK 24, việc như "gom từng nhóm 2 phần tử" hay "tổng dồn" phải thoát ra vòng `for` hoặc collector tự viết. JEP 485 đưa vào `Stream.gather(Gatherer)` và lớp `Gatherers` (chính thức từ JDK 24, có trong JDK 25 LTS) với năm gatherer có sẵn: `windowFixed`, `windowSliding`, `fold`, `scan`, `mapConcurrent`.

```java
Stream.of(1, 2, 3, 4, 5).gather(Gatherers.windowFixed(2)).toList();   // [[1, 2], [3, 4], [5]]
Stream.of(1, 2, 3, 4).gather(Gatherers.scan(() -> 0, Integer::sum)).toList();   // [1, 3, 6, 10]

// Gọi I/O song song có giới hạn, trên virtual thread, giữ thứ tự
List<Price> prices = skus.stream()
    .gather(Gatherers.mapConcurrent(4, pricingClient::fetch))
    .toList();
```

Mình chạy hai dòng đầu và một bản `mapConcurrent(4, …)` với 8 phần tử ngủ 200 ms trên JDK 25: ra kết quả như trên, mất khoảng 420 ms, mọi phần tử chạy trên virtual thread. `mapConcurrent` là lựa chọn hợp hơn `parallelStream` cho I/O vì không dùng `commonPool`. Project còn ở JDK 21 thì dùng executor riêng hoặc virtual thread.
::::

::::deep[Luyện tay: báo cáo đơn hàng và đếm từ không side effect]
**Bài luyện 1.** Từ danh sách `Order` (thêm khách `dung` có đơn `PAID` 90 với SKU `[B, B]`), (a) lấy 2 khách có doanh thu `PAID` cao nhất, hoà thì theo tên; (b) đếm mỗi SKU xuất hiện trong bao nhiêu đơn (một đơn có hai `B` chỉ tính một), kết quả sắp theo SKU.

```java
List<Map.Entry<String, Long>> top = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, summingLong(Order::amount)))
    .entrySet().stream()
    .sorted(Map.Entry.<String, Long>comparingByValue().reversed()
            .thenComparing(Map.Entry.comparingByKey()))
    .limit(2)
    .toList();
// [an=320, binh=300]

Map<String, Long> skuOrders = orders.stream()
    .flatMap(o -> o.skus().stream().distinct())          // distinct trong từng đơn
    .collect(groupingBy(Function.identity(), TreeMap::new, counting()));
// {A=3, B=3, C=1, D=1}
```
Hay sai: đặt `distinct()` sau `flatMap` làm mỗi SKU chỉ còn một lần; quên `thenComparing` làm thứ tự khi hoà phụ thuộc `HashMap`. Phải ghi `<String, Long>` vì `.reversed()` làm compiler không suy được kiểu.

**Bài luyện 2.** Đoạn code cũ đếm từ bằng `HashMap` bên ngoài và `forEach` (`lines.forEach(l -> ... map.merge(w, 1, Integer::sum))`). Viết lại không có side effect, không phân biệt hoa thường, bỏ dấu câu, lấy 3 từ nhiều nhất (hoà theo bảng chữ cái). Dữ liệu: `"the cat sat"`, `"The dog sat"`, `"a cat, a dog!"`.

```java
List<String> top3 = lines.stream()
    .flatMap(l -> Arrays.stream(l.toLowerCase().split("\\W+")))
    .filter(w -> !w.isBlank())
    .collect(groupingBy(Function.identity(), counting()))
    .entrySet().stream()
    .sorted(Map.Entry.<String, Long>comparingByValue().reversed()
            .thenComparing(Map.Entry.comparingByKey()))
    .limit(3)
    .map(e -> e.getKey() + "=" + e.getValue())
    .toList();
// [a=2, cat=2, dog=2]   (sat và the cũng 2 lần, bị cắt theo bảng chữ cái)
```
`filter` cần vì `split` có thể sinh chuỗi rỗng. Bản `forEach` + `map.merge` cũ hỏng khi thêm `.parallel()` (`HashMap` không thread-safe); bản `groupingBy` an toàn vì mỗi luồng gộp vào map riêng rồi mới hợp lại.
::::

::::deep[Tham khảo]
- `Stream` (JDK 25): `toList()` từ 16, ghi chú của `count()` và `peek()`, `gather()` từ 24: [docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Stream.html](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Stream.html)
- `Gatherers` (JDK 25): [docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Gatherers.html](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Gatherers.html)
- JEP 485: Stream Gatherers: [openjdk.org/jeps/485](https://openjdk.org/jeps/485)
::::

## 5. Làm việc với AI

**Ý chính:** AI chuyển vòng `for` sang stream rất nhanh và hay mô tả là "giữ nguyên hành vi"; phần bạn tự kiểm là side effect, key trùng, checked exception và chỗ chạy của `parallel()`.

**Giao cho AI:** đổi vòng `for` đơn giản thành `filter`/`map`/`collect`, sinh dữ liệu test có key trùng và `null`, diễn giải pipeline dài thành từng bước.

**Tự kiểm trong code AI viết:**

- [ ] Không lambda nào ghi vào biến, list hay map bên ngoài; kết quả đi ra qua `collect`/`toList`.
- [ ] Mỗi `toMap` có hàm merge, hoặc có lý do rõ vì sao key duy nhất.
- [ ] Không `peek` hay `map` nào làm việc nghiệp vụ (gửi event, ghi log audit, sửa object).
- [ ] Không có `catch` trả `null` hay nuốt lỗi trong lambda.
- [ ] `parallel()` không nằm trong request handler và không bọc I/O.
- [ ] Chỗ nào code cũ sửa list trả về, `toList()` không làm nó ném `UnsupportedOperationException`.
- [ ] Pipeline đọc hiểu được trong vài giây; dài hơn 4–5 bước thì đã tách method có tên.

**Prompt mẫu:**

```text
Đây là vòng for cũ và bản stream bạn đề xuất.
1. Liệt kê mọi khác biệt hành vi: thứ tự, key trùng, null, list sửa được hay không, exception.
2. Lambda nào có side effect hoặc phụ thuộc thứ tự chạy?
3. Nếu ai đó thêm .parallel(), dòng nào sai?
4. Viết test JUnit so kết quả hai bản trên dữ liệu có key trùng, null và 100.000 phần tử.
Nếu bản stream khó đọc hơn vòng for, nói thẳng và giữ vòng for.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: tìm side effect AI giấu trong stream, chọn giữa stream và vòng `for`, đọc một sự cố `commonPool`.

### Bài 1: Duyệt refactor AI viết

AI đổi vòng `for` tính doanh thu thành đoạn dưới đây, kèm mô tả "giữ nguyên hành vi, nhanh hơn nhờ parallel". Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
Map<String, Long> revenue = new HashMap<>();
orders.parallelStream()
    .filter(o -> o.status().equals("PAID"))
    .forEach(o -> revenue.merge(o.customer(), o.amount(), Long::sum));
```

::::deep[Lời giải Bài 1]
Lỗi: lambda ghi vào `HashMap` bên ngoài từ nhiều thread của `commonPool`. `HashMap.merge` không thread-safe, nên cập nhật bị mất hoặc map hỏng. Mình chạy trên JDK 21 với 100.000 đơn, mỗi đơn 1, 50 khách: năm lần ra tổng 90038, 90914, 89912, 86979 và một lần `ConcurrentModificationException`; đúng phải là 100000.

Test chứng minh: sinh 100.000 đơn, so tổng của bản này với tổng tính bằng vòng `for` tuần tự; chạy lặp 10 lần vì lỗi không xuất hiện mọi lần.

```java
Map<String, Long> revenue = orders.stream()            // bỏ parallel: vài nghìn đơn thì không lời
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, summingLong(Order::amount)));
```

`groupingBy` an toàn cả khi parallel (mỗi luồng gộp vào map riêng rồi hợp lại; bản parallel ra đúng 100000), nhưng chỉ nên bật `parallel()` khi đã đo thấy lời và code không chạy trong request handler.
::::

### Bài 2: Chọn giữa stream và vòng `for`

Cần duyệt đơn theo thời gian, cộng dồn số tiền theo từng khách, và dừng ở đơn **đầu tiên** làm tổng của khách đó vượt hạn mức; hạn mức lấy từ `creditClient.limit(customer)`, method này ném `IOException`. AI đưa hai bản: **stream** dùng `AtomicLong` trong map và `ThrowingFunction.unchecked`, và **vòng `for`** với một `HashMap` cục bộ. Chọn một, giải thích, và nói khi nào lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **vòng `for`**. Bài toán có ba thứ stream làm khó: trạng thái cộng dồn qua các phần tử (phải dùng biến ngoài, tức side effect), thoát sớm theo điều kiện phụ thuộc trạng thái đó, và checked exception phải bọc lại. Vòng `for` nói đúng những điều này, ném thẳng `IOException`, người review đọc một lượt là hiểu.

```java
Map<String, Long> spent = new HashMap<>();
for (Order o : ordersByTime) {
    long total = spent.merge(o.customer(), o.amount(), Long::sum);
    if (total > creditClient.limit(o.customer())) return Optional.of(o);   // IOException đi thẳng lên
}
return Optional.empty();
```

Lựa chọn đổi khi: không cần trạng thái chạy dồn (chỉ "đơn đầu tiên lớn hơn 1 triệu" thì `filter(...).findFirst()` rõ hơn), hoặc hạn mức đã nạp sẵn vào một `Map` nên không còn checked exception. Với JDK 24+, `Gatherers.scan` cho tổng dồn, nhưng tổng dồn theo **từng khách** cộng điều kiện dừng vẫn rõ hơn ở vòng `for`.
::::

### Bài 3: Đọc sự cố: cả service chậm khi có một batch chạy

Lúc 14:00, p99 của mọi API tăng từ 80 ms lên 2,5 s, CPU chỉ 20%. Cùng lúc, endpoint `/reprice` nhận một lô 5.000 SKU. Thread dump: 9 thread `ForkJoinPool.commonPool-worker-*` đều `RUNNABLE` trong `SocketInputStream.read`, stack đi qua `PricingService.lambda$reprice$0`; nhiều request khác chờ ở `ForkJoinTask.join` trong code dùng `parallelStream()` để tính giỏ hàng. Code: `skus.parallelStream().map(pricingClient::fetch).toList()`.

Chẩn đoán, việc làm trong 15 phút, và sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** `parallelStream` chạy trên `ForkJoinPool.commonPool()` dùng chung cả JVM, chỉ có số nhân - 1 thread (ở đây 9). `/reprice` chiếm cả 9 thread để chờ HTTP, nên mọi `parallelStream` khác trong service (tính giỏ hàng) phải xếp hàng. CPU thấp vì thread đang chờ mạng, không phải đang tính.

**15 phút:** chặn hoặc giới hạn `/reprice` (feature flag, rate limit), hoặc deploy bản bỏ `.parallel()` để lô chạy tuần tự, chậm nhưng không kéo cả service.

**Sửa gốc:** I/O không thuộc về `commonPool`. Dùng executor riêng có giới hạn, hoặc virtual thread kèm `Semaphore` giới hạn số lời gọi tới pricing service ([ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread)); trên JDK 24+ có `Gatherers.mapConcurrent(16, pricingClient::fetch)`. Thêm timeout cho HTTP client, và quy ước review: không `parallelStream` trong code phục vụ request.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao pipeline thiếu thao tác kết thúc không chạy và vì sao `findFirst` không đọc hết nguồn.
- [ ] Viết `groupingBy` có downstream collector, `toMap` có hàm merge; phân biệt `toList()` và `Collectors.toList()`.
- [ ] Chọn được giữa stream và vòng `for` theo tiêu chí "đọc hiểu trong vài giây", kể cả khi có trạng thái hay checked exception.
- [ ] Biết khi nào `parallel()` chậm hoặc sai, và dùng gì thay cho I/O song song.
- [ ] Boxing là chi phí chính; dùng `IntStream`/`mapToLong` khi dữ liệu lớn.
- [ ] Khi duyệt refactor "for sang stream" do AI viết, tìm side effect, key trùng và exception bị nuốt, rồi đòi test so hai bản.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| functional interface | /ˈfʌŋkʃənl ˈɪntərfeɪs/ | interface một abstract method | "Any lambda is an instance of some functional interface." |
| intermediate operation | /ˌɪntərˈmiːdiət ˌɑːpəˈreɪʃn/ | thao tác trung gian | "Intermediate operations are lazy and return a new stream." |
| terminal operation | /ˈtɜːrmɪnl ˌɑːpəˈreɪʃn/ | thao tác kết thúc | "Nothing runs until a terminal operation pulls the data through." |
| short-circuit | /ʃɔːrt ˈsɜːrkɪt/ | dừng sớm | "`findFirst` short-circuits, so the rest of the source is never read." |
| stateful operation | /ˈsteɪtfl ˌɑːpəˈreɪʃn/ | thao tác cần nhớ trạng thái | "`sorted` is stateful, so it has to consume the whole source first." |
| downstream collector | /ˌdaʊnˈstriːm kəˈlektər/ | collector gộp trong từng nhóm | "I pass `summingLong` as the downstream collector to `groupingBy`." |
| merge function | /mɜːrdʒ ˈfʌŋkʃn/ | hàm gộp khi trùng key | "Without a merge function, `toMap` throws on duplicate keys." |
| boxing | /ˈbɑːksɪŋ/ | bọc primitive thành object | "Boxing was the main cost, not the stream itself." |
| side effect | /saɪd ɪˈfekt/ | tác dụng phụ | "Lambdas in a stream should be free of side effects." |
| associative | /əˈsoʊʃiətɪv/ | có tính kết hợp | "The reduce operator must be associative or the parallel result is wrong." |
| gatherer | /ˈɡæðərər/ | thao tác trung gian tự định nghĩa | "Since JDK 24, a gatherer lets me add a custom intermediate step like a sliding window." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
