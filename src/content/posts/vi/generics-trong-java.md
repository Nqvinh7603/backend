---
title: "Generics trong Java: kiểu an toàn, wildcard, PECS và type erasure"
description: "Generics chuyển lỗi kiểu từ lúc chạy về lúc compile, nhưng Java xoá type argument sau khi kiểm tra. Bài giải thích invariance, wildcard và quy tắc PECS, type erasure, raw type, type token như Jackson TypeReference, và cách duyệt chữ ký generic do AI viết."
date: 2026-11-17
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [generics, wildcard, pecs, type-erasure, invariance, type-token]
---

:::summary
```mermaid
flowchart LR
  C["Compile: kiểm tra kiểu đầy đủ"] --> E["Erasure: bỏ type argument"]
  E --> R["Runtime: List#lt;String#gt; = List#lt;Integer#gt;"]
  R --> T["Cần kiểu lúc chạy: truyền type token"]
  C --> P["PECS: đọc extends, ghi super"]
```

- Generics đưa lỗi kiểu về lúc compile; không có cảnh báo unchecked thì cast do compiler chèn không bao giờ hỏng.
- Generics **invariant**: `List<Integer>` không phải `List<Number>`; mảng thì covariant và ném `ArrayStoreException` lúc chạy.
- **PECS**: tham số chỉ đọc dùng `? extends T`, chỉ ghi dùng `? super T`, vừa đọc vừa ghi dùng `T`.
- Kiểm tra xong, Java xoá type argument khỏi object (**type erasure**); khai báo trong file `.class` vẫn giữ.
- Raw type và `List.class` làm `ClassCastException` nổ ở chỗ đọc, xa chỗ sai; cần kiểu lúc chạy thì truyền type token.

**Đọc tiếp nếu:** bạn viết API nhận collection, deserialize JSON thành `List<T>`, hoặc sắp duyệt chữ ký generic do AI sinh.
:::

::::sheet
### Vì sao cần generics
Không có generics, nhét nhầm kiểu chỉ lộ ra **lúc chạy**. Có generics, compiler chặn ngay **lúc compile** và tự chèn cast luôn đúng.

```java
List names = new ArrayList();      // raw type
names.add(42);                     // không phản đối
String s = (String) names.get(0); // ClassCastException

List<String> safe = new ArrayList<>();
// safe.add(42);                   // lỗi compile
String first = safe.get(0);        // không cần cast
```

### Generic class, generic method, thuật ngữ
Đặt type parameter ở **class** khi kiểu là trạng thái của object; ở **method** khi kiểu chỉ gắn với một lần gọi. Static method không thấy `T` của class.

- `T` trong `class Box<T>`: type parameter; `String` trong `Box<String>`: type argument
- `Box<String>`: parameterized type; `Box` trơn: raw type
- `new Box<>(...)`: diamond, suy kiểu từ vế trái
- Bound `<T extends X>`: luôn `extends`, nhiều bound nối `&`
- Generic method: `static <T> T first(List<T>)`, kiểu gắn với một lần gọi

### Invariance và wildcard
Nếu `List<Integer>` là `List<Number>` thì nhét được `Double` vào list số nguyên. Nên generics **invariant**; wildcard nới lỏng mà vẫn an toàn.

| Wildcard | Đọc ra | Ghi vào |
| --- | --- | --- |
| `List<?>` | `Object` | Chỉ `null` |
| `? extends Number` | `Number` | Chỉ `null` |
| `? super Integer` | `Object` | `Integer` và lớp con |

### Quy tắc PECS
**Producer Extends, Consumer Super** (Joshua Bloch, *Effective Java*). Hỏi: method **đọc** từ tham số hay **ghi** vào nó?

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

### Type erasure và những gì nó cấm
Compiler kiểm tra kiểu đầy đủ, rồi thay `T` bằng bound (hoặc `Object`), chèn cast và sinh bridge method. Lý do: **tương thích ngược** với code trước Java 5.

| Không làm được | Thay bằng |
| --- | --- |
| `List<int>` | `List<Integer>`, `IntStream`, `int[]` |
| `new T()` | `Supplier<T>` hoặc `Class<T>` |
| `new T[n]` | `Array.newInstance`, `toArray(String[]::new)` |
| Overload chỉ khác type argument | Đặt tên method khác nhau |

### Raw type và heap pollution
**Raw type** tắt kiểm tra generic; `ClassCastException` xảy ra ở chỗ đọc, xa chỗ ghi sai. Tìm thủ phạm bằng `Collections.checkedList(list, String.class)`.

### Lấy lại kiểu lúc runtime
Khai báo (field, method, kiểu cha) vẫn nằm trong attribute `Signature` của `.class`. Cần kiểu lúc chạy thì **truyền kiểu vào như một giá trị**.

| Cách | Hợp khi |
| --- | --- |
| `Class<T>` | Tạo mảng, `cast`, `isInstance` |
| `Supplier<T>` | Chỉ cần tạo object, không reflection |
| `new TypeReference<List<User>>() {}` | Deserialize JSON, HTTP client |

### Điểm phỏng vấn
- `List<Integer>` có phải `List<Number>`? → Không, generics invariant.
- Vì sao không `add` vào `? extends Number`? → Kiểu thật có thể là `List<Double>`.
- Type erasure là gì? → Kiểm tra kiểu lúc compile, xoá type argument khỏi bytecode.
- Vì sao không `new T()`? → Runtime không biết `T`; truyền `Supplier<T>`.
### Lỗi thường gặp
- `var list = new ArrayList<>()` ra `ArrayList<Object>`, add gì cũng compile.
- `<T> total(List<Item<T>>)` không nhận list trộn `Item<Integer>`, `Item<String>`.
- Trả về `List<? extends Number>`, bắt caller mang wildcard khắp nơi.
- `readValue(json, List.class)` trả list `LinkedHashMap`, không phải `User`.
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

## 1. Vấn đề

Job đối soát đọc **12.000 đơn** bằng `objectMapper.readValue(json, List.class)`, gán vào `List<Order>`. Compile kèm một cảnh báo unchecked, test với list rỗng vẫn xanh. Trên production, `orders.get(0).total()` ném `ClassCastException: LinkedHashMap cannot be cast to Order`, cách chỗ parse ba tầng gọi.

## 2. Ý chính

Compiler soát kiểu rồi **xoá** type argument khỏi object, chèn cast ở chỗ đọc. Thứ gì lách được lúc compile (raw type, unchecked cast, `List.class`) sẽ không còn ai kiểm lúc chạy. Lỗi nổ ở `get()`, không ở `add()`.

Khi viết chữ ký, hỏi hai câu. Tham số này **cung cấp** hay **nhận** dữ liệu? Code có cần biết kiểu **lúc chạy** không; nếu có, kiểu phải được truyền vào như một giá trị.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `T` ở method | liên kết nhiều vị trí: input với output, hai tham số cùng kiểu | `T` chỉ xuất hiện một lần; wildcard gọn hơn |
| `? extends T` | tham số chỉ đọc ra (producer) | cần `add`; kiểu trả về |
| `? super T` | tham số chỉ nhận vào (consumer), comparator, callback | cần đọc ra đúng kiểu `T` |
| `List<?>` | không quan tâm kiểu phần tử: `size`, `clear`, in ra | cần ghi |
| Type token (`Class<T>`, `TypeReference`) | tạo object, mảng, deserialize JSON | chỉ cần kiểm tra lúc compile |
| Raw type | class literal `List.class`, thư viện cũ | mọi code mới |

### 2.1 Erasure cấm gì?

- `List<int>`: primitive không phải `Object`; dùng `List<Integer>` hoặc `IntStream`.
- `new T()`, `new T[n]`: không biết `T` là class nào; truyền `Supplier<T>` hoặc `Class<T>`.
- `obj instanceof List<String>`: không phân biệt được; dùng `List<?>`.
- Hai overload `f(List<String>)` và `f(List<Integer>)`: trùng chữ ký sau erasure, lỗi compile.

Mảng ngược lại: `Integer[]` là `Number[]`, nên `nums[0] = 3.14` compile được và ném `ArrayStoreException` lúc chạy. Generics chọn invariant để chặn lỗi này từ lúc compile.

## 3. Trong Java

Bốn dòng cần thuộc: invariance, PECS, erasure, type token.

```java
List<Integer> ints = List.of(1, 2, 3);
// List<Number> nums = ints;            // lỗi compile: generics invariant

// PECS: src cung cấp (extends), dest nhận (super)
static <T> void copyInto(Collection<? super T> dest, Collection<? extends T> src) {
    for (T item : src) dest.add(item);
}
List<Number> numbers = new ArrayList<>();
copyInto(numbers, ints);                // T = Integer -> [1, 2, 3]

// Erasure: lúc chạy hai list là cùng một class
new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass();   // true

// Cần kiểu lúc chạy: truyền kiểu vào như một giá trị (nhớ dấu {})
List<Order> orders = objectMapper.readValue(json, new TypeReference<List<Order>>() {});
```

Ngôn ngữ khác: C# giữ kiểu lúc chạy (`typeof(T)`); Kotlin dùng `inline fun <reified T>`; TypeScript xoá mọi kiểu, cần thư viện kiểm tra lúc chạy như Zod.

::::deep[Heap pollution và `Collections.checkedList`]
**Heap pollution** là biến kiểu `List<String>` trỏ tới object không thật sự có kiểu đó; lỗi chỉ lộ ra sau, ở một cast do compiler chèn. Nguồn phổ biến: raw type và **varargs generic** (varargs là mảng mà không tạo được `T[]` thật).

```java
List<String> strings = new ArrayList<>();
List raw = strings;          // được phép
raw.add(42);                 // chỉ cảnh báo unchecked, vẫn chạy
String s = strings.get(0);   // ClassCastException ở ĐÂY, xa chỗ sai
```

Cần tìm chỗ ghi sai: bọc bằng `Collections.checkedList(list, String.class)`. Lệnh `add` sai ném ngay, stack trace trỏ đúng thủ phạm. `@SafeVarargs` chỉ đặt trên method không ghi vào và không trả mảng varargs ra ngoài.
::::

## 4. Làm việc với AI

AI viết chữ ký generic trông đúng và compile được. Phần bạn kiểm là chỗ kiểu bị lách và chữ ký có quá cứng không.

**Giao cho AI:** chuyển raw type sang generic, viết chữ ký PECS, sinh test gọi API với `List<Integer>`, `List<Number>` và list trộn kiểu.

**Tự kiểm trong code AI viết:**

- [ ] Build với `-Xlint:unchecked` không có cảnh báo mới; `@SuppressWarnings("unchecked")` ở phạm vi nhỏ nhất, kèm lý do.
- [ ] Không còn raw type ngoài class literal (`List.class`).
- [ ] Tham số chỉ đọc là `? extends`, chỉ ghi là `? super`; kiểu trả về không có wildcard.
- [ ] Type token là kiểu cụ thể: không `readValue(json, List.class)`, không `TypeReference<List<T>>`.
- [ ] Không có `<T>` ở class mà chỉ một method dùng.

## 5. Bài tập

### Bài 1: Duyệt helper `readList`

AI mô tả: "type-safe, dùng TypeReference nên không mất kiểu". Tìm lỗi, nêu test chứng minh, sửa.

```java
static <T> List<T> readList(String json) throws IOException {
    return MAPPER.readValue(json, new TypeReference<List<T>>() {});
}

List<Order> orders = readList(body);
Order first = orders.get(0);
```

::::deep[Lời giải Bài 1]
Anonymous subclass ghi vào `.class` đúng khai báo `List<T>`, trong đó `T` là **biến kiểu** chứ không phải `Order`. Mọi lần gọi dùng cùng một class ẩn danh, nên Jackson không biết `T`, coi như `Object`, trả list `LinkedHashMap`.

Test: `assertInstanceOf(Order.class, readList(json).get(0))` đỏ. Chỉ test `size()` thì vẫn xanh, đó là lý do lỗi lọt.

Sửa: nhận kiểu từ người gọi. `static <T> List<T> readList(String json, Class<T> type)` dựng kiểu bằng `MAPPER.getTypeFactory().constructCollectionType(List.class, type)`, hoặc để người gọi truyền `TypeReference<List<Order>>` cụ thể.
::::

### Bài 2: Đọc sự cố báo cáo doanh thu

Báo cáo đêm lỗi 3 lần trong tuần, mỗi lần sau khi chạy job nhập CSV cũ. Log: `ClassCastException: class java.lang.String cannot be cast to class billing.Invoice at billing.ReportService.sumTotals(ReportService.java:41)`. Dòng 41 là `for (Invoice inv : invoices)`, file không ai sửa 6 tháng. Tuần trước có merge `LegacyCsvImporter.importInto(List rows)`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** heap pollution. `importInto(List rows)` nhận `List<Invoice>` qua raw type và `add` chuỗi vào; compiler chỉ cảnh báo. Cast do compiler chèn ở vòng `for` của `ReportService` mới phát hiện, nên stack trace chỉ sai chỗ.
- **15 phút:** bọc list bằng `Collections.checkedList(invoices, Invoice.class)` trước khi truyền vào importer: lỗi ném ngay ở lệnh `add` sai, trỏ đúng importer. Tắt job nhập nếu cần chạy lại báo cáo.
- **Sửa gốc:** chữ ký `importInto(Collection<? super Invoice> rows)`, parse từng dòng CSV thành `Invoice`. Thêm `-Xlint:unchecked -Werror` vào build.
::::

## Tóm tắt

- `List<Integer>` không phải `List<Number>`; mảng covariant thì lỗi lúc chạy.
- PECS: đọc `? extends`, ghi `? super`, cả hai thì `T`.
- Erasure xoá type argument khỏi object; cast nổ ở chỗ đọc, xa chỗ sai.
- Cần kiểu lúc chạy: `Class<T>`, `Supplier<T>` hoặc `TypeReference` với kiểu cụ thể.
- Không raw type, không cảnh báo unchecked không có lý do.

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
