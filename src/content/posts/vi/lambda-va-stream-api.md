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

Stream API xuất hiện trong gần như mọi service Java, và cũng là chỗ sinh ra nhiều bug khó thấy: `toMap` nổ vì trùng key, `parallelStream` làm hỏng danh sách, `peek` không chạy. Đọc xong, bạn đọc được một pipeline như JVM chạy nó, chọn đúng collector, và biết khi nào vòng `for` tốt hơn. Phần cơ bản về lambda (`this`, effectively final, so với anonymous class) đã có ở [Nested class và lambda](/posts/nested-class-va-lambda), bài này không lặp lại.

:::summary
- Functional interface = interface có đúng **một** abstract method; lambda và method reference chỉ là cách viết gọn một instance của nó.
- Pipeline = nguồn → thao tác trung gian (lười, trả về stream) → **một** thao tác kết thúc (chạy cả pipeline). Không có thao tác kết thúc thì không có gì chạy.
- Phần tử đi **từng cái một** qua cả chuỗi, nên `findFirst`, `anyMatch`, `limit` dừng sớm được (short-circuit).
- `Stream.toList()` trả list **không sửa được**; `Collectors.toList()` hiện trả `ArrayList` nhưng không được đặc tả.
- `toMap` gặp key trùng thì ném `IllegalStateException`; luôn cân nhắc tham số merge thứ ba.
- Bẫy số 1: side effect trong lambda (ghi vào list ngoài, đếm bằng biến ngoài), đặc biệt với `parallel()`: mình đo 100.000 phần tử còn lại 21.630.
- Boxing tốn thật: `Stream<Long>` + `reduce` chậm hơn `IntStream` khoảng 2,4 lần trong benchmark thô của mình.

**Hình dung:** stream như dây chuyền nhà máy: lắp xong băng chuyền (trung gian) chưa có gì chạy; bấm nút ở cuối (thao tác kết thúc) thì từng sản phẩm mới đi qua lần lượt các trạm.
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
- Dùng `toMap` không có hàm merge, test qua, production nổ khi trùng key.
::::

## 1. Functional interface: hợp đồng một method

**Ý chính:** functional interface là interface có đúng một abstract method (có thể thêm `default` và `static` tuỳ ý). Bất kỳ lambda nào khớp chữ ký của method đó đều là một instance hợp lệ.

`@FunctionalInterface` không bắt buộc nhưng nên ghi: compiler chặn ai đó thêm abstract method thứ hai. `java.util.function` có sẵn đủ cho hầu hết trường hợp:

| Interface | Chữ ký | Dùng khi |
| --- | --- | --- |
| `Function<T, R>` | `R apply(T)` | Biến đổi (`map`) |
| `Predicate<T>` | `boolean test(T)` | Lọc (`filter`), có `and`, `or`, `negate`, `Predicate.not` |
| `Consumer<T>` | `void accept(T)` | Làm gì đó với giá trị (`forEach`) |
| `Supplier<T>` | `T get()` | Tạo giá trị lười (`orElseGet`, factory) |
| `UnaryOperator<T>` / `BinaryOperator<T>` | `T apply(T)` / `T apply(T, T)` | Cùng kiểu vào ra; `reduce` dùng `BinaryOperator` |
| `BiFunction<T, U, R>` | `R apply(T, U)` | Hai tham số, như hàm merge của `Map.merge` |
| `IntFunction`, `ToLongFunction`, `IntPredicate`… | bản primitive | Tránh boxing (xem mục 6) |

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

## 2. Lambda và method reference

**Ý chính:** lambda không phải anonymous class viết ngắn: `this` trỏ về class bao quanh, chỉ capture được biến cục bộ effectively final (bản sao giá trị). Khi lambda chỉ gọi một method có sẵn, method reference đọc rõ hơn.

Chi tiết về `this` và capture ở [bài nested class và lambda](/posts/nested-class-va-lambda). Hệ quả cho stream: lambda nên là **hàm thuần** (pure function: kết quả chỉ phụ thuộc đầu vào, không đổi state bên ngoài).

Bốn loại method reference:

| Loại | Ví dụ | Tương đương lambda |
| --- | --- | --- |
| Static method | `Integer::parseInt` | `s -> Integer.parseInt(s)` |
| Instance method của object cụ thể (bound) | `prefix::concat` | `s -> prefix.concat(s)` |
| Instance method của tham số đầu (unbound) | `String::length` | `s -> s.length()` |
| Constructor | `ArrayList::new` | `() -> new ArrayList<>()` |

:::pitfall[Bound method reference đánh giá object ngay lúc tạo, lambda thì lúc gọi]{level=mid}
`config.prefix()::concat` gọi `config.prefix()` **một lần** khi tạo reference; trả `null` là `NullPointerException` ngay dòng đó (mình đã chạy thử). Lambda `s -> config.prefix().concat(s)` gọi lại mỗi lần chạy. Hai cách khác nhau khi object nguồn có thể đổi hoặc `null`.
:::

## 3. Stream pipeline: nguồn, trung gian, kết thúc

**Ý chính:** thao tác trung gian chỉ **mô tả** việc cần làm và trả về stream mới; thao tác kết thúc mới kéo dữ liệu qua. Mỗi phần tử đi dọc cả chuỗi trước khi phần tử sau bắt đầu, nên thao tác short-circuit dừng được sớm.

Chạy thử với log trong từng bước:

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

`"ccc"` và `"dddd"` không bao giờ được đọc. Lười cho phép gộp các bước vào một lần duyệt, dừng sớm, và dùng nguồn vô hạn (`Stream.iterate`) miễn có `limit` hoặc `takeWhile`.

| Nhóm | Ví dụ | Ghi chú |
| --- | --- | --- |
| Trung gian stateless | `filter`, `map`, `flatMap`, `peek` | Xử lý từng phần tử độc lập |
| Trung gian stateful | `sorted`, `distinct`, `limit`, `skip` | Phải nhớ phần tử đã thấy; `sorted` đọc **hết** nguồn mới trả phần tử đầu |
| Kết thúc short-circuit | `findFirst`, `findAny`, `anyMatch`, `allMatch`, `noneMatch` | Dừng khi đủ câu trả lời |
| Kết thúc thường | `collect`, `reduce`, `count`, `forEach`, `toList` | Duyệt hết |

:::pitfall[`sorted` hoặc `distinct` trên stream vô hạn treo chương trình]{level=mid}
`Stream.iterate(1, x -> x + 1).sorted().limit(5)` không bao giờ xong: `sorted` phải đọc hết nguồn vô hạn. Đặt `limit` **trước**, hoặc dùng `Stream.iterate(seed, hasNext, next)` có điều kiện dừng.
:::

## 4. Các thao tác hay dùng

**Ý chính:** `map` biến một phần tử thành một phần tử; `flatMap` biến một phần tử thành **một stream** rồi trải phẳng. `reduce` gộp về một giá trị bất biến; `collect` gộp vào một container (list, map, chuỗi).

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

`reduce(identity, op)` cần `op` **kết hợp** (associative: `(a op b) op c == a op (b op c)`) và `identity` thật sự trung tính, nếu không bản parallel cho kết quả sai. Cộng, nhân, `max` là kết hợp; trừ thì không.

### 4.1. Collectors: groupingBy, partitioningBy, toMap, joining

**Ý chính:** `groupingBy` chia theo một key thành `Map<K, List<V>>`, và nhận thêm một "downstream collector" để gộp từng nhóm. `toMap` cho mỗi key đúng một giá trị, nên phải nói rõ làm gì khi key trùng.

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

:::pitfall[`toMap` trùng key chỉ nổ khi dữ liệu thật có trùng]{level=mid}
Test với mỗi khách một đơn thì chạy tốt; production gặp khách có hai đơn là `IllegalStateException`. Mỗi lần viết `toMap`, hỏi: key có chắc duy nhất không? Nếu không, truyền hàm merge (`Math::max`, `Long::sum`) hoặc dùng `groupingBy`. `toMap` cũng ném `NullPointerException` nếu **value** là `null` (vì dùng `Map.merge`).
:::

:::tradeoff[`Stream.toList()` hay `Collectors.toList()`]{level=mid}
- **`Stream.toList()`** (Java 16): ngắn, trả list không sửa được (`add` ném `UnsupportedOperationException`), **cho phép** phần tử `null`. Mặc định cho kết quả chỉ đọc.
- **`Collectors.toList()`**: hiện trả `ArrayList` sửa được, nhưng Javadoc không hứa kiểu, độ mutable hay thread-safety. Muốn sửa được thì viết rõ `toCollection(ArrayList::new)`.
- **`Collectors.toUnmodifiableList()`** (Java 10): không sửa được và **từ chối** `null` (ném `NullPointerException`).
:::

## 5. Optional dùng đúng cách

**Ý chính:** `Optional` là kiểu **trả về** để nói "có thể không có kết quả". Không dùng làm field, tham số method hay phần tử collection, và không gọi `get()` khi chưa chắc có giá trị.

```java
String customer = orders.stream()
    .filter(o -> o.amount() > 250).findFirst()
    .map(Order::customer)
    .orElse("none");                                    // binh
```

- `orElse(x)` **luôn** tính `x`, kể cả khi đã có giá trị; `orElseGet(() -> x)` chỉ tính khi rỗng. Mình chạy `Optional.of("cached").orElse(expensive())` và `expensive()` vẫn được gọi. Với giá trị tốn kém (query DB, tạo object lớn) dùng `orElseGet`.
- Không có giá trị là lỗi nghiệp vụ thì `orElseThrow(() -> new OrderNotFoundException(id))`.
- `isPresent()` + `get()` chỉ là `if (x != null)` dài hơn; dùng `map`, `filter`, `ifPresentOrElse`. Collection rỗng tốt hơn `Optional<List<T>>`.

:::til[Spring Data trả `Optional` từ `findById`, nhưng không nên đưa `Optional` vào JPA entity hay DTO]{level=junior}
`Optional` không `Serializable` và được thiết kế cho kiểu trả về (theo Brian Goetz, người thiết kế API). Field `Optional` trong entity hay DTO làm JPA và Jackson khó xử lý; để field nullable, trả `Optional` từ getter nếu cần.
:::

## 6. Primitive stream và cái giá của boxing

**Ý chính:** `Stream<Integer>` chứa object `Integer`; mỗi phép tính có thể tạo object mới (boxing) và đọc qua con trỏ. `IntStream`, `LongStream`, `DoubleStream` làm việc trực tiếp trên primitive và có sẵn `sum`, `average`, `summaryStatistics`.

Mình đo tổng bình phương các số chẵn trên 10 triệu số, JDK 21, Apple M4 10 nhân, median của 15 lần sau 15 lần warm-up. **Đây là đo thô bằng `System.nanoTime`, không phải JMH**, chỉ để thấy bậc độ lớn:

| Cách viết | Median (ms) |
| --- | --- |
| Vòng `for` trên `int[]` | ~21 |
| `IntStream` trên `int[]` | ~30 |
| Vòng `for` trên `List<Integer>` | ~28–34 |
| `Stream<Integer>` + `mapToLong` + `sum` | ~28–32 |
| `Stream<Integer>` → `map` ra `Long` + `reduce(0L, Long::sum)` | ~73 |
| `IntStream` parallel (10 nhân) | ~6 |

Vòng `for` nhanh hơn stream cỡ 1,5 lần ở vòng lặp cực nóng; chênh lớn nhất đến từ **boxing** (73 so với 30). Với vài trăm phần tử có I/O, khác biệt này không đáng kể so với một query DB. Chọn theo độ dễ đọc; dùng `mapToLong`/`IntStream` khi dữ liệu lớn.

::::deep[Code benchmark và cách đọc kết quả cho đúng]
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

**Ý chính:** `parallel()` chia nguồn thành nhiều phần, chạy trên `ForkJoinPool.commonPool()` (mặc định số luồng = số nhân - 1) rồi gộp lại. Chỉ lời khi dữ liệu lớn, việc mỗi phần tử tốn CPU, nguồn chia tốt, và không có side effect.

Cùng phép tính trên **1.000** phần tử, mình đo tuần tự ~0,4 µs/lần, parallel ~16 µs/lần: chi phí chia việc lớn hơn chính công việc. Với 10 triệu phần tử thì ngược lại (~6 ms so với ~30 ms).

Không dùng parallel stream khi:

- **Trong request handler của web server.** Mọi parallel stream trong JVM dùng chung `commonPool`; một request nặng chiếm hết pool làm các request khác chậm theo.
- **Có I/O hoặc blocking** (gọi HTTP, query DB) trong lambda: thread của `commonPool` bị chặn, và số thread nhỏ. Việc I/O song song nên dùng executor riêng hoặc virtual thread ([ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread)).
- **Nguồn chia kém** (`LinkedList`, `Stream.iterate`) hoặc **cần thứ tự** (`forEachOrdered`, `limit` giữ thứ tự nhưng mất phần lớn lợi ích).

:::pitfall[Ghi vào collection bên ngoài từ lambda của parallel stream làm mất dữ liệu]{level=senior}
```java
List<Integer> unsafe = new ArrayList<>();
IntStream.range(0, 100_000).parallel().forEach(unsafe::add);
// lần chạy của mình: size = 21630, có lần khác ném ArrayIndexOutOfBoundsException
List<Integer> safe = IntStream.range(0, 100_000).parallel().boxed().toList();   // 100000
```
`ArrayList` không thread-safe, và không có cảnh báo nào. Cách đúng là để stream tự gộp (`toList`, `collect`), không phải `Collections.synchronizedList` (đúng nhưng mất lợi ích song song). Side effect ở stream tuần tự cũng sẽ hỏng khi ai đó thêm `.parallel()`. Liên quan: [race condition](/posts/race-condition-volatile-deadlock).
:::

## 8. Những bẫy khác hay gặp

**Ý chính:** stream chỉ dùng được một lần, `peek` không đảm bảo chạy, và lambda không ném được checked exception. Cả ba đều biên dịch được và chỉ lộ ra lúc chạy hoặc làm code xấu đi.

- **Dùng lại stream**: gọi thao tác kết thúc lần hai ném `IllegalStateException: stream has already been operated upon or closed`. Đừng lưu `Stream` vào field hay trả về để gọi nhiều lần; trả về collection, hoặc `Supplier<Stream<T>>` nếu thật sự cần.
- **Thứ tự**: `groupingBy` mặc định trả `HashMap`, thứ tự không xác định; cần thứ tự thì truyền `TreeMap::new`.

:::pitfall[`peek` không phải chỗ đặt logic: có thể không chạy]{level=mid}
`List.of(1, 2, 3).stream().peek(System.out::println).count()` in ra **không gì cả** trên JDK 21 và trả 3: từ Java 9, `count()` biết kích thước nguồn nên bỏ qua cả pipeline. Thêm `filter` thì `peek` lại chạy. Javadoc nói `peek` "chủ yếu để debug". Đừng dùng nó để ghi log nghiệp vụ, gửi event hay sửa object.
:::

:::pitfall[Checked exception trong lambda: đừng nuốt im lặng]{level=mid}
`Function.apply` không khai báo `throws`, nên `map(Files::readString)` không biên dịch. Cách hay thấy là `catch` rồi `return null`, làm lỗi biến mất. Tốt hơn: bọc thành `UncheckedIOException` giữ nguyên cause, hoặc trả `Stream.empty()` qua `flatMap` nếu nghiệp vụ cho bỏ phần tử lỗi. Chi tiết về checked và unchecked ở [bài exception](/posts/exception-trong-java).
:::

::::deep[Helper bọc checked exception và lọc phần tử lỗi bằng flatMap]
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
- **Stream**: biến đổi và gộp dữ liệu (lọc, nhóm, đếm, nối chuỗi) đọc như mô tả kết quả; ít biến tạm; đổi sang song song dễ.
- **Vòng `for`**: cần `break`/`continue` phức tạp, thoát sớm theo nhiều điều kiện, ném checked exception, sửa nhiều biến cùng lúc, hoặc vòng lặp cực nóng trên mảng primitive.
- Tiêu chí là người review đọc hiểu trong vài giây, không phải số dòng.
:::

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

- Giải thích được vì sao pipeline không có thao tác kết thúc thì không chạy, và vì sao `findFirst` không đọc hết nguồn.
- Phân biệt được `map` và `flatMap`, stateless và stateful, `toList()` và `Collectors.toList()`.
- Viết được `groupingBy` có downstream collector, và `toMap` có hàm merge cùng lý do cần nó.
- Biết khi nào `parallel()` làm chậm hoặc làm sai, và vì sao không dùng trong request handler.
- Kể được ít nhất bốn bẫy: side effect, `peek`, dùng lại stream, `orElse` tính sớm, checked exception.

## Câu hỏi phỏng vấn

### Junior

:::interview[`map` và `flatMap` khác nhau thế nào?]{level=junior}
**`map` biến mỗi phần tử thành đúng một phần tử; `flatMap` biến mỗi phần tử thành một stream (0, 1 hay nhiều phần tử) rồi trải phẳng các stream đó thành một.**

Ví dụ: `orders.map(Order::skus)` cho `Stream<List<String>>`, còn `orders.flatMap(o -> o.skus().stream())` cho `Stream<String>`. `flatMap` cũng dùng để lọc kết hợp biến đổi: trả `Stream.empty()` cho phần tử muốn bỏ. Với `Optional`, `flatMap` tránh `Optional<Optional<T>>`.
:::

:::interview[Thao tác trung gian và thao tác kết thúc khác nhau ra sao?]{level=junior}
**Thao tác trung gian (`filter`, `map`, `sorted`) trả về stream mới và lười, chưa chạy gì; thao tác kết thúc (`collect`, `count`, `findFirst`) tạo kết quả và kích hoạt cả pipeline.**

Mỗi stream chỉ có một thao tác kết thúc; gọi thêm ném `IllegalStateException`. Thao tác trung gian chia thành stateless và stateful (`sorted`, `distinct`).
:::

:::interview[Functional interface là gì? Kể các interface có sẵn hay dùng.]{level=junior}
**Interface có đúng một abstract method; lambda và method reference là cách viết gọn một instance của nó, nên lambda chỉ dùng được ở chỗ mong đợi một functional interface.**

`Function<T, R>` biến đổi (`map`), `Predicate<T>` trả boolean (`filter`), `Supplier<T>` tạo giá trị không cần đầu vào (`orElseGet`), `Consumer<T>` nhận giá trị và không trả gì (`forEach`), `UnaryOperator<T>` vào ra cùng kiểu (`replaceAll`). Method `default`, `static` và method trùng với `Object` (như `equals`) không tính. `@FunctionalInterface` không bắt buộc nhưng giúp compiler báo lỗi khi ai đó thêm abstract method thứ hai. Cùng một lambda có thể thành `Runnable` hay `Supplier` tuỳ kiểu đích (target typing).
:::

:::interview[Có mấy loại method reference? Khi nào nên dùng thay cho lambda?]{level=junior}
**Bốn loại: static method (`Integer::parseInt`), method của một object cụ thể (`System.out::println`), method của chính tham số (`String::length`), và constructor (`ArrayList::new`).**

Dùng khi lambda chỉ chuyển tham số sang đúng một method có sẵn: `map(User::email)` dễ đọc hơn `map(u -> u.email())`. Giữ lambda khi có thêm logic, khi cần đổi thứ tự tham số, hoặc khi reference mơ hồ vì method có nhiều overload. Nhớ là bound reference như `config.prefix()::concat` tính `config.prefix()` ngay lúc tạo, còn lambda tính lại mỗi lần gọi.
:::

### Mid

:::interview[Vì sao stream lười? Lợi ích cụ thể là gì?]{level=mid}
**Vì lười cho phép gộp mọi bước vào một lần duyệt, dừng sớm khi đủ kết quả, và xử lý được nguồn vô hạn.**

Mỗi phần tử đi dọc cả chuỗi `filter` → `map` trước khi phần tử sau bắt đầu, nên không có list trung gian nào được tạo. `findFirst` sau `filter` dừng ngay khi gặp phần tử khớp đầu tiên. Ngoại lệ là thao tác stateful như `sorted`: nó buộc phải đọc hết nguồn.
:::

:::interview[`Collectors.toMap` gặp key trùng thì sao? Xử lý thế nào?]{level=mid}
**Ném `IllegalStateException: Duplicate key ...`. Truyền tham số thứ ba là hàm merge, hoặc dùng `groupingBy` nếu thật sự muốn giữ mọi giá trị.**

Ví dụ `toMap(Order::customer, Order::amount, Math::max)` giữ đơn lớn nhất mỗi khách; `Long::sum` cộng dồn; `(a, b) -> a` giữ bản đầu. Tham số thứ tư chọn loại map (`LinkedHashMap::new` để giữ thứ tự). Thêm nữa, value `null` cũng làm `toMap` ném `NullPointerException`.
:::

:::interview[`Stream.toList()` khác `collect(Collectors.toList())` thế nào? Thay hàng loạt có an toàn không?]{level=mid}
**`Stream.toList()` trả list không sửa được; `Collectors.toList()` hiện trả `ArrayList` sửa được (dù không được đặc tả). Thay hàng loạt không an toàn nếu có chỗ gọi `add`/`remove` trên kết quả.**

Lỗi sẽ là `UnsupportedOperationException` lúc chạy, không phải lúc biên dịch. `toList()` vẫn nhận `null`, còn `toUnmodifiableList()` thì không. Khi migrate, tìm chỗ sửa kết quả hoặc dùng `toCollection(ArrayList::new)` cho chỗ cần mutable.
:::

:::interview[Dùng `Optional` thế nào cho đúng? `orElse` khác `orElseGet` ra sao? Vì sao không dùng làm field hay tham số?]{level=mid}
**`Optional` là kiểu trả về để nói "có thể không có kết quả"; `orElse(x)` luôn tính `x`, `orElseGet(supplier)` chỉ tính khi rỗng.**

- `findUser(id).orElse(createGuest())` vẫn gọi `createGuest()` kể cả khi tìm thấy user; giá trị tốn kém hoặc có side effect thì dùng `orElseGet`. Rỗng là lỗi thì `orElseThrow(...)`.
- Field: `Optional` không `Serializable`, thêm một object cho mỗi field, JPA và Jackson xử lý vụng; để field nullable, trả `Optional` từ getter nếu cần.
- Tham số: người gọi vẫn truyền `null` được, nên method phải kiểm cả `null` lẫn rỗng; dùng overload hoặc tham số nullable có ghi rõ.
- Không trả `Optional<List<T>>`, trả list rỗng. `isPresent()` + `get()` chỉ là `!= null` viết dài hơn; dùng `map`, `filter`, `ifPresentOrElse`.
:::

:::interview[`reduce` và `collect` khác nhau thế nào? Stream khác Collection ra sao, dùng lại được không? `findFirst` hay `findAny`?]{level=mid}
**`reduce` gộp thành một giá trị mới bằng phép kết hợp bất biến (tổng, max); `collect` đổ phần tử vào một container mutable (list, map, `StringBuilder`).**

- Dùng `reduce` để nối chuỗi hay thêm vào list là tạo object mới mỗi bước (nối chuỗi thành O(n²)) hoặc sai khi parallel; việc đó là của `collect` và `joining`.
- Collection chứa dữ liệu, duyệt bao nhiêu lần cũng được. Stream là pipeline tính lười trên một nguồn và chỉ dùng **một lần**: gọi thao tác kết thúc lần hai ném `IllegalStateException: stream has already been operated upon or closed`. Cần lại thì tạo stream mới, ví dụ qua `Supplier<Stream<T>>`.
- `findFirst` giữ thứ tự gặp (encounter order); `findAny` trả phần tử nào cũng được, nhanh hơn trên parallel stream vì không phải chờ phần đầu. Stream tuần tự thường trả như nhau, nhưng đừng dựa vào điều đó.
:::

### Senior

:::interview[Khi nào bạn dùng parallel stream ở backend, và khi nào thì không?]{level=senior}
**Hầu như không dùng trong đường xử lý request. Chỉ cân nhắc cho batch CPU-bound trên dữ liệu lớn, nguồn chia tốt, không side effect, và sau khi đo.**

Mọi parallel stream dùng chung `ForkJoinPool.commonPool()`, nên một request nặng làm chậm request khác, còn I/O trong lambda chặn số ít thread của pool. Với 1.000 phần tử mình đo parallel chậm hơn khoảng 40 lần do chi phí chia việc. Việc I/O song song dùng executor có giới hạn hoặc virtual thread; batch lớn thì thường tốt hơn là chia ở tầng job (nhiều worker, nhiều partition).
:::

:::interview[Stream có chậm hơn vòng `for` không? Bạn trả lời team thế nào khi họ muốn cấm stream vì hiệu năng?]{level=senior}
**Có chậm hơn một chút ở vòng lặp cực nóng (khoảng 1,5 lần trong đo thô của mình), nhưng boxing mới là thứ tốn chính (khoảng 2,4 lần). Ở code backend thường, chênh lệch này nhỏ hơn nhiều so với một lần gọi DB, nên không đáng cấm.**

Mình sẽ đề nghị: dùng stream theo mặc định vì dễ đọc; dùng `IntStream`/`mapToLong` khi xử lý số lượng lớn; chỉ tối ưu sang vòng `for` khi profiler (async-profiler, JFR) chỉ ra đúng chỗ đó nóng, và chứng minh bằng JMH chứ không bằng `System.nanoTime`.
:::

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
