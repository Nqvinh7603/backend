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

Hàm tính doanh thu theo khách là một vòng `for` mười dòng, chạy đúng cả năm nay. Ai đó nhờ AI viết lại cho gọn và nhận được bản này:

```java
Map<String, Long> revenue = new HashMap<>();
orders.parallelStream()
    .filter(o -> o.status().equals("PAID"))
    .forEach(o -> revenue.merge(o.customer(), o.amount(), Long::sum));
```

Test với 50 đơn thì qua. Production có 100.000 đơn, tổng hụt khoảng 10%, và mỗi lần chạy hụt một số khác nhau. Không có exception nào để lần theo.

Đoạn code trông giống stream nhưng vẫn nghĩ theo kiểu vòng `for`: có một cái map ở ngoài, đi qua từng đơn thì cộng vào. Vòng `for` chạy trên một thread nên cộng vậy được. `parallelStream` chia đơn cho nhiều thread, cùng ghi vào một `HashMap` không được làm ra cho việc đó, và những lần cộng đè lên nhau thì mất.

## Để stream tự gom kết quả

Cách viết hợp với stream là nói mình muốn kết quả gì rồi để nó gom:

```java
record Order(String id, String customer, String status, long amount) {}

// Doanh thu PAID theo khách, map có thứ tự
Map<String, Long> revenue = orders.stream()
    .filter(o -> o.status().equals("PAID"))
    .collect(groupingBy(Order::customer, TreeMap::new, summingLong(Order::amount)));
// {an=320, binh=300}
```

Không còn biến nào ở ngoài. Mỗi lambda nhận một đơn, trả ra một giá trị, ai gọi lúc nào cũng ra như nhau. Người ta gọi đó là hàm thuần (pure function). `o -> o.status()...` và `Order::customer` thật ra là hai cách viết gọn một object có đúng một method: `filter` cần một `Predicate`, còn `groupingBy` cần một `Function`.

`TreeMap::new` ở giữa là để map có thứ tự. Bỏ nó đi thì bạn nhận `HashMap`, thứ tự in ra không nói trước được.

## Chưa lấy kết quả thì chưa có gì chạy

`filter` và `map` chỉ ghi lại việc cần làm. Phải có một thao tác kết thúc như `collect`, `toList` hay `findFirst` thì dữ liệu mới chảy qua, và từng đơn đi hết cả chuỗi rồi mới tới đơn sau. Nhờ vậy `findFirst` thấy đơn đầu tiên khớp là dừng, không cần đọc hết 100.000 đơn.

Hệ quả là đừng đoán một lambda chạy lúc nào, hay có chạy không. Dòng `List.of(1, 2, 3).stream().peek(System.out::println).count()` không in ra số nào, vì Java biết sẵn list có 3 phần tử nên bỏ qua cả chuỗi. `peek` chỉ nên dùng để nhìn lúc gỡ lỗi, đặt việc gửi email vào đó là có ngày email không đi.

## Khách có hai đơn

Tuần sau tới lượt một đoạn khác vỡ: `toMap` ném `Duplicate key an`. Lúc viết, ai cũng nghĩ mỗi khách một đơn. Gặp key trùng, `map.put` sẽ lặng lẽ ghi đè, còn `toMap` thì từ chối đoán hộ bạn.

```java
// Key có thể trùng: nói rõ cách gộp
Map<String, Long> maxByCustomer = orders.stream()
    .collect(toMap(Order::customer, Order::amount, Math::max));
// {an=200, binh=300, chi=50}
```

Đọc code thấy `toMap` có hai tham số thì mình hỏi ngay vì sao key không thể trùng. Khoá chính của bảng thì được. Câu trả lời là "thường thì không trùng" thì thêm hàm gộp, hoặc đổi sang `groupingBy`.

Đổi code cũ sang stream còn một chỗ hay vấp: `toList()` trả về list không sửa được. Phía sau có ai `add` thêm vào list đó thì sẽ gặp `UnsupportedOperationException`.

## parallel chạy nhờ pool của người khác

`parallel()` đẩy việc vào `ForkJoinPool.commonPool()`, một pool dùng chung cho cả JVM, số thread bằng số nhân trừ một. Một request dùng nó để chờ mạng thì mọi chỗ khác cũng dùng nó phải đứng đợi.

Mình chỉ bật khi có đủ ba điều: hàng triệu phần tử, việc thuần tính toán, và đã đo thấy nhanh hơn thật. Job đêm thì có lúc đáng, còn trong request handler thì mình không bật.

Thấy stream chậm thì xem kiểu số trước. Đo thô 10 triệu số trên JDK 21, `IntStream` mất khoảng 30 ms, `Stream<Long>` với `reduce` mất khoảng 73 ms, vì mỗi số bị bọc thành một object. Đổi sang `mapToLong` thường lợi hơn thêm `parallel()`. Vài trăm phần tử thì khỏi nghĩ.

## Lúc nào mình vẫn viết vòng for

Lọc, biến đổi, nhóm, đếm thì stream đọc nhanh hơn. Mình quay về `for` khi cần dừng giữa chừng theo vài điều kiện, khi phải cộng dồn và sửa nhiều biến một lúc, hoặc khi bên trong ném checked exception.

Trường hợp cuối hay bị chữa sai. `map(Files::readString)` không biên dịch vì `map` không cho ném `IOException`, thế là người ta `catch` rồi `return null`, và file hỏng biến mất khỏi kết quả. Vòng `for` với một `throws` ở đầu hàm rõ ràng hơn. Buộc phải ở trong stream thì bọc lại thành `UncheckedIOException` và giữ nguyên nhân gốc.

Chuỗi dài quá bốn, năm bước thì tách ra thành hàm có tên. Người đọc sau chỉ có vài giây cho mỗi đoạn.

## Bài tập

### Bài 1: Chứng minh bản parallel sai

Lấy đúng đoạn code ở đầu bài. Người viết nói "hành vi giữ nguyên, nhanh hơn nhờ parallel", và test 50 đơn đang xanh. Viết một test làm nó đỏ, và chạy lần nào cũng đỏ.

::::deep[Lời giải Bài 1]
Tạo 100.000 đơn, mỗi đơn trị giá 1, rồi so tổng với một vòng `for` thường. Một lần chạy thử cho năm kết quả: 90038, 90914, 89912, 86979, và một lần `ConcurrentModificationException`. Máy bạn sẽ ra số khác.

Lỗi do các thread chen nhau nên có lần nó không hiện. Lặp 10 lần trong cùng một test và bắt lần nào cũng phải đúng.

Sửa bằng `groupingBy` như ở trên. `groupingBy` vẫn đúng khi chạy parallel, vì mỗi thread gom vào map riêng rồi mới ghép lại. Còn có nên bật parallel hay không thì đo rồi hãy quyết.
::::

### Bài 2: Mọi API cùng chậm lúc 14:00

Lúc 14:00, p99 của mọi API từ 80 ms lên 2,5 s, CPU chỉ 20%. Endpoint `/reprice` đang nhận một lô 5.000 SKU. Thread dump có 9 thread `ForkJoinPool.commonPool-worker-*` đứng ở `SocketInputStream.read`, đi qua dòng `skus.parallelStream().map(pricingClient::fetch)`. Vì sao các API khác cũng chậm, 15 phút đầu bạn làm gì, và sửa gốc ra sao?

::::deep[Lời giải Bài 2]
Máy 10 nhân nên common pool có 9 thread, và `/reprice` giữ cả 9 để chờ HTTP. API nào có dùng `parallelStream` cũng phải xếp hàng. CPU thấp vì chẳng ai tính toán gì, tất cả đang chờ mạng.

Trong 15 phút đầu, chặn hoặc giới hạn `/reprice`, hoặc deploy bản bỏ `parallelStream` ở dòng đó.

Về lâu dài, việc chờ mạng cần chỗ chạy riêng: một executor riêng, hoặc virtual thread kèm `Semaphore` để không dội cả 5.000 lời gọi vào service giá. Từ JDK 24 có `Gatherers.mapConcurrent(16, pricingClient::fetch)` làm việc này ngay trong stream. Đặt thêm timeout cho HTTP client.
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
