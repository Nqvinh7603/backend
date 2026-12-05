---
title: "Lambda và Stream API: functional interface, pipeline lười, Collectors và các bẫy"
description: "Khi nào stream làm code dễ đọc hơn và khi nào làm khó đọc: pipeline lười chạy từng phần tử, vì sao side effect và parallel làm mất dữ liệu, toMap trùng key, Optional, cái giá của boxing đo bằng benchmark, Stream Gatherers (JDK 24) và cách duyệt stream do AI viết. Code chạy trên JDK 21 và JDK 25."
date: 2026-11-18
area: java-core
level: mid
access: pro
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
  M -.->|"side effect + parallel"| X["Mất dữ liệu"]
```

- Stream mô tả **kết quả cần có**; thư viện quyết định chạy lúc nào, thứ tự nào, trên thread nào.
- Không có thao tác kết thúc thì không gì chạy; `findFirst`, `limit` dừng sớm.
- Lambda trong stream phải là **hàm thuần**: ghi ra biến ngoài kèm `parallel()` là mất dữ liệu.
- `toMap` gặp key trùng ném `IllegalStateException`; `Stream.toList()` trả list không sửa được.
- Thoát sớm nhiều điều kiện, trạng thái cộng dồn, checked exception: dùng vòng `for`.

**Đọc tiếp nếu:** bạn sắp duyệt một refactor "for sang stream" do AI viết.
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

## 1. Vấn đề

AI đổi vòng `for` tính doanh thu thành stream và thêm `.parallel()` "cho nhanh". Test 50 đơn qua. Production 100.000 đơn: tổng lệch khoảng 10% mỗi lần chạy. Tuần sau `toMap` ném lỗi vì một khách có hai đơn.

## 2. Ý chính

Vòng `for` là lệnh "làm bước này rồi bước kia". **Stream** là **mô tả** kết quả. Các bước trung gian (`filter`, `map`) **lười**: chỉ khi gọi thao tác kết thúc (`collect`, `findFirst`) dữ liệu mới chảy qua, từng phần tử một. Code trong lambda giả định thứ tự hay thời điểm chạy là sai.

| Giả định quen từ vòng `for` | Trong stream |
| --- | --- |
| Mọi dòng trong thân đều chạy | `peek` có thể không chạy (`count()` bỏ qua pipeline) |
| Chạy trên một thread | `parallel()` chia cho `ForkJoinPool.commonPool()` dùng chung cả JVM |
| Ném lỗi gì cũng được | `Function.apply` không khai báo `throws`: checked exception phải bọc |
| Key trùng thì ghi đè | `toMap` ném lỗi khi trùng |

### 2.1 Khi nào dùng gì?

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Stream** | lọc, biến đổi, nhóm, đếm | thoát sớm nhiều điều kiện, cộng dồn có trạng thái |
| **Vòng `for`** | `break` phức tạp, sửa nhiều biến, checked exception | chỉ là `filter` + `map` + `toList` |
| **`parallel()`** | hàng triệu phần tử, tốn CPU, batch | trong request handler, có I/O |
| **`toMap`** | key chắc duy nhất, hoặc có hàm merge | key "thường" duy nhất: dùng `groupingBy` |
| **`Optional`** | kiểu trả về "có thể không có" | field, tham số, DTO |

Tiêu chí: người review hiểu trong vài giây. Pipeline quá 4–5 bước thì tách method có tên.

### 2.2 Stream có chậm không?

Chi phí lớn là **boxing** (`Stream<Integer>` chứa object), không phải stream. Đo thô 10 triệu số: `IntStream` ~30 ms, `Stream<Long>` + `reduce` ~73 ms. Dữ liệu lớn thì dùng `mapToLong`, `IntStream`. Vài trăm phần tử có I/O thì không đáng nghĩ.

## 3. Trong Java

```java
record Order(String id, String customer, String status, long amount) {}

// Doanh thu PAID theo khách, map có thứ tự
Map<String, Long> revenue = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, TreeMap::new, summingLong(Order::amount)));
// {an=320, binh=300}

// Key có thể trùng: luôn nói rõ cách gộp
Map<String, Long> maxByCustomer = orders.stream()
    .collect(toMap(Order::customer, Order::amount, Math::max));
// {an=200, binh=300, chi=50}

List<String> bigIds = orders.stream().filter(o -> o.amount() >= 100).map(Order::id).toList();
// [o1, o3, o5]; bigIds.add(...) ném UnsupportedOperationException

String name = findById(id).map(Order::customer).orElse("none");  // orElse luôn tính đối số
```

Ngôn ngữ khác: C# LINQ, Kotlin `Sequence` cũng lười; Node.js có `Object.groupBy`. JDK 24+ có **Stream Gatherers** (`Gatherers.windowFixed`, `scan`, `mapConcurrent`) cho thao tác trung gian tự định nghĩa.

::::deep[Bẫy hay gặp: peek, dùng lại stream, checked exception, orElse]
- **Dùng lại stream** ném `IllegalStateException`. Trả về collection, không lưu `Stream` vào field.
- **`peek`**: `List.of(1, 2, 3).stream().peek(System.out::println).count()` không in gì. Đừng đặt logic nghiệp vụ trong `peek`.
- **Checked exception**: `map(Files::readString)` không biên dịch. Đừng `catch` rồi `return null`; bọc thành `UncheckedIOException` giữ cause.
- **`orElse(x)`** luôn tính `x`, kể cả khi đã có giá trị; `x` tốn kém (query DB) thì dùng `orElseGet(() -> x)`.
- **Thứ tự**: `groupingBy` mặc định trả `HashMap`; cần thứ tự thì truyền `TreeMap::new`.
- **`sorted` trên stream vô hạn** treo chương trình; đặt `limit` trước.
::::

## 4. Làm việc với AI

**Giao cho AI:** đổi vòng `for` đơn giản thành `filter`/`map`/`collect`, sinh dữ liệu test có key trùng và `null`.

**Tự kiểm:**

- [ ] Không lambda nào ghi vào list, map hay biến bên ngoài.
- [ ] Mỗi `toMap` có hàm merge, hoặc có lý do vì sao key duy nhất.
- [ ] Không `catch` trả `null` trong lambda; không logic nghiệp vụ trong `peek`.
- [ ] `parallel()` không nằm trong request handler, không bọc I/O.
- [ ] Code cũ có sửa list trả về thì không đổi sang `toList()`.

## 5. Bài tập

### Bài 1: Duyệt refactor "giữ nguyên hành vi"

AI viết, kèm mô tả "giữ nguyên hành vi, nhanh hơn nhờ parallel". Tìm lỗi, nêu test, sửa.

```java
Map<String, Long> revenue = new HashMap<>();
orders.parallelStream()
    .filter(o -> o.status().equals("PAID"))
    .forEach(o -> revenue.merge(o.customer(), o.amount(), Long::sum));
```

::::deep[Lời giải Bài 1]
Lambda ghi vào `HashMap` từ nhiều thread của `commonPool`; `HashMap` không thread-safe nên mất cập nhật. Chạy 100.000 đơn mỗi đơn 1: năm lần ra 90038, 90914, 89912, 86979 và một lần `ConcurrentModificationException`.

Test: so tổng với vòng `for` tuần tự trên 100.000 đơn, lặp 10 lần vì lỗi không xuất hiện mọi lần.

Sửa: `orders.stream().filter(...).collect(groupingBy(Order::customer, summingLong(Order::amount)))`. `groupingBy` đúng cả khi parallel, nhưng chỉ bật `parallel()` khi đã đo thấy lời.
::::

### Bài 2: Đọc sự cố

14:00, p99 mọi API từ 80 ms lên 2,5 s, CPU 20%. Endpoint `/reprice` đang nhận lô 5.000 SKU. Thread dump: 9 thread `ForkJoinPool.commonPool-worker-*` đứng ở `SocketInputStream.read`, đi qua `skus.parallelStream().map(pricingClient::fetch)`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** `commonPool` dùng chung cả JVM, chỉ có số nhân − 1 thread. `/reprice` chiếm cả 9 thread để chờ HTTP, mọi `parallelStream` khác phải xếp hàng. CPU thấp vì thread đang chờ mạng.
- **15 phút:** chặn hoặc rate limit `/reprice`, hoặc deploy bản bỏ `.parallel()`.
- **Sửa gốc:** I/O không thuộc `commonPool`. Dùng executor riêng, hoặc virtual thread kèm `Semaphore`; JDK 24+ có `Gatherers.mapConcurrent(16, pricingClient::fetch)`. Thêm timeout cho HTTP client.
::::

## Tóm tắt

- Trung gian lười; không có thao tác kết thúc thì không gì chạy.
- Lambda trong stream là hàm thuần; kết quả đi ra qua `collect`.
- `toMap` cần hàm merge khi key có thể trùng.
- `parallel()` dùng `commonPool` chung: không dùng cho I/O hay request handler.
- Có trạng thái cộng dồn hay checked exception thì vòng `for` dễ đọc hơn.

Đọc thêm: [Nested class và lambda](/posts/nested-class-va-lambda).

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
