---
title: "Lambda và Stream API: functional interface, pipeline lười, Collectors và các bẫy"
description: "Đổi vòng for tính doanh thu sang stream, thêm parallel cho nhanh, và tổng tiền lệch khoảng 10% khi lên production. Từ chuyện đó học cách stream chạy, vì sao lambda không nên ghi ra ngoài, toMap vỡ lúc nào, và khi nào vòng for vẫn dễ đọc hơn."
date: 2026-11-18
area: java-core
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [stream-api, lambda, functional-interface, collectors, optional, parallel-stream]
---

:::summary
Stream chỉ mô tả bạn muốn gì, tới khi có người lấy kết quả thì dữ liệu mới chạy qua, từng phần tử một. Lambda bên trong nên chỉ nhận vào và trả ra, đừng ghi vào biến ở ngoài. `parallel()` dùng chung một pool cho cả JVM nên không hợp với request handler hay việc chờ mạng.
:::

::::sheet
### Functional interface có đúng một abstract method
Lambda và method reference như `String::length` là cách viết gọn một instance của **functional interface**.

| Interface | Chữ ký | Dùng cho |
| --- | --- | --- |
| `Function<T, R>` | `R apply(T)` | `map` |
| `Predicate<T>` | `boolean test(T)` | `filter` |
| `Consumer<T>` | `void accept(T)` | `forEach` |
| `Supplier<T>` | `T get()` | `orElseGet`, factory |

### Stream lazy và dừng sớm với findFirst
Thao tác trung gian chỉ ghi lại việc cần làm, tới **thao tác kết thúc** stream mới chạy. Mỗi phần tử đi hết cả chuỗi rồi mới tới phần tử sau, nên `findFirst` dừng được sớm.

```mermaid
flowchart TD
  S["Nguồn: a, bb, ccc, dddd"] --> F["filter: a bị loại, bb qua"]
  F --> M["map: BB"]
  M --> T["findFirst: dừng ngay"]
  T -.-> X["ccc, dddd không bao giờ được đọc"]
```

### Collectors groupingBy và toMap
`groupingBy` chia phần tử theo key và nhận thêm một collector để gộp từng nhóm. `toMap` ném `IllegalStateException` khi key trùng, nên hãy truyền thêm **hàm merge**.

```java
// doanh thu theo khách, map có thứ tự
orders.stream().collect(groupingBy(
    Order::customer, TreeMap::new,
    summingLong(Order::amount)));
// key trùng: giữ đơn lớn nhất
orders.stream().collect(toMap(
    Order::customer, Order::amount, Math::max));
```

### Optional chỉ nên làm kiểu trả về
Method trả về `Optional` khi có thể không có kết quả. Đừng dùng nó làm field, tham số hay phần tử collection.

- `orElse(x)` luôn tính `x`, còn `orElseGet` chỉ tính khi rỗng
- Dùng `orElseThrow(...)` khi thiếu kết quả là lỗi nghiệp vụ
- `isPresent()` rồi `get()` chỉ là null-check viết dài hơn
- Trả về collection rỗng thay cho `Optional<List<T>>`

### Boxing làm stream số chạy chậm
`Stream<Integer>` chứa object nên mỗi phép tính có thể tạo object mới, còn `IntStream` tính thẳng trên primitive. Bảng này đo sơ bộ 10 triệu số trên JDK 21.

| Cách viết | Median |
| --- | --- |
| Vòng `for` trên `int[]` | ~21 ms |
| `IntStream` | ~30 ms |
| `Stream<Long>` + `reduce` | ~73 ms |
| `IntStream` parallel, 10 nhân | ~6 ms |

### Parallel stream dùng chung commonPool
`parallel()` chạy trên `ForkJoinPool.commonPool()` chung của cả JVM. Nó chỉ có lợi khi dữ liệu lớn, việc tốn CPU, không có I/O và lambda không có **side effect**.

```java
List<Integer> unsafe = new ArrayList<>();
IntStream.range(0, 100_000).parallel()
    .forEach(unsafe::add); // size = 21630
List<Integer> safe = IntStream.range(0, 100_000)
    .parallel().boxed().toList(); // 100000
```

### Ghi nhớ
- Không có thao tác kết thúc thì stream không chạy.
- `Stream.toList()` trả về list không sửa được.
- Stream vô hạn phải có `limit` trước `sorted`.
- Stream chỉ dùng được một lần.
### Điểm phỏng vấn
- `map` khác `flatMap`? → `flatMap` biến mỗi phần tử thành stream rồi trải phẳng.
- Stream có chậm hơn `for` không? → Chậm hơn một chút, boxing mới gây chênh lệch lớn.
- Khi nào không dùng parallel? → Trong request handler, khi có I/O hoặc nguồn khó chia đều.
### Lỗi thường gặp
- Đặt logic nghiệp vụ trong `peek`, trong khi `count()` có thể bỏ qua cả pipeline.
- Bắt checked exception trong lambda rồi `return null`, làm mất thông tin lỗi.
- Dùng `toMap` không có hàm merge, tới production mới lỗi vì trùng key.
::::

Hàm tính doanh thu theo khách là một vòng `for` chạy đúng cả năm nay. Ai đó nhờ AI viết lại cho gọn:

```java
Map<String, Long> revenue = new HashMap<>();
orders.parallelStream()
    .filter(o -> o.status().equals("PAID"))
    .forEach(o -> revenue.merge(o.customer(), o.amount(), Long::sum));
```

Test với 50 đơn thì qua. Production có 100.000 đơn, tổng hụt khoảng 10%, mỗi lần chạy hụt một số khác nhau và không có exception nào.

## Dùng groupingBy thay cho forEach ghi vào HashMap

**Khai báo kết quả mình muốn rồi để `collect` gom, đừng cho lambda ghi vào biến ở ngoài.**

Bản lỗi cho nhiều thread cùng ghi vào một `HashMap`. `HashMap` không an toàn khi ghi như vậy, nên có những lần cộng đè lên nhau và bị mất.

```java
record Order(String id, String customer, String status, long amount) {}

// Doanh thu PAID theo khách, map có thứ tự
Map<String, Long> revenue = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, TreeMap::new, summingLong(Order::amount)));
// {an=320, binh=300}
```

- Mỗi lambda nhận một đơn và trả ra một giá trị, cùng một đơn luôn ra cùng kết quả. Hàm như vậy gọi là hàm thuần (pure function).
- `o -> o.status()...` và `Order::customer` là hai cách viết gọn một object có đúng một method: `filter` cần `Predicate`, `groupingBy` cần `Function`.
- `TreeMap::new` giữ map có thứ tự. Bỏ đi thì nhận `HashMap`, không đoán được thứ tự in ra.

## Stream là lazy, chỉ chạy khi có thao tác kết thúc

**`filter` và `map` chỉ ghi lại việc cần làm. Tới thao tác kết thúc như `collect` hay `findFirst`, stream mới xử lý dữ liệu.**

Từng đơn đi hết cả chuỗi rồi mới tới đơn sau, nên `findFirst` thấy đơn đầu tiên khớp là dừng, không đọc hết 100.000 đơn.

Đừng đoán lambda có chạy hay không. `List.of(1, 2, 3).stream().peek(System.out::println).count()` không in gì, vì Java biết sẵn list có 3 phần tử nên bỏ qua cả chuỗi. Chỉ dùng `peek` để in giá trị lúc gỡ lỗi, đừng gửi email trong đó.

## toMap ném lỗi Duplicate key khi trùng key

**`toMap` hai tham số ném exception khi key trùng. Chưa chắc key là duy nhất thì truyền thêm hàm gộp.**

Khách `an` có hai đơn, và `toMap` ném `Duplicate key an`.

```java
// Key có thể trùng: nói rõ cách gộp
Map<String, Long> maxByCustomer = orders.stream()
    .collect(toMap(Order::customer, Order::amount, Math::max));
// {an=200, binh=300, chi=50}
```

| Key | Cách viết |
| --- | --- |
| Chắc chắn không trùng, như khoá chính | `toMap` hai tham số |
| "Thường thì không trùng" | Thêm hàm gộp, hoặc đổi sang `groupingBy` |

Đổi code cũ sang stream còn hay gặp một lỗi nữa: `toList()` trả về list không sửa được, gọi `add` vào đó sẽ gặp `UnsupportedOperationException`.

## Parallel stream dùng chung ForkJoinPool.commonPool

**`parallel()` dùng một pool chung cho cả JVM, nên một chỗ giữ thread để chờ mạng thì mọi chỗ khác phải chờ theo.**

Pool có số thread bằng số nhân trừ một. Chỉ bật khi đủ ba điều, và đừng bật trong request handler:

- Có hàng triệu phần tử.
- Việc thuần tính toán.
- Đã đo và thấy nhanh hơn thật.

Stream chậm thì xem kiểu số trước. `Stream<Long>` bọc mỗi số thành một object (boxing), nên đổi sang `mapToLong` thường có lợi hơn thêm `parallel()`. Vài trăm phần tử thì chênh lệch không đáng kể.

| 10 triệu số trên JDK 21, đo sơ bộ | Thời gian |
| --- | --- |
| `IntStream` | khoảng 30 ms |
| `Stream<Long>` với `reduce` | khoảng 73 ms |

## Các trường hợp nên dùng vòng for thay cho stream

**Lọc, biến đổi, nhóm, đếm thì dùng stream. Cần dừng giữa chừng, sửa nhiều biến hay ném checked exception thì dùng `for`.**

`map(Files::readString)` không biên dịch vì `map` không cho ném `IOException`. Đừng `catch` rồi `return null`, vì sẽ không ai biết file nào lỗi. Dùng `for` với `throws` ở đầu hàm, hoặc bọc thành `UncheckedIOException` và giữ nguyên nhân gốc.

Chuỗi dài quá bốn, năm bước thì tách bớt thành hàm có tên.

## Bài tập

### Bài 1: Viết test chứng minh parallelStream tính sai tổng

Lấy đúng đoạn code ở đầu bài. Người viết nói "hành vi giữ nguyên, nhanh hơn nhờ parallel", và test 50 đơn đang xanh. Viết một test làm nó đỏ, và chạy lần nào cũng đỏ.

::::deep[Lời giải Bài 1]
Tạo 100.000 đơn, mỗi đơn trị giá 1, rồi so tổng với một vòng `for` thường. Một lần chạy thử cho năm kết quả: 90038, 90914, 89912, 86979, và một lần `ConcurrentModificationException`. Máy bạn sẽ ra số khác.

Đây là race condition: kết quả phụ thuộc vào lúc các thread ghi xen nhau, nên có lần lỗi không hiện. Lặp 10 lần trong cùng một test và bắt lần nào cũng phải đúng.

Sửa bằng `groupingBy` như ở trên. `groupingBy` vẫn đúng khi chạy parallel, vì mỗi thread gom vào map riêng rồi mới ghép lại. Còn có nên bật parallel hay không thì đo rồi hãy quyết.
::::

### Bài 2: parallelStream gọi HTTP làm các API khác chậm

Lúc 14:00, p99 của mọi API từ 80 ms lên 2,5 s, CPU chỉ 20%. Endpoint `/reprice` đang nhận một lô 5.000 SKU. Thread dump có 9 thread `ForkJoinPool.commonPool-worker-*` đứng ở `SocketInputStream.read`, đi qua dòng `skus.parallelStream().map(pricingClient::fetch)`. Vì sao các API khác cũng chậm, 15 phút đầu bạn làm gì, và sửa gốc ra sao?

::::deep[Lời giải Bài 2]
Máy 10 nhân nên common pool có 9 thread, và `/reprice` giữ cả 9 để chờ HTTP. API nào có dùng `parallelStream` cũng phải xếp hàng. CPU thấp vì các thread đó không tính toán gì, tất cả đang chờ mạng.

Trong 15 phút đầu, chặn hoặc giới hạn `/reprice`, hoặc deploy bản bỏ `parallelStream` ở dòng đó.

Về lâu dài, việc chờ mạng cần chỗ chạy riêng: một executor riêng, hoặc virtual thread kèm `Semaphore` để không gửi cùng lúc 5.000 lời gọi tới service giá. Từ JDK 24 có `Gatherers.mapConcurrent(16, pricingClient::fetch)` làm việc này ngay trong stream. Đặt thêm timeout cho HTTP client.
::::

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
