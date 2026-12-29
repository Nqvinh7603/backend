---
title: "Generics trong Java: kiểu an toàn, wildcard, PECS và type erasure"
description: "Job đối soát đọc 12.000 đơn từ JSON, biên dịch được, test xanh, lên production thì vỡ ở một dòng không ai sửa. Lần theo lỗi đó để hiểu Java xoá kiểu lúc nào, khi nào phải tự đưa kiểu vào, và viết extends hay super cho đúng."
date: 2026-11-17
area: java-core
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [generics, wildcard, pecs, type-erasure, invariance, type-token]
---

:::summary
Compiler kiểm tra kiểu xong thì xoá phần trong dấu `<>`, nên lúc chạy không còn ai biết đó là `List<Order>` hay `List<String>`. Code nào cần kiểu lúc chạy, như đọc JSON, thì bạn phải tự đưa kiểu vào. Còn khi viết tham số nhận collection, chỗ chỉ đọc ra dùng `? extends T`, chỗ chỉ ghi vào dùng `? super T`.
:::

::::sheet
### Generics bắt lỗi sai kiểu lúc biên dịch
Generics giúp compiler báo lỗi sai kiểu ngay khi biên dịch. Không có nó, lỗi chỉ lộ ra lúc chạy.

```java
List names = new ArrayList();      // raw type
names.add(42);                     // không phản đối
String s = (String) names.get(0); // ClassCastException

List<String> safe = new ArrayList<>();
// safe.add(42);                   // lỗi compile
String first = safe.get(0);        // không cần cast
```

### Generic class, generic method và type parameter
Đặt type parameter ở class khi kiểu thuộc về object, ở method khi kiểu chỉ dùng cho một lần gọi. Static method không dùng được `T` của class.

- `T` trong `class Box<T>` là type parameter, `String` trong `Box<String>` là type argument.
- `Box<String>` là parameterized type, `Box` là raw type.
- `new Box<>(...)` để compiler suy ra kiểu từ vế trái.
- Giới hạn kiểu viết `<T extends X>`, nhiều giới hạn nối bằng `&`.
- Generic method khai báo `<T>` trước kiểu trả về.

### Invariance và wildcard trong generics
Generics là **invariant**, nên `List<Integer>` không dùng thay `List<Number>` được. Wildcard cho method nhận nhiều kiểu hơn mà vẫn an toàn.

| Wildcard | Đọc ra | Ghi vào |
| --- | --- | --- |
| `List<?>` | `Object` | Chỉ `null` |
| `? extends Number` | `Number` | Chỉ `null` |
| `? super Integer` | `Object` | `Integer` và lớp con |

### Quy tắc PECS để chọn extends hay super
**PECS** viết tắt của Producer Extends, Consumer Super. Tham số chỉ đọc ra thì dùng `extends`, chỉ ghi vào thì dùng `super`.

```mermaid
flowchart TD
  Q{"Method làm gì với tham số?"}
  Q -->|"đọc T ra (producer)"| E["? extends T"]
  Q -->|"ghi T vào (consumer)"| S["? super T"]
  Q -->|"vừa đọc vừa ghi"| T["T, không wildcard"]
```

```java
// Collections.copy
<T> void copy(List<? super T> dest,
              List<? extends T> src)
// List.sort: comparator "tiêu thụ" phần tử
void sort(Comparator<? super E> c)
// Stream.map: input consumer, output producer
<R> Stream<R> map(
    Function<? super T, ? extends R> mapper)
```

### Type erasure và những điều generics không làm được
**Type erasure** là việc compiler kiểm tra kiểu xong thì thay `T` bằng `Object` hoặc giới hạn của nó và chèn phép ép kiểu. Nhờ vậy code mới chạy chung được với code trước Java 5.

| Không làm được | Thay bằng |
| --- | --- |
| `List<int>` | `List<Integer>`, `IntStream`, `int[]` |
| `new T()` | `Supplier<T>` hoặc `Class<T>` |
| `new T[n]` | `Array.newInstance`, `toArray(String[]::new)` |
| Overload chỉ khác type argument | Đặt tên method khác nhau |

### Raw type gây heap pollution
**Raw type** tắt kiểm tra generics, nên phần tử sai kiểu tới chỗ đọc mới báo lỗi. `Collections.checkedList(list, String.class)` báo lỗi ngay ở dòng ghi sai.

### Lấy kiểu generic lúc chạy bằng Class và TypeReference
Khai báo của field, method và lớp cha vẫn giữ kiểu trong file `.class`. Code cần kiểu lúc chạy thì nhận nó qua tham số.

| Cách | Hợp khi |
| --- | --- |
| `Class<T>` | Tạo mảng, `cast`, `isInstance` |
| `Supplier<T>` | Chỉ cần tạo object, không reflection |
| `new TypeReference<List<User>>() {}` | Deserialize JSON, HTTP client |

### Điểm phỏng vấn
- `List<Integer>` có phải `List<Number>` không? → Không, vì generics là invariant.
- Vì sao không `add` được vào `List<? extends Number>`? → Kiểu thật có thể là `List<Double>`.
- Type erasure là gì? → Compiler kiểm tra kiểu xong thì xoá type argument khỏi object.
- Vì sao không viết được `new T()`? → Lúc chạy không biết `T` là class nào, nên truyền `Supplier<T>`.
### Lỗi thường gặp
- `var list = new ArrayList<>()` tạo `ArrayList<Object>`, nên thêm kiểu gì cũng biên dịch được.
- `<T> total(List<Item<T>>)` không nhận list chứa lẫn `Item<Integer>` và `Item<String>`.
- Trả về `List<? extends Number>` khiến mọi nơi gọi phải mang theo wildcard.
- `readValue(json, List.class)` trả về list `LinkedHashMap` thay vì `User`.
::::

::::lab
**Nhiệm vụ:** Viết sổ cái và event bus có kiểu cho MiniWallet (Phase 0, package `miniwallet.core.generics`), áp PECS, rồi xem raw type đầu độc `List<Credit>`.

**Tự viết:** `Entry`, `Credit`, `Debit`, `Ledger`, `EventBus`, `GenericsDemo` · **Được nhờ agent:** các record `WalletEvent`, khung test.

1. Tạo `sealed interface Entry` với `Money signedAmount()`, hai record `Credit` và `Debit` implements nó.
2. Viết `Ledger.total(List<Entry> entries, String currency)`, gọi với `List<Credit>`, đọc lỗi compiler; sửa thành `List<? extends Entry>`.
3. Viết `static <T> void copyInto(List<? extends T> src, List<? super T> dst)`; chép vào `List<Entry>`, rồi sang `List<Object>`.
4. Viết `EventBus.subscribe(Class<E> type, Consumer<? super E> handler)` và `publish(WalletEvent)`; handler chỉ nhận đúng kiểu đã đăng ký.
5. Viết `GenericsDemo` (thêm một `Consumer<WalletEvent>` ghi log) và `LedgerTest`; chạy `mvn test`.

### Kết quả phải thấy
```text
GenericsDemo.java:13: error: incompatible types: List<Credit> cannot be converted to List<Entry>
total(credits) = 500.00 VND
total(debits)  = -150.00 VND
total(all)     = 350.00 VND, audit size 3
notify: transfer #1 300.00 VND
log: TransferCompleted[transferId=1, amount=300.00 VND]
alert: A insufficient funds
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
```

### Thử phá
Viết `legacyImport(List rows)` (raw type) gọi `rows.add("A;500")`, truyền `List<Credit>` vào. Compiler chỉ cảnh báo `unchecked call to add(E)`, list có 2 phần tử, và lỗi xuất hiện ở chỗ khác: `ClassCastException: class java.lang.String cannot be cast to class miniwallet.core.generics.Entry` tại `Ledger.java:13`.

### Agent hỏi lại bạn
- Vì sao `List<Credit>` không phải `List<Entry>`, còn `Credit[]` lại là `Entry[]`?
- `type.cast` trong `EventBus` để làm gì khi kiểu đã bị erase?
- `copyInto` có cần type parameter `T` không, hay `List<?>` là đủ?
::::

Job đối soát đêm đọc 12.000 đơn từ một file JSON:

```java
List<Order> orders = objectMapper.readValue(json, List.class);
```

Dòng này biên dịch được, chỉ kèm một cảnh báo unchecked. Test chạy với list rỗng nên xanh. Lên production, `orders.get(0).total()` ném `ClassCastException`, nói rằng `LinkedHashMap` không ép được sang `Order`. Chỗ ném lỗi cách chỗ đọc JSON ba tầng gọi hàm, và file có dòng đó thì gần đây không ai sửa.

## Type erasure xoá kiểu generic sau khi biên dịch

`List.class` chỉ nói với Jackson "cho tôi một cái list". Nó không biết trong đó là đơn hàng nên dựng mỗi phần tử thành một `LinkedHashMap`. Gán list đó vào `List<Order>` thì compiler không kiểm được, đành cảnh báo rồi cho qua.

Tới lúc chạy cũng không ai kiểm nữa. Java soát kiểu khi biên dịch, sau đó bỏ phần trong dấu `<>` khỏi object, gọi là type erasure. Đổi lại, ở mỗi chỗ lấy phần tử ra, compiler tự chèn một phép ép kiểu.

```java
// lúc chạy hai list là cùng một class
new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass();   // true
```

Vì vậy lỗi xảy ra ở `get()`, nơi có phép ép kiểu, còn lúc thêm nhầm kiểu vào thì không có lỗi nào. Gặp `ClassCastException` ở một dòng trông không có gì sai, hãy tìm ngược lại xem list đó nhận dữ liệu từ đâu.

Từ đó suy ra được phần lớn những điều generics không cho làm. `new T()` không viết được vì lúc chạy không biết `T` là class nào. `obj instanceof List<String>` với một `Object` bất kỳ cũng vậy. Hai hàm `f(List<String>)` và `f(List<Integer>)` xoá kiểu xong thì trùng chữ ký, nên không đứng chung một class được.

## Truyền kiểu generic cho Jackson bằng TypeReference

Cần kiểu lúc chạy thì truyền nó vào như một giá trị. Với JSON, giá trị đó là `TypeReference`:

```java
// nhớ dấu {}
List<Order> orders = objectMapper.readValue(json, new TypeReference<List<Order>>() {});
```

Cặp ngoặc `{}` tạo ra một class con không tên. Kiểu ghi trong khai báo của class con này được giữ lại trong file `.class`, và Jackson đọc từ đó. Người ta gọi chung kiểu làm này là type token.

Khi chỉ cần một class đơn thì `Class<T>` là đủ, ví dụ `readValue(json, Order.class)`. Khi hàm generic của bạn cần tạo object mới thì nhận một `Supplier<T>`, người gọi truyền `Order::new`, khỏi đụng tới reflection.

## Chọn extends hay super cho tham số collection (PECS)

Chuyện thứ hai hay gặp là lúc tự viết hàm. Bạn khai báo tham số `List<Number>`, người khác đưa `List<Integer>` vào và compiler từ chối, dù `Integer` là con của `Number`.

Nó từ chối đúng. Nếu cho qua, trong hàm bạn có quyền `add(3.14)`, và list số nguyên của người ta có một số lẻ nằm trong. Mảng thì cho qua: `Integer[]` dùng được như `Number[]`, gán `3.14` vào vẫn biên dịch, tới lúc chạy mới ném `ArrayStoreException`.

Muốn hàm nhận rộng hơn mà vẫn an toàn thì nói rõ bạn định làm gì với tham số đó:

```java
List<Integer> ints = List.of(1, 2, 3);
// List<Number> nums = ints;            // lỗi compile

// src chỉ đọc ra: extends. dest chỉ ghi vào: super
static <T> void copyInto(Collection<? super T> dest, Collection<? extends T> src) {
    for (T item : src) dest.add(item);
}
List<Number> numbers = new ArrayList<>();
copyInto(numbers, ints);                // [1, 2, 3]
```

`? extends T` là "một kiểu nào đó từ `T` trở xuống". Lấy ra chắc chắn dùng được như `T`, nhưng không thêm vào được vì không biết chính xác là kiểu nào. `? super T` thì ngược lại: thêm `T` vào luôn được, còn lấy ra chỉ biết là `Object`. Sách gọi quy tắc này là PECS, producer extends, consumer super. Tham số vừa đọc vừa ghi thì để `T` trơn.

Hai chỗ mình tránh. Đừng trả về `List<? extends Number>`, vì mọi người gọi sẽ phải mang dấu `?` đó theo. Và nếu `T` chỉ xuất hiện đúng một lần trong chữ ký thì nó không liên kết tham số nào với nhau, viết `?` cho gọn.

## Xử lý cảnh báo unchecked của compiler

Với lỗi ở đầu bài, compiler đã báo trước bằng một dòng `unchecked` lẫn giữa log build. Phần lớn lỗi kiểu này đều có cảnh báo như vậy, và thường đến từ `List.class`, một phép ép kiểu `(T)`, hay raw type, tức viết `List` mà quên dấu `<>`.

Mình bật `-Xlint:unchecked` và coi mỗi cảnh báo là một việc phải xử lý. Chỗ nào chắc chắn an toàn thì đặt `@SuppressWarnings("unchecked")` lên đúng biến đó, kèm một dòng ghi vì sao. Dự án cũ có hàng trăm cảnh báo thì không dọn trong một ngày được; khi đó cứ giữ cho con số không tăng.

## Bài tập

### Bài 1: Tìm lỗi mất kiểu trong hàm readList đọc JSON

Bạn nhờ AI gom chỗ đọc JSON vào một hàm. Nó đưa đoạn này và ghi "type-safe, dùng TypeReference nên không mất kiểu". Tìm lỗi, nghĩ một test làm nó đỏ, rồi sửa.

```java
static <T> List<T> readList(String json) throws IOException {
    return MAPPER.readValue(json, new TypeReference<List<T>>() {});
}

List<Order> orders = readList(body);
Order first = orders.get(0);
```

::::deep[Lời giải Bài 1]
Class con không tên ghi lại đúng những gì viết trong code, là `List<T>`. Ở đó `T` chỉ là một cái tên, chưa phải `Order`. Hàm được gọi từ đâu thì cũng dùng chung class con ấy, nên Jackson không biết `T` là gì, coi như `Object` và lại trả về `LinkedHashMap`.

Test `assertInstanceOf(Order.class, readList(json).get(0))` sẽ đỏ. Test chỉ kiểm `size()` thì vẫn xanh, và đó là cách lỗi này lọt qua.

Sửa bằng cách bắt người gọi đưa kiểu vào: `static <T> List<T> readList(String json, Class<T> type)`, bên trong dựng kiểu bằng `MAPPER.getTypeFactory().constructCollectionType(List.class, type)`. Hoặc để người gọi tự truyền `TypeReference<List<Order>>`.
::::

### Bài 2: Tìm nguồn ClassCastException trong báo cáo doanh thu

Báo cáo đêm lỗi 3 lần trong tuần, lần nào cũng sau khi job nhập CSV cũ chạy. Log ghi `ClassCastException: class java.lang.String cannot be cast to class billing.Invoice at billing.ReportService.sumTotals(ReportService.java:41)`. Dòng 41 là `for (Invoice inv : invoices)`, file này 6 tháng không ai sửa. Tuần trước có merge hàm `LegacyCsvImporter.importInto(List rows)`. Lỗi nằm ở đâu, 15 phút đầu bạn làm gì, và sửa gốc thế nào?

::::deep[Lời giải Bài 2]
`importInto(List rows)` nhận `List<Invoice>` qua raw type rồi `add` chuỗi vào, compiler chỉ cảnh báo. Vòng `for` ở `ReportService` là chỗ đầu tiên có phép ép kiểu nên stack trace trỏ vào đó. List khai một kiểu mà chứa kiểu khác như vậy gọi là heap pollution.

Trong 15 phút đầu, bọc list lại trước khi đưa cho importer: `Collections.checkedList(invoices, Invoice.class)`. List này kiểm kiểu ngay lúc `add`, nên lỗi hiện ra ở đúng dòng ghi sai. Cần báo cáo gấp thì tạm tắt job nhập rồi chạy lại.

Sửa gốc: đổi chữ ký thành `importInto(Collection<? super Invoice> rows)` và đổi từng dòng CSV thành `Invoice` trước khi thêm. Thêm `-Xlint:unchecked -Werror` vào build để lần sau không merge được.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| type parameter | /taɪp pəˈræmɪtər/ | tham số kiểu (`T`) | "The type parameter is declared before the return type in a generic method." |
| type argument | /taɪp ˈɑːrɡjumənt/ | đối số kiểu (`String` trong `List<String>`) | "The compiler infers the type argument from the target type." |
| type safety | /taɪp ˈseɪfti/ | an toàn kiểu | "Generics move type safety checks from runtime to compile time." |
| bounded type | /ˈbaʊndɪd taɪp/ | kiểu có giới hạn | "I use a bounded type so the method can call `compareTo`." |
| invariant | /ɪnˈvɛəriənt/ | bất biến (không kế thừa theo type argument) | "Generics are invariant, so a list of integers isn't a list of numbers." |
| covariant | /koʊˈvɛəriənt/ | hiệp biến | "Arrays are covariant, which is why `ArrayStoreException` exists." |
| type inference | /taɪp ˈɪnfərəns/ | suy luận kiểu | "Type inference figures out `T` from the arguments, so I rarely need a type witness." |
| diamond operator | /ˈdaɪmənd ˈɑːpəreɪtər/ | toán tử `<>` | "With the diamond operator the compiler infers the type argument from the left-hand side." |
| wildcard | /ˈwaɪldkɛərd/ | ký tự đại diện `?` | "A wildcard says I don't care about the exact element type." |
| producer / consumer | /prəˈduːsər/ /kənˈsuːmər/ | bên cung cấp / bên tiêu thụ | "The source is a producer, so it takes `? extends T`." |
| upper bound | /ˈʌpər baʊnd/ | giới hạn trên (`? extends T`) | "An upper-bounded wildcard lets me read elements as T." |
| lower bound | /ˈloʊər baʊnd/ | giới hạn dưới (`? super T`) | "With a lower bound I can safely add a T to the list." |
| unbounded wildcard | /ʌnˈbaʊndɪd/ | wildcard không giới hạn (`?`) | "`List<?>` is the type-safe way to say any list." |
| wildcard capture | /ˈwaɪldkɛərd ˈkæptʃər/ | compiler đặt tên tạm cho `?` | "A private helper uses wildcard capture so the public signature can stay `List<?>`." |
| method signature | /ˈmɛθəd ˈsɪɡnətʃər/ | chữ ký method | "Wildcards belong in parameter types, not in the return type of the signature." |
| type erasure | /taɪp ɪˈreɪʒər/ | xoá kiểu | "Because of type erasure, both lists share the same runtime class." |
| reifiable | /ˈriːɪfaɪəbəl/ | còn đủ thông tin kiểu lúc chạy | "You can only create arrays of reifiable types." |
| raw type | /rɔː taɪp/ | kiểu thô, không có type argument | "Raw types exist only for backward compatibility." |
| heap pollution | /hiːp pəˈluːʃən/ | ô nhiễm heap | "Returning a generic varargs array causes heap pollution." |
| bridge method | /brɪdʒ ˈmɛθəd/ | method cầu nối do compiler sinh | "The compiler generates a bridge method to preserve polymorphism." |
| unchecked warning | /ʌnˈtʃɛkt ˈwɔːrnɪŋ/ | cảnh báo không kiểm tra được | "I treat unchecked warnings as bugs unless I can prove the cast is safe." |
| type token | /taɪp ˈtoʊkən/ | giá trị đại diện cho một kiểu | "We pass a type token because the method needs the type at runtime." |
| backward compatibility | /ˈbækwərd kəmˌpætəˈbɪləti/ | tương thích ngược | "Erasure was chosen for backward compatibility with pre-Java 5 code." |
| exhaustive | /ɪɡˈzɔːstɪv/ | bao phủ đủ mọi trường hợp | "With a sealed interface, the switch is exhaustive without a default branch." |
