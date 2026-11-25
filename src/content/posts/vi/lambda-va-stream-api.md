---
title: "Lambda và Stream API: functional interface, pipeline lười, Collectors và các bẫy"
description: "Functional interface, method reference, pipeline lười và short-circuit, Collectors (groupingBy, partitioningBy, toMap có merge), Optional dùng đúng, cái giá của boxing đo bằng benchmark, parallel stream và các bẫy hay gặp ở production. Code chạy trên JDK 21."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [stream-api, lambda, functional-interface, collectors, optional, parallel-stream]
---

Stream API có trong gần như mọi service Java, và cũng sinh nhiều bug khó thấy: `toMap` ném exception vì trùng key, `parallelStream` làm hỏng danh sách, `peek` không chạy. Bài này giúp đọc pipeline như JVM chạy nó, chọn đúng collector, và biết khi nào vòng `for` tốt hơn. Phần cơ bản về lambda ở [Nested class và lambda](/posts/nested-class-va-lambda).

:::summary
- Functional interface có đúng **một** abstract method; lambda và method reference là instance viết gọn.
- Pipeline = nguồn → trung gian (lười) → **một** thao tác kết thúc; thiếu thao tác kết thúc thì không gì chạy.
- Phần tử đi **từng cái một** qua chuỗi, nên `findFirst`, `anyMatch`, `limit` dừng sớm được.
- `Stream.toList()` trả list **không sửa được**; `Collectors.toList()` không hứa kiểu.
- `toMap` gặp key trùng ném `IllegalStateException`; cân nhắc tham số merge thứ ba.
- Bẫy số 1: side effect trong lambda, nhất là với `parallel()`: 100.000 phần tử còn lại 21.630.
- Boxing tốn thật: `Stream<Long>` + `reduce` chậm hơn `IntStream` khoảng 2,4 lần.

**Hình dung:** dây chuyền nhà máy: lắp băng chuyền (trung gian) chưa có gì chạy; bấm nút cuối (kết thúc) thì từng sản phẩm mới đi qua các trạm.
:::

**Sơ đồ tóm tắt:**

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

## 1. Functional interface: hợp đồng một method

**Ý chính:** interface có đúng một abstract method (thêm `default`, `static` tuỳ ý); lambda nào khớp chữ ký đều là instance hợp lệ.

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

::::deep[Các interface khác trong java.util.function]
`@FunctionalInterface` không bắt buộc nhưng nên ghi: compiler chặn ai đó thêm abstract method thứ hai. `java.util.function` có sẵn đủ cho hầu hết trường hợp.

| Interface | Chữ ký | Dùng khi |
| --- | --- | --- |
| `Predicate<T>` | `boolean test(T)` | có `and`, `or`, `negate`, `Predicate.not` |
| `Consumer<T>` | `void accept(T)` | Làm gì đó với giá trị |
| `Supplier<T>` | `T get()` | factory |
| `UnaryOperator<T>` / `BinaryOperator<T>` | `T apply(T)` / `T apply(T, T)` | Cùng kiểu vào ra; `reduce` dùng `BinaryOperator` |
| `BiFunction<T, U, R>` | `R apply(T, U)` | Hai tham số, như hàm merge của `Map.merge` |
| `IntFunction`, `ToLongFunction`, `IntPredicate`… | bản primitive | Tránh boxing (xem mục 6) |
::::

## 2. Lambda và method reference

**Ý chính:** lambda trong stream nên là **hàm thuần** (kết quả chỉ phụ thuộc đầu vào, không đổi state ngoài); chỉ gọi một method có sẵn thì dùng method reference.

| Loại | Ví dụ | Tương đương lambda |
| --- | --- | --- |
| Static method | `Integer::parseInt` | `s -> Integer.parseInt(s)` |
| Instance method của object cụ thể (bound) | `prefix::concat` | `s -> prefix.concat(s)` |
| Instance method của tham số đầu (unbound) | `String::length` | `s -> s.length()` |
| Constructor | `ArrayList::new` | `() -> new ArrayList<>()` |

:::pitfall[Bound method reference đánh giá object ngay lúc tạo, lambda thì lúc gọi]{level=mid}
`config.prefix()::concat` gọi `config.prefix()` **một lần** khi tạo; trả `null` là `NullPointerException` ngay dòng đó. Lambda `s -> config.prefix().concat(s)` gọi lại mỗi lần chạy.
:::

::::deep[this, capture và khi nào bound reference khác lambda]
- Lambda không phải anonymous class viết ngắn: `this` trỏ về class bao quanh, chỉ capture được biến cục bộ effectively final (bản sao giá trị). Chi tiết ở [bài nested class và lambda](/posts/nested-class-va-lambda).
- Mình đã chạy thử trường hợp `null` ở trên. Hai cách khác nhau khi object nguồn có thể đổi hoặc `null`.
::::

## 3. Stream pipeline: nguồn, trung gian, kết thúc

**Ý chính:** trung gian chỉ **mô tả** việc; thao tác kết thúc mới kéo dữ liệu qua, từng phần tử dọc cả chuỗi, nên short-circuit dừng được sớm.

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

::::deep[Lười cho lợi gì và stateful nghĩa là gì]
- Lười gộp các bước vào một lần duyệt và cho dừng sớm.
- Stateless xử lý từng phần tử độc lập; stateful phải nhớ phần tử đã thấy, `sorted` đọc hết nguồn mới trả phần tử đầu. Short-circuit dừng khi đủ câu trả lời; kết thúc thường duyệt hết.
::::

## 4. Các thao tác hay dùng

**Ý chính:** `map` một ra một; `flatMap` một ra **một stream** rồi trải phẳng; `reduce` gộp về một giá trị, `collect` gộp vào container.

```java
record Order(String id, String customer, String status, long amount, List<String> skus) {}

orders.stream().map(Order::skus).toList();                        // [[A, B], [B], [C, A], [D], [A]]
orders.stream().flatMap(o -> o.skus().stream()).distinct().sorted().toList();   // [A, B, C, D]

orders.stream()
    .sorted(Comparator.comparing(Order::customer)
        .thenComparing(Order::amount, Comparator.reverseOrder()))
    .map(Order::id).toList();                                     // [o3, o1, o5, o2, o4]

long total = orders.stream().mapToLong(Order::amount).sum();      // 750, không boxing
```

`reduce(identity, op)` cần `op` **kết hợp** (`(a op b) op c == a op (b op c)`) và `identity` trung tính, nếu không bản parallel sai. Cộng, nhân, `max` kết hợp; trừ thì không.

### 4.1. Collectors: groupingBy, partitioningBy, toMap, joining

**Ý chính:** `groupingBy` chia theo key và nhận "downstream collector" gộp từng nhóm; `toMap` phải nói rõ làm gì khi key trùng.

```java
// Doanh thu PAID theo khách, map có thứ tự
Map<String, Long> revenue = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, TreeMap::new, summingLong(Order::amount)));
// {an=320, binh=300}

// Luôn có cả hai key true và false
Map<Boolean, List<String>> bigSmall = orders.stream()
    .collect(partitioningBy(o -> o.amount() >= 100, mapping(Order::id, toList())));
// {false=[o2, o4], true=[o1, o3, o5]}

orders.stream().collect(toMap(Order::customer, Order::amount));
// IllegalStateException: Duplicate key an (attempted merging values 120 and 200)

Map<String, Long> maxByCustomer = orders.stream()
    .collect(toMap(Order::customer, Order::amount, Math::max, LinkedHashMap::new));
// {an=200, binh=300, chi=50}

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

::::deep[toMap với value null và chọn collector cho list]
- `groupingBy` mặc định cho `Map<K, List<V>>`; `toMap` cho mỗi key đúng một giá trị.
- `toMap` cũng ném `NullPointerException` nếu **value** là `null` (vì dùng `Map.merge`). Mỗi lần viết `toMap`, hỏi: key có chắc duy nhất không?
- `Stream.toList()` ngắn, là mặc định cho kết quả chỉ đọc.
- Javadoc của `Collectors.toList()` không hứa kiểu, độ mutable hay thread-safety. Muốn sửa được thì viết rõ `toCollection(ArrayList::new)`.
::::

## 5. Optional dùng đúng cách

**Ý chính:** `Optional` là kiểu **trả về** cho "có thể không có kết quả"; không làm field, tham số hay phần tử collection, không `get()` khi chưa chắc.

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

::::deep[orElse đo thật và Optional trong entity]
- Mình chạy `Optional.of("cached").orElse(expensive())` và `expensive()` vẫn được gọi.
- `isPresent()` + `get()` chỉ là `if (x != null)` dài hơn. Collection rỗng tốt hơn `Optional<List<T>>`.

:::til[Spring Data trả `Optional` từ `findById`, nhưng không nên đưa `Optional` vào JPA entity hay DTO]{level=junior}
`Optional` không `Serializable` và được thiết kế cho kiểu trả về (theo Brian Goetz, người thiết kế API). Field `Optional` trong entity hay DTO làm JPA và Jackson khó xử lý; để field nullable, trả `Optional` từ getter nếu cần.
:::
::::

## 6. Primitive stream và cái giá của boxing

**Ý chính:** `Stream<Integer>` chứa object, mỗi phép tính có thể boxing; `IntStream`, `LongStream`, `DoubleStream` chạy thẳng trên primitive.

Tổng bình phương số chẵn trên 10 triệu số, JDK 21 (đo thô, không phải JMH):

| Cách viết | Median (ms) |
| --- | --- |
| Vòng `for` trên `int[]` | ~21 |
| `IntStream` trên `int[]` | ~30 |
| `Stream<Integer>` → `map` ra `Long` + `reduce(0L, Long::sum)` | ~73 |
| `IntStream` parallel (10 nhân) | ~6 |

Chênh lớn nhất đến từ **boxing** (73 so với 30), không phải stream. Chọn theo độ dễ đọc; dùng `mapToLong`/`IntStream` khi dữ liệu lớn.

::::deep[Code benchmark và cách đọc kết quả cho đúng]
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

## 7. Parallel stream: khi nào không dùng

**Ý chính:** `parallel()` chạy trên `ForkJoinPool.commonPool()` dùng chung cả JVM; chỉ lời khi dữ liệu lớn, tốn CPU, nguồn chia tốt, không side effect.

1.000 phần tử: tuần tự ~0,4 µs/lần, parallel ~16 µs/lần. 10 triệu phần tử thì ngược lại (~6 ms so với ~30 ms).

| Không dùng khi | Vì sao |
| --- | --- |
| **Trong request handler** | Một request nặng chiếm hết `commonPool`, request khác chậm theo |
| **Có I/O hoặc blocking** | Thread của pool bị chặn; dùng executor riêng hoặc virtual thread ([ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread)) |
| **Nguồn chia kém** hoặc **cần thứ tự** | `LinkedList`, `Stream.iterate`; `forEachOrdered`, `limit` mất phần lớn lợi ích |

:::pitfall[Ghi vào collection bên ngoài từ lambda của parallel stream làm mất dữ liệu]{level=senior}
```java
List<Integer> unsafe = new ArrayList<>();
IntStream.range(0, 100_000).parallel().forEach(unsafe::add);
// lần chạy của mình: size = 21630, có lần khác ném ArrayIndexOutOfBoundsException
List<Integer> safe = IntStream.range(0, 100_000).parallel().boxed().toList();   // 100000
```
`ArrayList` không thread-safe, và không có cảnh báo nào. Để stream tự gộp (`toList`, `collect`). Liên quan: [race condition](/posts/race-condition-volatile-deadlock).
:::

::::deep[Chi tiết parallel stream]
- `commonPool` mặc định có số luồng = số nhân - 1. Parallel chia nguồn thành nhiều phần rồi gộp lại; với ít phần tử, chi phí chia việc lớn hơn chính công việc.
- Số thread của `commonPool` nhỏ, nên gọi HTTP, query DB trong lambda rất tệ.
- `Collections.synchronizedList` đúng nhưng mất lợi ích song song. Side effect ở stream tuần tự cũng sẽ hỏng khi ai đó thêm `.parallel()`.
::::

## 8. Những bẫy khác hay gặp

**Ý chính:** stream chỉ dùng được một lần, `peek` không đảm bảo chạy, lambda không ném được checked exception; cả ba đều biên dịch được.

- **Dùng lại stream** ném `IllegalStateException: stream has already been operated upon or closed`: trả về collection, hoặc `Supplier<Stream<T>>`.
- **Thứ tự**: `groupingBy` mặc định trả `HashMap`; cần thứ tự thì truyền `TreeMap::new`.

:::pitfall[`peek` không phải chỗ đặt logic: có thể không chạy]{level=mid}
`List.of(1, 2, 3).stream().peek(System.out::println).count()` in ra **không gì cả** trên JDK 21 và trả 3. Đừng dùng `peek` cho log nghiệp vụ, gửi event hay sửa object.
:::

:::pitfall[Checked exception trong lambda: đừng nuốt im lặng]{level=mid}
`map(Files::readString)` không biên dịch. Đừng `catch` rồi `return null`; bọc thành `UncheckedIOException` giữ cause.
:::

::::deep[Helper bọc checked exception và lọc phần tử lỗi bằng flatMap]
- Đừng lưu `Stream` vào field hay trả về để gọi nhiều lần.
- `peek`: từ Java 9, `count()` biết kích thước nguồn nên bỏ qua cả pipeline; thêm `filter` thì `peek` lại chạy. Javadoc nói `peek` "chủ yếu để debug".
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
::::

:::tradeoff[Stream hay vòng `for`]{level=mid}
- **Stream**: lọc, nhóm, đếm, nối chuỗi; đọc như mô tả kết quả, đổi sang song song dễ.
- **Vòng `for`**: thoát sớm nhiều điều kiện, checked exception, sửa nhiều biến, vòng cực nóng trên mảng primitive.
:::

::::deep[Tiêu chí chọn]
Stream cho ít biến tạm. Vòng `for` hợp khi cần `break`/`continue` phức tạp. Tiêu chí là người review đọc hiểu trong vài giây, không phải số dòng.
::::

## Bài tập

### 1. Báo cáo đơn hàng

**Đề:** từ danh sách `Order` (thêm khách `dung` có đơn `PAID` 90 với SKU `[B, B]`), (a) lấy 2 khách có doanh thu `PAID` cao nhất, hoà thì theo tên; (b) đếm mỗi SKU xuất hiện trong bao nhiêu đơn (một đơn có hai `B` chỉ tính một), kết quả sắp theo SKU.

::::deep[Lời giải Bài 1: groupingBy, sắp entry và distinct trong flatMap]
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
::::

### 2. Đếm từ và sửa code có side effect

**Đề:** đoạn code cũ đếm từ bằng `HashMap` bên ngoài và `forEach` (`lines.forEach(l -> ... map.merge(w, 1, Integer::sum))`). Viết lại không có side effect, không phân biệt hoa thường, bỏ dấu câu, lấy 3 từ nhiều nhất (hoà theo bảng chữ cái). Dữ liệu: `"the cat sat"`, `"The dog sat"`, `"a cat, a dog!"`.

::::deep[Lời giải Bài 2: flatMap từ dòng sang từ rồi groupingBy counting]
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

## Ghi nhớ

- [ ] Pipeline thiếu thao tác kết thúc thì không chạy; `findFirst` không đọc hết nguồn.
- [ ] Phân biệt `map`/`flatMap`, stateless/stateful, `toList()`/`Collectors.toList()`.
- [ ] Viết `groupingBy` có downstream collector, `toMap` có hàm merge.
- [ ] Boxing là chi phí chính; dùng `IntStream`/`mapToLong` khi dữ liệu lớn.
- [ ] Biết khi nào `parallel()` chậm hoặc sai; không dùng trong request handler.
- [ ] Kể được các bẫy: side effect, `peek`, dùng lại stream, `orElse` tính sớm, checked exception.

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

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
