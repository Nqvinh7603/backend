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
- PECS: tham số chỉ đọc dùng `? extends T`, chỉ ghi dùng `? super T`, vừa đọc vừa ghi dùng `T`.
- Kiểm tra xong, Java xoá type argument khỏi object (type erasure); khai báo trong file `.class` vẫn giữ.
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

## 1. Vấn đề thật

Job đối soát đọc 12.000 đơn bằng `objectMapper.readValue(json, List.class)`, gán vào `List<Order>`. Compile kèm một cảnh báo unchecked, test với list rỗng vẫn xanh. Trên production, `orders.get(0).total()` ném `ClassCastException: LinkedHashMap cannot be cast to Order`, cách chỗ parse ba tầng gọi.

## 2. Vì sao lỗi kiểu trốn được tới lúc chạy

**Ý chính:** compiler soát kiểu rồi xoá type argument khỏi object; thứ gì lách được lúc compile (raw type, unchecked cast) sẽ không còn ai kiểm lúc chạy.

```mermaid
flowchart TD
  S["List#lt;Order#gt; trong source"] --> K["javac kiểm tra kiểu"]
  K --> X["Bỏ type argument, chèn cast ở chỗ đọc"]
  X --> RT["Runtime chỉ thấy List chứa Object"]
  L["List.class, raw type, unchecked cast"] -.->|"lách kiểm tra"| RT
  RT --> CCE["ClassCastException ở chỗ get(), không ở chỗ add()"]
```

Mỗi ngôn ngữ chọn khác nhau ở hai điểm:

| Ngôn ngữ | Kiểu còn lúc chạy? | Quan hệ cha con giữa `List<Con>` và `List<Cha>` |
| --- | --- | --- |
| Java | Không (erasure), chỉ khai báo còn trong `.class` | Invariant; nới bằng wildcard ở chỗ dùng (`? extends`, `? super`) |
| C# | Có (reified): reflection hỏi được type argument | Invariant; interface khai báo `out T`, `in T` |
| Kotlin | Không trên JVM; `reified` chỉ trong hàm `inline` | Khai báo `out T`, `in T` ngay trên class |
| TypeScript | Không: mọi kiểu bị xoá khi dịch sang JavaScript | Kiểm tra theo cấu trúc |
| Go (từ 1.18) | Có: `Box[int]` là một kiểu riêng, `reflect` thấy được | Không có kế thừa giữa kiểu generic |

Lỗi này có ở mọi nơi kiểu bị xoá, như JSON ép sang `User[]` trong TypeScript. Cách sửa giống nhau: kiểm tra ở ranh giới, nơi dữ liệu đi vào.

## 3. Mô hình tư duy

**Ý chính:** hỏi hai câu. Tham số này **cung cấp** hay **nhận** dữ liệu (PECS)? Và code có cần biết kiểu **lúc chạy** không; nếu có, kiểu phải được truyền vào như một giá trị.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `T` ở class (`Cache<K, V>`) | kiểu là trạng thái của object, nhiều method dùng chung | chỉ một method dùng; chuyển `<T>` xuống method |
| `T` ở method | liên kết nhiều vị trí: input với output, hai tham số cùng kiểu | `T` chỉ xuất hiện một lần; wildcard gọn hơn |
| `? extends T` | tham số chỉ đọc ra (producer) | cần `add`; kiểu trả về |
| `? super T` | tham số chỉ nhận vào (consumer), comparator, callback | cần đọc ra đúng kiểu `T` |
| `List<?>` | không quan tâm kiểu phần tử: `size`, `clear`, in ra | cần ghi; dùng helper `<T>` (wildcard capture) |
| Type token (`Class<T>`, `TypeReference`) | tạo object, mảng, deserialize JSON | chỉ cần kiểm tra lúc compile |
| Raw type | class literal `List.class`, thư viện cũ chưa generic | mọi code mới |

## 4. Trong Java

**Ý chính:** bốn dòng cần thuộc: invariance, PECS, erasure và type token.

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

Ngôn ngữ khác: C# hỏi được `typeof(T)` lúc chạy; Kotlin dùng `inline fun <reified T>`; TypeScript cần thư viện kiểm tra lúc chạy như Zod. Code trong bài đã chạy trên JDK 21.

::::deep[Generic class, generic method, thuật ngữ và quy ước đặt tên]
Kiểu là trạng thái của object thì đặt ở class; chỉ liên quan một lần gọi thì đặt ở method. Cần biết [OOP](/posts/lap-trinh-huong-doi-tuong) và [Collections](/posts/java-collections-list-set-map) cơ bản.

Trước Java 5, collection chỉ chứa `Object`. Code cũ dùng **raw type** (kiểu generic viết không có `<>`, coi như chứa `Object`):

```java
List names = new ArrayList();
names.add("Alice");
names.add(42);                     // compiler không phản đối

for (Object o : names) {
    String s = (String) o;         // ClassCastException ở phần tử thứ hai
    System.out.println(s.toUpperCase());
}
```

Với generics:

```java
List<String> names = new ArrayList<>();
names.add("Alice");
// names.add(42);                  // lỗi compile: int không phải String
String first = names.get(0);       // không cần cast
```

**Type parameter** khai báo sau tên class, dùng như kiểu bình thường bên trong:

```java
public final class Box<T> {
    private T value;

    public Box(T value) { this.value = value; }

    public T get() { return value; }
    public void set(T value) { this.value = value; }

    // generic method bên trong generic class: có thêm type parameter R riêng
    public <R> Box<R> map(Function<? super T, ? extends R> mapper) {
        return new Box<>(mapper.apply(value));
    }
}

Box<String> name = new Box<>("hello");
Box<Integer> length = name.map(String::length);   // Box[5]
```

| Viết | Gọi là |
| --- | --- |
| `T` trong `class Box<T>` | **type parameter** (tham số kiểu) |
| `String` trong `Box<String>` | **type argument** (đối số kiểu) |
| `Box<String>` / `Box` không `<>` | **parameterized type** / **raw type** |
| `new Box<>(...)` | **diamond operator** (Java 7), suy type argument từ vế trái |

Nhiều type parameter thì cách nhau bằng dấu phẩy: `Map<K, V>`, `Pair<A, B>`.

Generic method tự khai báo type parameter **trước kiểu trả về**, dù class chứa nó có generic hay không:

```java
public final class Lists {
    private Lists() {}

    public static <T> T firstOrNull(List<T> list) {
        return list.isEmpty() ? null : list.get(0);
    }
}

String s = Lists.firstOrNull(List.of("a", "b"));        // T được suy ra là String
String t = Lists.<String>firstOrNull(List.of("x"));     // chỉ định tường minh (type witness)
```

Compiler thường tự suy ra `T` (**type inference**) từ đối số và kiểu được gán vào. Type witness `Lists.<String>firstOrNull(...)` chỉ cần khi inference nhập nhằng.

:::tradeoff[Type parameter đặt ở class hay ở method]{level=mid}
- **Ở class** (`class Cache<K, V>`): kiểu là trạng thái của object, nhiều method dùng chung và phải nhất quán. Mỗi instance gắn với một bộ type argument.
- **Ở method** (`static <T> T firstOrNull(List<T>)`): kiểu chỉ liên quan một lần gọi, nhất là method `static` (static không thấy type parameter của class).
- Dấu hiệu đặt sai: class có `<T>` nhưng chỉ một method dùng, hoặc phải tạo `Util<String>` chỉ để gọi hàm tiện ích. Khi đó chuyển `T` xuống method.
:::

Ví dụ in mọi phần tử của một mảng bất kỳ kiểu nào:

```java
public static <T> void printArray(T[] arr) {
    for (T e : arr) System.out.print(e + " ");
    System.out.println();
}

printArray(new String[] {"Alice", "Bob"});   // Alice Bob
printArray(new Integer[] {1, 2, 3});         // 1 2 3
```

:::pitfall[`<T> void printArray(T[] arr)` không nhận `int[]`]{level=junior}
`T` chỉ là kiểu tham chiếu, nên `printArray(new int[] {1, 2, 3})` lỗi compile (`method printArray cannot be applied to given types`): `int[]` không phải `T[]` với bất kỳ `T` nào. Autoboxing không áp dụng cho cả mảng.

Muốn hỗ trợ mảng primitive thì viết overload riêng (`printArray(int[] arr)`), như `Arrays.toString` có 9 overload. Hoặc nhận `Object` rồi xử lý bằng `java.lang.reflect.Array`.
:::

Quy ước đặt tên: một chữ in hoa để không nhầm với class thật. Tên dài được khi có nghĩa rõ (`ID` trong `JpaRepository<T, ID>`), miễn không trùng class có thật.

| Ký hiệu | Ý nghĩa thường gặp | Ví dụ trong JDK |
| --- | --- | --- |
| `T` | Type | `Optional<T>`, `Supplier<T>` |
| `E` | Element | `List<E>`, `Set<E>` |
| `K`, `V` | Key, Value | `Map<K, V>` |
| `R` | Result (kiểu trả về) | `Function<T, R>` |
| `N` | Number | ít dùng |
| `S`, `U` | kiểu thứ 2, thứ 3 | `BiFunction<T, U, R>` |

Bẫy: diamond suy kiểu từ vế trái, mà `var list = new ArrayList<>();` vế trái không có kiểu, nên ra `ArrayList<Object>` và `list.add(1); list.add("oops");` đều compile. Dùng `var` thì ghi kiểu ở vế phải: `var list = new ArrayList<String>();`.

Lợi ích của generics, tóm lại:

| Lợi ích | Nghĩa là |
| --- | --- |
| Phát hiện lỗi sớm | Lỗi kiểu lộ ra lúc gõ code, không phải lúc khách hàng đang dùng |
| Bỏ cast thủ công | Compiler chèn cast; không có cảnh báo unchecked thì cast không bao giờ thất bại |
| Tái sử dụng có kiểm soát | Một `Box<T>`, `Repository<T, ID>`, `sort` cho mọi kiểu, thay vì copy code hay dùng `Object` |

Generics không làm bytecode nhanh hơn hay an toàn hơn: cast vẫn có, chỉ do compiler sinh ra.
::::

::::deep[Bounded type parameter và hàm `max` với `Comparable<? super T>`]
Bound `<T extends X>` buộc `T` là con của `X`, đổi lại được gọi method của `X`. `T` trơn chỉ gọi được method của `Object`.

```java
// T phải là Number hoặc lớp con -> được gọi doubleValue()
static <T extends Number> double sumOf(List<T> values) {
    double total = 0;
    for (T v : values) total += v.doubleValue();
    return total;
}
```

- Từ khoá luôn là `extends`, kể cả khi bound là interface (`<T extends Comparable<T>>`).
- **Multiple bounds** dùng `&`, tối đa một class và class đứng đầu: `<T extends Number & Comparable<T>>`.
- **Recursive bound**: bound nhắc lại chính `T`, như `Enum<E extends Enum<E>>` hay các hàm cần so sánh.

Hàm `max` chuẩn dùng `<T extends Comparable<? super T>>` chứ không phải `Comparable<T>`, để nhận cả kiểu kế thừa `compareTo` từ lớp cha. Chữ ký giống `Collections.max`:

```java
static <T extends Comparable<? super T>> T max(Collection<? extends T> items) {
    Iterator<? extends T> it = items.iterator();
    T best = it.next();                      // ném NoSuchElementException nếu rỗng
    while (it.hasNext()) {
        T candidate = it.next();
        if (candidate.compareTo(best) > 0) best = candidate;
    }
    return best;
}
```

:::pitfall[`<T extends Comparable<T>>` không nhận `List<LocalDate>`]{level=senior}
`LocalDate` không implement `Comparable<LocalDate>` mà implement `Comparable<ChronoLocalDate>` (so sánh được với ngày thuộc hệ lịch khác). Với `static <T extends Comparable<T>> T max(List<T> items)`, gọi `max(dates)` trên `List<LocalDate>` lỗi compile: compiler cần `T = LocalDate` (từ list) và `T = ChronoLocalDate` (từ bound) cùng lúc.

Sửa bằng `<T extends Comparable<? super T>>`: `T` chỉ cần so sánh được với **một kiểu cha nào đó** của nó. Chuyện tương tự xảy ra với mọi lớp con kế thừa `compareTo` từ lớp cha, ví dụ `java.sql.Timestamp` kế thừa `java.util.Date`.
:::
::::

::::deep[Invariance và mảng covariant]
Generics **invariant** (không kế thừa theo type argument) để không nhét được `Double` vào list số nguyên:

```java
List<Integer> ints = new ArrayList<>(List.of(1, 2));
// List<Number> nums = ints;    // lỗi compile: incompatible types
nums.add(3.14);                 // giả sử dòng trên được phép: Double là Number, hợp lệ
Integer x = ints.get(2);        // nhưng ints và nums là cùng một list -> ClassCastException
```

`List<A>` và `List<B>` không có quan hệ cha con, bất kể `A` và `B`. Muốn có quan hệ thì dùng wildcard.

Mảng ngược lại: `Integer[]` là con của `Number[]`, quyết định từ Java 1.0 để viết được `Arrays.sort(Object[])`. Cái giá: JVM kiểm tra mỗi lần ghi và ném `ArrayStoreException` nếu sai.

| | Mảng `T[]` | Generics `List<T>` |
| --- | --- | --- |
| Quan hệ cha con | Covariant: `Integer[]` là con của `Number[]` | Invariant: `List<Integer>` không liên quan `List<Number>` |
| Thông tin kiểu lúc chạy | Có (reified) | Không (bị erase) |
| Ghi sai kiểu bị phát hiện khi | Runtime (`ArrayStoreException`) | Compile time |
| Kiểu phần tử primitive | Được (`int[]`) | Không (`List<Integer>`) |

:::pitfall[Mảng covariant làm lỗi kiểu chỉ lộ ra lúc chạy (`ArrayStoreException`)]{level=mid}
`Object[] arr = new String[2];` compile được, nhưng `arr[0] = 1;` ném `ArrayStoreException` lúc chạy vì mảng thật là `String[]`. Còn `List<Object> l = new ArrayList<String>();` bị chặn lúc compile, lý do chính để ưu tiên `List<T>` hơn `T[]` trong API.
:::

:::tradeoff[Dùng mảng hay `List<T>` trong API]{level=mid}
- **Mảng**: chứa primitive không boxing (`int[]` gọn, nhanh hơn `List<Integer>` nhiều), biết kiểu lúc runtime. Nhưng covariant, không tạo được `new T[]`, `new List<String>[]`, và luôn mutable.
- **`List<T>`**: type-safe lúc compile, có bản immutable (`List.of`), API phong phú; đổi lại boxing số và mất kiểu lúc chạy.
- Chọn: mảng cho dữ liệu số lớn, code nóng, varargs; `List<T>` cho hầu hết API nghiệp vụ.
:::
::::

::::deep[Wildcard: `List<?>`, `? extends T`, `? super T` và wildcard capture]
Wildcard `?` là "một kiểu nào đó tôi không biết chính xác". Vì invariance, hàm tính tổng nhận `List<Number>` từ chối `List<Integer>`, dù đọc số từ đó hoàn toàn an toàn. Wildcard gỡ chỗ cứng này.

`List<?>` là cách viết type-safe của "list gì cũng được", dùng khi code không phụ thuộc kiểu phần tử: `size()`, `isEmpty()`, `clear()`, `remove(...)`, đọc phần tử ra dưới dạng `Object`.

```java
static void printAll(Collection<?> items) {
    for (Object item : items) System.out.println(item);
}
```

Không `add` được vào `List<?>` (trừ `null`), vì compiler không biết kiểu thật. Ba thứ hay bị nhầm:

| | `List<Object>` | `List<?>` | `List` (raw) |
| --- | --- | --- | --- |
| Nhận `List<String>` làm đối số | Không | Có | Có (kèm cảnh báo khi dùng) |
| `add("x")` | Được, list chứa mọi thứ | Không (chỉ `add(null)`) | Được, kèm cảnh báo unchecked, có thể làm hỏng list |
| Đọc phần tử | `Object` | `Object` | `Object` |
| Type-safe | Có | Có | Không |

Cần ghi vào `List<?>` (ví dụ đổi chỗ hai phần tử) thì dùng **wildcard capture helper**: một method generic private "bắt" kiểu chưa biết thành `T` có tên.

```java
public static void swapFirstTwo(List<?> list) {
    swapHelper(list);                     // compiler capture ? thành T
}

private static <T> void swapHelper(List<T> list) {
    T first = list.get(0);
    list.set(0, list.get(1));
    list.set(1, first);
}
```

Chữ ký public vẫn gọn, cài đặt vẫn type-safe; `Collections.swap` và `Collections.reverse` dùng chữ ký `List<?>` như vậy.

| | `List<?>` | `<T> ... List<T>` |
| --- | --- | --- |
| Ý nghĩa | Một kiểu cụ thể nào đó, không biết là gì | Một kiểu cụ thể do caller quyết định, có tên `T` |
| Khai báo | Không cần khai báo gì thêm | Phải khai báo `<T>` trước kiểu trả về (hoặc trên class) |
| Dùng để định nghĩa class generic | Không (`class Box<?>` không hợp lệ) | Có |
| `add`/`set` phần tử | Không (trừ `null`) | Được, với giá trị kiểu `T` |
| `remove`, `clear` | Được | Được |
| Đọc phần tử | Ra `Object` | Ra `T`, không cần cast |
| Hợp với | Method chỉ đọc hoặc xoá, không quan tâm kiểu | Method cần ghi, trả về, hoặc liên kết kiểu giữa nhiều tham số |

`? extends T` cho **đọc** ra `T` nhưng **không ghi** được (trừ `null`). `List<? extends Number>` nhận `List<Number>`, `List<Integer>`, `List<Double>`...

```java
static double sum(Collection<? extends Number> numbers) {
    double total = 0;
    for (Number n : numbers) total += n.doubleValue();
    return total;
}

sum(List.of(1, 2, 3));          // List<Integer>: OK
sum(Set.of(1.5, 2.5));          // Set<Double>: OK

void broken(List<? extends Number> list) {
    // list.add(1);             // lỗi: list có thể đang là List<Double>
}
```

Compiler chỉ biết "list của một kiểu con nào đó của `Number`": nếu thật ra là `List<Double>` thì thêm `Integer` sẽ phá list, nên chỉ `null` là chắc chắn hợp lệ.

`? super T` cho **ghi** `T` (và lớp con) vào, nhưng **đọc** ra chỉ chắc là `Object`. `List<? super Integer>` nhận `List<Integer>`, `List<Number>`, `List<Object>`.

```java
static void fillWithIndexes(List<? super Integer> out, int count) {
    for (int i = 0; i < count; i++) out.add(i);   // Integer luôn hợp lệ
}

List<Object> sink = new ArrayList<>();
fillWithIndexes(sink, 3);                          // [0, 1, 2]

void readBack(List<? super Integer> list) {
    Object o = list.get(0);                        // OK
    // Integer i = list.get(0);                    // lỗi: có thể là List<Object>
}
```

Hình dung: `? extends Number` là chiếc hộp dán nhãn "bên trong là một loại số nào đó": lấy ra chắc chắn được số, nhưng không dám bỏ gì vào. `? super Integer` là chiếc thùng "nhận Integer": bỏ vào luôn được, lấy ra thì chỉ biết đó là một đồ vật.
::::

::::deep[PECS trong JDK, sơ đồ quan hệ cha con và wildcard hay `T`]
Tham số **cung cấp** (produce) `T` cho bạn đọc thì `? extends T`; tham số **nhận** (consume) `T` bạn ghi vào thì `? super T`; vừa đọc vừa ghi thì `T`. Với `copy(List<T> dest, List<T> src)` lời gọi `copyInto(numbers, ints)` ở mục 4 không compile: không có `T` nào vừa là `Number` vừa là `Integer`. JDK dùng chữ ký `public static <T> void copy(List<? super T> dest, List<? extends T> src)`.

| API | Chữ ký | Đọc theo PECS |
| --- | --- | --- |
| `Collection.addAll` | `addAll(Collection<? extends E> c)` | `c` là producer |
| `Collections.addAll` | `<T> addAll(Collection<? super T> c, T... elements)` | `c` là consumer |
| `List.sort` | `sort(Comparator<? super E> c)` | comparator "tiêu thụ" phần tử để so sánh |
| `Stream.map` | `<R> map(Function<? super T, ? extends R> mapper)` | input là consumer, output là producer |
| `Map.computeIfAbsent` | `computeIfAbsent(K key, Function<? super K, ? extends V> fn)` | tương tự |

Nhờ `Comparator<? super E>`, một `Comparator<Object>` (so theo `toString`) hay `Comparator<Number>` sort được `List<Integer>`. Quan hệ cha con khi có wildcard (mũi tên từ con lên cha):

```mermaid
flowchart BT
  LI["List#lt;Integer#gt;"] --> EI["List#lt;? extends Integer#gt;"]
  EI --> EN["List#lt;? extends Number#gt;"]
  LN["List#lt;Number#gt;"] --> EN
  EN --> ANY["List#lt;?#gt;"]
  LN --> SN["List#lt;? super Number#gt;"]
  SN --> SI["List#lt;? super Integer#gt;"]
  LI --> SI
  SI --> ANY
```

`List<Integer>` và `List<Number>` không nối trực tiếp với nhau, nhưng cả hai cùng là con của `List<? extends Number>`.

:::tradeoff[Wildcard hay type parameter trong chữ ký method]{level=senior}
`static void printAll(List<?> list)` và `static <T> void printAll(List<T> list)` nhận cùng tập đối số.

| Tình huống | Chọn |
| --- | --- |
| Type parameter chỉ xuất hiện **một lần** | Wildcard: gọn, rõ ý "tôi không quan tâm kiểu" |
| Cần **liên kết** nhiều vị trí (input và output, hai tham số cùng kiểu) hoặc cần ghi | `T` |
| Kiểu trả về | **Không** dùng wildcard (`List<? extends Number> find()`): caller phải mang nó khắp nơi |
| Muốn cả hai | Chữ ký public dùng wildcard, cài đặt gọi helper `<T>` (wildcard capture) |
:::

Đánh đổi: wildcard làm API nhận được nhiều đối số hơn, nhưng chữ ký khó đọc hơn.

:::pitfall[`Collections.copy` không tự mở rộng list đích]{level=mid}
`Collections.copy(dest, src)` ghi đè bằng `set(i, ...)`, không gọi `add`. Nếu `dest.size() < src.size()` nó ném `IndexOutOfBoundsException: Source does not fit in dest`, kể cả khi `dest` là `new ArrayList<>(100)` (capacity 100 nhưng size vẫn là 0).

Muốn sao chép sang list mới thì dùng `new ArrayList<>(src)` hoặc `dest.addAll(src)`. `Collections.copy` chỉ hợp khi muốn ghi đè phần đầu của một list đã có đủ phần tử.
:::

:::til[Một lời gọi `List.of(...)` có thể khớp `List<Number>` dù biến `List<Integer>` thì không]{level=mid}
Với `static double total(List<Number> l)`, lời gọi `total(List.of(1, 2))` compile được. Lý do là target typing của Java 8+ (compiler suy kiểu từ chỗ giá trị được dùng): `List.of` phải trả `List<Number>` để khớp tham số.

Nhưng `List<Integer> x = List.of(1, 2); total(x);` thì lỗi, vì `x` đã có kiểu cố định và generics là invariant. Đừng để ví dụ đầu khiến bạn nghĩ rằng chữ ký `List<Number>` đủ linh hoạt; với API thật vẫn nên viết `List<? extends Number>`.
:::
::::

::::deep[Type erasure: compiler làm gì, bytecode `javap -c` và vì sao Java không giữ kiểu như C#]
| Bước | javac làm gì |
| --- | --- |
| 1 | Kiểm tra kiểu với đầy đủ thông tin generics |
| 2 | Thay type parameter bằng **erasure**: bound đầu tiên (`<T extends Number>` thành `Number`) hoặc `Object`; `List<String>` thành `List` |
| 3 | Chèn `checkcast` (lệnh ép kiểu có kiểm tra) ở chỗ cần kiểu cụ thể |
| 4 | Sinh **bridge method** khi cần giữ đa hình |

Ví dụ `String first(List<String> l) { return l.get(0); }` sau khi compile, nhìn bằng `javap -c`:

```text
invokeinterface #7,  2   // InterfaceMethod java/util/List.get:(I)Ljava/lang/Object;
checkcast       #13      // class java/lang/String
```

`List.get` trả về `Object` ở bytecode; cast sang `String` là do compiler chèn vào.

Vì sao Java chọn erasure thay vì giữ kiểu ở runtime như C#? Generics ra đời ở Java 5 (2004), khi đã có hàng triệu dòng code dùng collection không generic. Erasure cho phép code mới và code cũ, thư viện cũ và thư viện mới chạy chung với nhau mà không phải biên dịch lại, và không cần đổi JVM. Cái giá là các hạn chế ở fold dưới.

Hình dung: type argument như nhãn dán trên thùng hàng. Nhãn được soát kỹ lúc nhập kho (compile) rồi bị bóc khỏi thùng, nhưng sổ kho (khai báo trong file `.class`) vẫn ghi thùng nào chứa gì.
::::

::::deep[Hệ quả của erasure, `instanceof` từ Java 16 và overload trùng erasure]
| Không làm được | Vì sao | Thay bằng |
| --- | --- | --- |
| `List<int>` | Primitive không phải `Object` | `List<Integer>`, `IntStream`, `int[]`, thư viện primitive collection |
| `new T()` | Không biết `T` là class nào | `Supplier<T>` hoặc `Class<T>` |
| `new T[n]`, `new List<String>[n]` | Mảng cần kiểu phần tử thật | `Array.newInstance(type, n)`, `toArray(String[]::new)`, `List` |
| `obj instanceof List<String>` (với `obj` là `Object`) | Không phân biệt được `List<String>` và `List<Integer>` | `obj instanceof List<?>`, rồi kiểm tra từng phần tử |
| `static T field` | Dùng chung cho mọi `Box<String>`, `Box<Integer>` | Đưa `T` xuống generic method static |
| `class MyEx<T> extends Exception`, `catch (T e)` | `catch` quyết định bằng kiểu thật lúc chạy | Exception không generic, dữ liệu để trong field |
| Overload `f(List<String>)` và `f(List<Integer>)` | Cùng erasure `f(List)` | Đặt tên khác nhau |

Từ Java 16 (JLS 16 §15.20.2 bỏ yêu cầu kiểu sau `instanceof` phải reifiable), `instanceof List<String> ls` được phép **khi compiler chứng minh được nó an toàn**, tức kiểu tĩnh đã là `Collection<String>` hay `List<String>`. Với `Object` thì vẫn lỗi `Object cannot be safely cast to List<String>`.

:::pitfall[Hai overload chỉ khác type argument không compile được]{level=mid}
```java
void save(List<String> names) { }
void save(List<Integer> ids) { }   // error: name clash ... have the same erasure
```
Sau erasure cả hai đều là `save(List)`, mà một class không thể có hai method trùng chữ ký. Overloading dựa trên số lượng và kiểu đã erase của tham số, không dựa trên type argument. Sửa bằng tên rõ nghĩa (`saveNames`, `saveIds`), thường cũng dễ đọc hơn.
:::
::::

::::deep[Bridge method: `javap -p` và `ClassCastException` ném từ dòng bạn không viết]
Erasure có thể làm hỏng overriding, nên compiler sinh thêm một method cầu nối.

```java
public final class Name implements Comparable<Name> {
    private final String value;
    public Name(String value) { this.value = value; }

    @Override
    public int compareTo(Name other) { return value.compareTo(other.value); }
}
```

Sau erasure, `Comparable` có `compareTo(Object)` còn class có `compareTo(Name)`: hai chữ ký khác nhau. Compiler sinh **bridge method** synthetic `compareTo(Object)`, cast tham số sang `Name` rồi gọi `compareTo(Name)`.

```text
$ javap -p Name
public final class Name implements java.lang.Comparable<Name> {
  public int compareTo(Name);
  public int compareTo(java.lang.Object);     // bridge: checkcast Name, rồi gọi compareTo(Name)
}
```

Gọi qua raw type với sai kiểu:

```java
Comparable raw = new Name("a");
raw.compareTo("x");   // ClassCastException: String cannot be cast to Name (từ bridge method)
```

- Gọi qua raw type sai kiểu: `ClassCastException` ném từ bridge, một dòng bạn không viết.
- Framework reflection (Spring, Hibernate, Jackson) lọc bằng `Method.isBridge()` để không xử lý một method hai lần.
::::

::::deep[Heap pollution và `@SafeVarargs`]
Heap pollution là biến kiểu `List<String>` trỏ tới object không thật sự có kiểu đó; lỗi chỉ lộ ra sau, ở một cast do compiler chèn. Compiler cảnh báo `unchecked` mỗi khi có khả năng này. Nguồn phổ biến: raw type và **varargs generic**, vì varargs là mảng mà không tạo được `T[]` thật:

```java
static <T> T[] toArray(T... args) { return args; }      // cảnh báo: possible heap pollution

static <T> T[] pickTwo(T a, T b, T c) {
    return toArray(a, b);   // T erase thành Object -> luôn tạo Object[]
}

String[] two = pickTwo("a", "b", "c");
// ClassCastException: [Ljava.lang.Object; cannot be cast to [Ljava.lang.String;
```

Trong `pickTwo` mảng varargs là `Object[]`, ra tới caller bị cast sang `String[]` thì nổ.

| `@SafeVarargs` | |
| --- | --- |
| Lời hứa | Method **không ghi** vào mảng varargs, **không để lộ** mảng ra ngoài; cảnh báo ở caller biến mất |
| Đặt được lên | Method không override được: `static`, `final`, `private` (từ Java 9), constructor |
| Ví dụ JDK | `List.of(E...)`, `Set.of(E...)`, `Arrays.asList(T...)`, `Stream.of(T...)` |

```java
@SafeVarargs
static <T> List<T> listOf(T... items) {
    return List.of(items);    // chỉ đọc mảng, List.of copy sang cấu trúc riêng
}
```

:::pitfall[Trả về mảng varargs generic gây `ClassCastException` ở caller]{level=senior}
`static <T> T[] toArray(T... a) { return a; }` trông vô hại. Nhưng gọi nó từ một method generic khác (`<T> T[] pickTwo(T a, T b, T c) { return toArray(a, b); }`) thì mảng được tạo là `Object[]`, và `String[] r = pickTwo("a", "b", "c")` ném `ClassCastException` ở caller.

Quy tắc: không bao giờ trả mảng varargs generic ra ngoài, không ghi vào nó. Chỉ khi giữ cả hai mới gắn `@SafeVarargs`; gắn sai chỉ tắt cảnh báo, không làm code an toàn.
:::
::::

::::deep[Erasure không xoá khai báo: attribute `Signature` và reflection]
Object không biết type argument của nó, nhưng **khai báo** vẫn giữ trong attribute `Signature` của file `.class`.

```java
class Holder {
    Map<String, List<Integer>> data;
}

Field f = Holder.class.getDeclaredField("data");
System.out.println(f.getGenericType());
// java.util.Map<java.lang.String, java.util.List<java.lang.Integer>>
```

Kiểu khai báo của field, tham số, kiểu trả về và kiểu cha (`class UserRepo extends BaseRepo<User>`) đọc bằng `Field.getGenericType()`, `Method.getGenericReturnType()`, `Class.getGenericSuperclass()`. Spring (`ResolvableType`), Jackson, Hibernate dựa vào đó để biết field `List<Address>` cần deserialize thành `Address`, và Spring biết inject gì vào `Repository<User>`. Đó cũng là nền của type token. Câu "generics bị xoá hoàn toàn lúc runtime" là sai, dù hay gặp cả trong tài liệu nhập môn.
::::

::::deep[Raw type và reifiable type]
Raw type (`List`, `Map`, `Comparable` không type argument) chỉ để tương thích code trước Java 5; dùng nó là tắt kiểm tra generic với biến đó. Raw type làm hỏng được cả collection đang được tham chiếu bằng kiểu đúng:

```java
List<String> strings = new ArrayList<>();
List raw = strings;          // được phép, không cảnh báo
raw.add(42);                 // cảnh báo unchecked, nhưng vẫn chạy
System.out.println(strings.size());   // 1

String s = strings.get(0);   // ClassCastException ở đây, xa chỗ gây lỗi
```

| Raw type hợp lệ | Khi buộc làm việc với code không type-safe |
| --- | --- |
| Class literal `List.class` (không có `List<String>.class`) | Bật `-Xlint:unchecked` |
| `instanceof` (dù `instanceof List<?>` rõ ý hơn) | `@SuppressWarnings("unchecked")` ở phạm vi nhỏ nhất, kèm comment vì sao an toàn |
| Thư viện cũ chưa generic | Bọc `Collections.checkedList(list, String.class)` để kiểm tra ngay lúc `add` |

Vì sao lỗi nổ ở chỗ đọc: `raw.add(42)` chỉ sinh cảnh báo unchecked, không lỗi. `Integer` nằm im trong list cho đến khi ai đó gọi `String s = strings.get(0)`. Lúc đó cast do compiler chèn mới ném `ClassCastException`, có thể ở module khác, nhiều giờ sau. Để tìm thủ phạm, tạm bọc list bằng `Collections.checkedList`: lỗi ném ngay tại lệnh `add` sai.

Kiểu **reifiable** là kiểu còn đủ thông tin lúc chạy; mảng, `instanceof` và cast có kiểm tra chỉ làm việc với nó.

| Reifiable | Không reifiable |
| --- | --- |
| Primitive (`int`), không generic (`String`, `Number`) | `List<String>`, `T` |
| Raw type (`List`) | `List<? extends Number>` |
| Chỉ unbounded wildcard (`List<?>`, `Map<?, ?>`) | `Map<String, T>` |
| Mảng có phần tử reifiable (`String[]`, `List<?>[]`) | |

- Mảng cần kiểm tra `ArrayStoreException`, nên `new List<?>[10]` được, `new List<String>[10]` thì không.
- Cast sang kiểu không reifiable (`(List<String>) obj`) là unchecked cast.
- Varargs kiểu không reifiable sinh cảnh báo heap pollution.
::::

::::deep[Type token: `Class<T>`, `Supplier<T>`, super type token và `TypeRef<T>` tự viết]
Method cần kiểu lúc chạy (tạo object, mảng, deserialize JSON) thì truyền kiểu vào như một giá trị.

**Class token**: truyền `Class<T>`, có `type.cast(obj)` (cast có kiểm tra) và `type.isInstance(obj)`. JDK dùng mẫu này ở `EnumMap(Class<K>)`, `Collections.checkedList(list, Class<E>)`, `ServiceLoader.load(Class<S>)`.

```java
static <T> T[] newArray(Class<T> type, int size) {
    @SuppressWarnings("unchecked")   // an toàn: Array.newInstance tạo đúng mảng T[]
    T[] array = (T[]) Array.newInstance(type, size);
    return array;
}

String[] names = newArray(String.class, 3);
```

**Factory**: thay `new T()` bằng `Supplier<T>`, gọn hơn reflection và truyền được constructor có tham số.

```java
static <T> T create(Supplier<? extends T> factory) { return factory.get(); }

StringBuilder sb = create(StringBuilder::new);
String[] arr = List.of("a", "b").toArray(String[]::new);   // IntFunction<T[]> cũng là một dạng factory
```

**Super type token**: `Class<T>` không biểu diễn được `List<User>`. Mẹo của Neal Gafter: tạo **anonymous subclass** của class generic trừu tượng; kiểu cha được ghi vào `.class` nên đọc lại được.

```java
// Jackson
List<User> users = objectMapper.readValue(json, new TypeReference<List<User>>() {});

// Spring RestClient / RestTemplate / WebClient
List<User> users = restClient.get().uri("/users")
        .retrieve()
        .body(new ParameterizedTypeReference<List<User>>() {});

// Gson
Type listType = new TypeToken<List<User>>() {}.getType();
```

Dấu `{}` bắt buộc: nó tạo anonymous subclass. Bỏ `{}` thì không compile (class abstract), nên không thể dùng sai một cách im lặng.

Tự viết super type token trong mười dòng:

```java
public abstract class TypeRef<T> {
    private final Type type;

    protected TypeRef() {
        ParameterizedType superType = (ParameterizedType) getClass().getGenericSuperclass();
        this.type = superType.getActualTypeArguments()[0];
    }

    public Type type() { return type; }
}

Type t = new TypeRef<Map<String, List<Integer>>>() {}.type();
// java.util.Map<java.lang.String, java.util.List<java.lang.Integer>>
```

Constructor đọc kiểu cha generic của chính anonymous class (`getGenericSuperclass()`), rồi lấy type argument đầu tiên.

:::pitfall[`objectMapper.readValue(json, List.class)` trả về list của `LinkedHashMap`, không phải `User`]{level=mid}
`List.class` không mang type argument, nên Jackson deserialize mỗi object thành `LinkedHashMap`; `ClassCastException: LinkedHashMap cannot be cast to User` chỉ nổ khi lấy phần tử ra. Sửa: `new TypeReference<List<User>>() {}`, `objectMapper.getTypeFactory().constructCollectionType(List.class, User.class)`, hoặc đọc thành `User[]`. Với `restTemplate.getForObject(url, List.class)` → dùng `ParameterizedTypeReference`.
:::

Chọn nhanh: `Class<T>` cho key theo kiểu, `Supplier<T>` để tạo object, super type token cho JSON và HTTP client.

| Cách | Mạnh | Yếu | Hợp khi |
| --- | --- | --- | --- |
| `Class<T>` | Có `cast`/`isInstance`, tạo mảng bằng `Array.newInstance` | Không biểu diễn được `List<User>` | Key theo kiểu, `EnumMap` |
| `Supplier<T>` / `IntFunction<T[]>` | Không reflection, compile-time safe | Chỉ tạo object, không hỏi "T là gì" | Tạo object |
| Super type token (`TypeReference`, `ParameterizedTypeReference`) | Giữ đủ kiểu lồng nhau | Phải tạo anonymous class, ra `java.lang.reflect.Type`, không cast an toàn như `Class<T>.cast` | Serialization, HTTP client |
::::

::::deep[Generics với record và sealed interface: `Result<T>`, `Pair<A, B>` và Spring]
Sealed interface cộng generic record cho một kiểu tổng (sum type) như `Result<T>`, và compiler kiểm tra `switch` đủ mọi dạng. Record có từ Java 16 (JEP 395), sealed interface từ Java 17 (JEP 409), record pattern trong `switch` từ Java 21 (JEP 440, JEP 441); cả hai thứ đầu đều có trong bản LTS Java 17.

```java
public sealed interface Result<T> permits Ok, Err {}
public record Ok<T>(T value) implements Result<T> {}
public record Err<T>(String message) implements Result<T> {}

static String describe(Result<Integer> result) {
    return switch (result) {
        case Ok<Integer>(Integer v) when v > 100 -> "big " + v;
        case Ok(var v) -> "ok " + v;              // Java 21 tự suy ra Ok<Integer>
        case Err(var message) -> "error: " + message;
    };
}
```

- `switch` **exhaustive**: `Result` sealed có đúng hai lớp con nên không cần `default`; thêm lớp con vào `permits` thì mọi `switch` thiếu case lỗi compile.
- Record pattern **suy ra type argument**: `case Ok(var v)` là `Ok<Integer>`, `v` kiểu `Integer`.

Hay gặp: kết quả validate, gọi service ngoài, event sourcing (`sealed interface OrderEvent`), `ApiResponse<T>`. Chọn: exception cho lỗi bất thường, phải dừng request; `Result<T>` khi thất bại là chuyện bình thường. Xem thêm [Exception trong Java](/posts/exception-trong-java).

| Lỗi nghiệp vụ | Exception | `Result<T>` sealed |
| --- | --- | --- |
| Lan truyền | Tự lan lên, gom ở `@RestControllerAdvice` | Truyền tay qua từng tầng (`map`/`flatMap`) |
| Chữ ký method | Không cho biết thất bại thế nào (unchecked) | Lỗi nằm trong kiểu trả về, `switch` buộc xử lý đủ |
| Rollback | Tích hợp `@Transactional` | Không tự kích hoạt |
| Chi phí | Tạo stack trace nếu dùng thường xuyên | Rẻ |
| Dùng cho | Lỗi bất thường, phải dừng request | "Thất bại là bình thường": validate hàng loạt, gọi đối tác, parse từng dòng |

`Err<T>` không dùng `T` trong field nào, nhưng vẫn phải có `T` để là `Result<T>`. Nếu muốn lỗi cũng có kiểu, dùng `Result<T, E>`.

**Generic record**: một cặp giá trị không cần viết `equals/hashCode/toString`:

```java
public record Pair<A, B>(A first, B second) {
    public static <A, B> Pair<A, B> of(A first, B second) { return new Pair<>(first, second); }

    public <C> Pair<A, C> withSecond(C newSecond) { return new Pair<>(first, newSecond); }
}

Pair<String, Integer> p = Pair.of("age", 30);
Pair<String, Boolean> q = p.withSecond(true);
```

Trong Spring bạn dùng generics hằng ngày mà ít để ý: `JpaRepository<User, Long>` (xem [ORM và JPA](/posts/orm-va-jpa)), `ResponseEntity<UserDto>`, `Optional<T>`, `Page<T>`. Spring còn **inject theo generic type**: nếu có `Validator<User>` và `Validator<Order>` là hai bean, `@Autowired Validator<User> v` sẽ nhận đúng bean đầu, nhờ đọc metadata khai báo trong `.class` (xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection)).
::::

## 5. Làm việc với AI

**Ý chính:** AI viết chữ ký generic trông đúng và compile được; phần bạn tự kiểm là chỗ kiểu bị lách (raw type, unchecked cast, type token chứa `T`) và chữ ký có quá cứng không.

**Giao cho AI:** chuyển code raw type sang generic, viết chữ ký PECS, sinh test gọi API với `List<Integer>`, `List<Number>` và list trộn kiểu.

**Tự kiểm trong code AI viết:**

- [ ] Build với `-Xlint:unchecked` không có cảnh báo mới; `@SuppressWarnings("unchecked")` chỉ ở phạm vi nhỏ nhất, kèm comment vì sao an toàn.
- [ ] Không còn raw type ngoài class literal (`List.class`).
- [ ] Tham số chỉ đọc là `? extends`, chỉ ghi là `? super`; kiểu trả về không có wildcard.
- [ ] Type token luôn là kiểu cụ thể: không có `readValue(json, List.class)`, không có `TypeReference<List<T>>`.
- [ ] `@SafeVarargs` chỉ trên method không ghi vào và không trả mảng varargs.
- [ ] Không có `<T>` ở class mà chỉ một method dùng.

**Prompt mẫu:**

```text
Dưới đây là các method tiện ích generic trong module billing.
1. Với từng tham số, cho biết method đọc, ghi hay cả hai; đề xuất chữ ký theo PECS.
2. Liệt kê mọi raw type, unchecked cast và @SuppressWarnings; với mỗi cái, nêu vì sao an toàn hoặc cách bỏ.
3. Chỉ ra chỗ nào cần kiểu lúc chạy (JSON, mảng, new T) và type token nào đang dùng.
4. Viết test JUnit gọi từng method với List<Integer> khi tham số là số, và với list trộn kiểu.
Chưa sửa code cho tới khi tôi duyệt danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** duyệt helper AI viết, chọn chữ ký, đọc một sự cố heap pollution.

### Bài 1: Duyệt helper `readList` AI viết

AI viết helper dùng chung kèm mô tả "type-safe, dùng TypeReference nên không mất kiểu". Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
static <T> List<T> readList(String json) throws IOException {
    return MAPPER.readValue(json, new TypeReference<List<T>>() {});
}

List<Order> orders = readList(body);
Order first = orders.get(0);
```

::::deep[Lời giải Bài 1: `T` bên trong type token]
Lỗi: anonymous subclass ghi vào `.class` đúng khai báo `List<T>`, trong đó `T` là **biến kiểu** chứ không phải `Order`. Mỗi lần gọi đều dùng cùng một class ẩn danh, nên không có cách nào biết `T` của lần gọi này. Jackson không biết `T` là gì, coi như `Object`, và trả list `LinkedHashMap`. Kiểm bằng `TypeRef` tự viết ở mục 4:

```java
static <T> Type tokenFor() { return new TypeRef<List<T>>() {}.type(); }
System.out.println(Main.<String>tokenFor());   // java.util.List<T>, không phải List<String>
```

Test chứng minh: `assertInstanceOf(Order.class, readList(json).get(0))` đỏ với `LinkedHashMap`. Chỉ test `size()` thì vẫn xanh, đó là lý do lỗi lọt.

Sửa: bắt caller truyền kiểu cụ thể vào.

```java
static <T> List<T> readList(String json, Class<T> type) throws IOException {
    JavaType listType = MAPPER.getTypeFactory().constructCollectionType(List.class, type);
    return MAPPER.readValue(json, listType);
}
// hoặc nhận thẳng TypeReference<List<T>> do caller tạo: readList(json, new TypeReference<List<Order>>() {})
```
::::

### Bài 2: Chọn giữa hai chữ ký `calculateTotalPrice`

`InventoryItem<T>` có mã là số (`1001`) hoặc SKU chuỗi (`"SKU12345"`). Cần tính tổng giá một list chứa cả hai loại: 1500 và 1200 ra `Total price: 2700.0`. AI đưa hai phương án:

```java
// A
static <T> BigDecimal calculateTotalPrice(List<InventoryItem<T>> items)
// B
static BigDecimal calculateTotalPrice(Collection<? extends InventoryItem<?>> items)
```

Chọn một, giải thích, rồi nói khi nào `T` lại là lựa chọn đúng.

:::pitfall[`List<Box<T>>` không nhận list trộn `Box<Integer>` và `Box<String>`]{level=mid}
Chữ ký `static <T> double total(List<InventoryItem<T>> items)` buộc mọi phần tử có **cùng** `T`. Một `List<InventoryItem<?>>` chứa cả item mã số lẫn item mã chuỗi sẽ không truyền vào được (`method cannot be applied to given types`).

Nếu method không cần biết `T`, dùng `Collection<? extends InventoryItem<?>>`: nhận cả list trộn lẫn list đồng nhất `List<InventoryItem<Integer>>`.
:::

::::deep[Lời giải Bài 2: chọn B; code đầy đủ, output và giải thích]
Chọn **B**: hàm tính tổng chỉ đọc (producer) và không quan tâm kiểu mã. **A** (đề gốc hay viết `static <T> double calculateTotalPrice(List<InventoryItem<T>> items)`) buộc mọi phần tử cùng một `T`, nên không nhận list chứa cả `InventoryItem<Integer>` lẫn `InventoryItem<String>`. Đề đầy đủ: class `InventoryItem<T>` có mã, tên, giá; `InventoryUtils.printItemInfo` in theo dạng `ID: ..., Name: ..., Price: ...`; `calculateTotalPrice` tính tổng. `T` đúng chỗ khi nó **liên kết** hai vị trí, như `findById` dưới đây. Chạy được bằng `java Main.java`:

```java
import java.math.BigDecimal;
import java.util.*;

public class Main {
    public static void main(String[] args) {
        List<InventoryItem<?>> items = List.of(
                new InventoryItem<>(1001, "Laptop Dell", new BigDecimal("1500.0")),
                new InventoryItem<>("SKU12345", "iPhone 15", new BigDecimal("1200.0")));

        items.forEach(InventoryUtils::printItemInfo);    // capture: mỗi phần tử có T riêng
        System.out.println("Total price: " + InventoryUtils.calculateTotalPrice(items));

        List<InventoryItem<Integer>> laptops = List.of(
                new InventoryItem<>(1, "ThinkPad", new BigDecimal("1100.50")),
                new InventoryItem<>(2, "MacBook", new BigDecimal("1999.99")));
        System.out.println("Laptops total: " + InventoryUtils.calculateTotalPrice(laptops));
        System.out.println("Find 2: " + InventoryUtils.findById(laptops, 2).map(InventoryItem::getName).orElse("none"));
        // InventoryUtils.findById(laptops, "2");   // lỗi compile: T không thể vừa là Integer vừa là String
    }
}

final class InventoryItem<T> {
    private final T id;                 // mã là định danh: không cho đổi sau khi tạo
    private String name;
    private BigDecimal price;

    InventoryItem(T id, String name, BigDecimal price) {
        this.id = Objects.requireNonNull(id, "id");
        setName(name);
        setPrice(price);
    }

    T getId() { return id; }
    String getName() { return name; }
    BigDecimal getPrice() { return price; }

    void setName(String name) { this.name = Objects.requireNonNull(name, "name"); }

    void setPrice(BigDecimal price) {
        if (price.signum() < 0) throw new IllegalArgumentException("price must be >= 0");
        this.price = price;
    }
}

final class InventoryUtils {
    private InventoryUtils() {}

    // Đúng chữ ký đề yêu cầu: generic method, T suy ra từ đối số
    static <T> void printItemInfo(InventoryItem<T> item) {
        System.out.printf("ID: %s, Name: %s, Price: %s%n", item.getId(), item.getName(), item.getPrice());
    }

    // producer, không quan tâm kiểu id -> ? extends InventoryItem<?>
    static BigDecimal calculateTotalPrice(Collection<? extends InventoryItem<?>> items) {
        BigDecimal total = BigDecimal.ZERO;
        for (InventoryItem<?> item : items) total = total.add(item.getPrice());
        return total;
    }

    // ở đây T thật sự liên kết hai tham số: id cần tìm phải cùng kiểu với id của item
    static <T> Optional<InventoryItem<T>> findById(Collection<InventoryItem<T>> items, T id) {
        for (InventoryItem<T> item : items) {
            if (item.getId().equals(id)) return Optional.of(item);
        }
        return Optional.empty();
    }
}
```

Output khi chạy với JDK 21:

```text
ID: 1001, Name: Laptop Dell, Price: 1500.0
ID: SKU12345, Name: iPhone 15, Price: 1200.0
Total price: 2700.0
Laptops total: 3100.49
Find 2: MacBook
```

- `calculateTotalPrice` nhận được cả `List<InventoryItem<?>>` (list trộn) lẫn `List<InventoryItem<Integer>>` (list đồng nhất): `? extends InventoryItem<?>` là producer (chỉ đọc ra) và không quan tâm kiểu mã.
- `printItemInfo` giữ chữ ký generic. Lời gọi `items.forEach(InventoryUtils::printItemInfo)` vẫn compile dù phần tử là `InventoryItem<?>`, vì compiler "capture" kiểu chưa biết thành một `T` cho từng lần gọi. Vì `T` chỉ xuất hiện một lần trong chữ ký, viết `printItemInfo(InventoryItem<?> item)` là tương đương và gọn hơn.
- `findById` là chỗ `T` thật sự cần: nó buộc kiểu id cần tìm phải trùng kiểu id của item, nên `findById(laptops, "2")` bị chặn ngay lúc compile.
- Giá dùng `BigDecimal` thay vì `double` để tổng tiền không bị sai số làm tròn; `new BigDecimal("1500.0")` in ra đúng `1500.0`.

Một senior sẽ cải thiện thêm:

- Bỏ setter của `price` và `name`: item bất biến, đổi giá thì tạo bản mới hoặc ghi lịch sử giá.
- Dùng `record InventoryItem<T>(T id, String name, BigDecimal price)` với compact constructor để validate.
- Cân nhắc lại việc cho mã có hai kiểu: trong hệ thống thật, một kiểu `Sku` riêng (record bọc `String`) rõ nghĩa hơn generic `T`.
::::

### Bài 3: Đọc sự cố báo cáo doanh thu

Báo cáo đêm lỗi 3 lần trong tuần, mỗi lần sau khi chạy job nhập file CSV cũ. Log:

```text
java.lang.ClassCastException: class java.lang.String cannot be cast to class billing.Invoice
    at billing.ReportService.sumTotals(ReportService.java:41)
    at billing.NightlyReport.run(NightlyReport.java:18)
```

Dòng 41 là `for (Invoice inv : invoices)`, file không ai sửa trong 6 tháng. Tuần trước có merge `LegacyCsvImporter.importInto(List rows)`. Chẩn đoán, nêu việc làm trong 15 phút và cách sửa gốc.

::::deep[Lời giải Bài 3: heap pollution từ raw type]
Chẩn đoán: **heap pollution**. `importInto(List rows)` nhận `List<Invoice>` qua raw type và `add` chuỗi vào; compiler chỉ cảnh báo unchecked. Cast do compiler chèn ở vòng `for` của `ReportService` mới phát hiện, nên stack trace chỉ sai chỗ.

Trong 15 phút: tạm bọc list bằng `Collections.checkedList(invoices, Invoice.class)` trước khi truyền vào importer. Lỗi sẽ ném ngay ở lệnh `add` sai, với thông báo dạng `Attempt to insert class java.lang.String element into collection with element type class billing.Invoice`, và stack trace trỏ đúng vào importer. Tắt job nhập nếu cần chạy lại báo cáo.

Sửa gốc: đổi chữ ký thành `importInto(Collection<? super Invoice> rows)` và parse từng dòng CSV thành `Invoice` (hoặc `Result<Invoice>` cho dòng lỗi). Thêm `-Xlint:unchecked -Werror` vào build để cảnh báo unchecked thành lỗi.
::::

::::deep[Luyện thêm: sửa bốn chữ ký quá cứng]
Các chữ ký sau compile được nhưng quá cứng. Sửa để chúng nhận được mọi đối số hợp lý.

```java
// Trước
static double average(List<Number> nums)
static <T> void addAll(List<T> target, List<T> source)
static <T> T maxBy(List<T> items, Comparator<T> cmp)
static <T> void forEachMatching(List<T> src, Predicate<T> p, Consumer<T> action)
```

Lời giải:

```java
static double average(Collection<? extends Number> nums) {
    if (nums.isEmpty()) throw new IllegalArgumentException("empty");
    double sum = 0;
    for (Number n : nums) sum += n.doubleValue();
    return sum / nums.size();
}

static <T> void addAll(Collection<? super T> target, Collection<? extends T> source) {
    for (T t : source) target.add(t);
}

static <T> T maxBy(Collection<? extends T> items, Comparator<? super T> cmp) {
    Iterator<? extends T> it = items.iterator();
    if (!it.hasNext()) throw new NoSuchElementException();
    T best = it.next();
    while (it.hasNext()) {
        T x = it.next();
        if (cmp.compare(x, best) > 0) best = x;
    }
    return best;
}

static <T> void forEachMatching(Iterable<? extends T> src,
                                Predicate<? super T> p,
                                Consumer<? super T> action) {
    for (T t : src) if (p.test(t)) action.accept(t);
}

average(List.of(1, 2, 3, 4));                         // List<Integer>
average(Set.of(1.5, 2.5));                            // Set<Double>
Comparator<Object> byString = Comparator.comparing(Object::toString);
Integer m = maxBy(List.of(3, 12, 9), byString);       // 9 (so theo chuỗi)
forEachMatching(List.of(1, 2, 3, 4),
        (Number n) -> n.intValue() % 2 == 0,
        (Object o) -> System.out.println("even " + o));
```

Ngoài wildcard, chữ ký mới còn nới `List` thành `Collection`/`Iterable`: chỉ yêu cầu đúng khả năng mà method dùng tới.
::::

::::deep[Luyện thêm: `LruCache<K, V>` với chữ ký PECS]
Đề: viết `LruCache<K, V>` giới hạn số phần tử, loại phần tử lâu không dùng nhất khi đầy, có `getOrCompute(key, loader)`. Mục đích chính là luyện chữ ký PECS cho `loader` và `putAll`.

```java
final class LruCache<K, V> {
    private final int capacity;
    private final LinkedHashMap<K, V> map;

    LruCache(int capacity) {
        if (capacity <= 0) throw new IllegalArgumentException("capacity must be > 0");
        this.capacity = capacity;
        // accessOrder = true: mỗi lần get/put, phần tử được đưa về cuối
        this.map = new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
                return size() > LruCache.this.capacity;
            }
        };
    }

    Optional<V> get(K key) { return Optional.ofNullable(map.get(key)); }
    void put(K key, V value) { map.put(key, value); }

    V getOrCompute(K key, Function<? super K, ? extends V> loader) {
        return map.computeIfAbsent(key, loader);
    }

    void putAll(Map<? extends K, ? extends V> other) { map.putAll(other); }
}

LruCache<String, Integer> cache = new LruCache<>(2);
cache.getOrCompute("a", String::length);
cache.getOrCompute("bb", String::length);
cache.get("a");                            // "a" vừa được dùng
cache.getOrCompute("ccc", String::length); // đầy -> loại "bb"
Function<Object, Integer> hash = Object::hashCode;
cache.getOrCompute("d", hash);             // Function<Object, Integer> dùng được nhờ ? super K
```

Lưu ý: cache này **không thread-safe**. Trong production dùng Caffeine (hoặc `Collections.synchronizedMap` nếu tải nhẹ); đừng tự viết cache đồng thời.
::::

::::deep[Luyện thêm: `Result<T>` với `map`, `flatMap`, `orElse`]
Đề: mở rộng `Result<T>` sealed với `map`, `flatMap`, `orElse`, rồi dùng để parse một chuỗi thành số dương và nhân đôi, không dùng exception để báo lỗi.

```java
sealed interface Result<T> permits Result.Ok, Result.Err {
    record Ok<T>(T value) implements Result<T> {}
    record Err<T>(String error) implements Result<T> {}

    static <T> Result<T> ok(T value) { return new Ok<>(value); }
    static <T> Result<T> err(String error) { return new Err<>(error); }

    default <R> Result<R> map(Function<? super T, ? extends R> f) {
        return switch (this) {
            case Ok<T>(T v) -> new Ok<>(f.apply(v));
            case Err<T>(String e) -> new Err<>(e);
        };
    }

    default <R> Result<R> flatMap(Function<? super T, ? extends Result<? extends R>> f) {
        return switch (this) {
            case Ok<T>(T v) -> narrow(f.apply(v));
            case Err<T>(String e) -> new Err<>(e);
        };
    }

    default T orElse(T fallback) {
        return this instanceof Ok<T>(T v) ? v : fallback;
    }

    // An toàn vì Result bất biến: chỉ đọc T ra, không bao giờ ghi T vào
    @SuppressWarnings("unchecked")
    private static <R> Result<R> narrow(Result<? extends R> r) { return (Result<R>) r; }
}

static Result<Integer> parse(String s) {
    try { return Result.ok(Integer.parseInt(s)); }
    catch (NumberFormatException e) { return Result.err("not a number: " + s); }
}
static Result<Integer> positive(int n) {
    return n > 0 ? Result.ok(n) : Result.err("not positive: " + n);
}

parse("42").flatMap(Main::positive).map(n -> n * 2);    // Ok[value=84]
parse("-3").flatMap(Main::positive).map(n -> n * 2);    // Err[error=not positive: -3]
parse("abc").flatMap(Main::positive).map(n -> n * 2);   // Err[error=not a number: abc]
Result<Number> widened = parse("5").flatMap(Main::positive);   // nhờ ? extends R
```

- `Function<? super T, ? extends R>` là PECS (hàm nhận `T`, trả ra `R`).
- `flatMap` nhận hàm trả `Result<? extends R>` để một hàm trả `Result<Integer>` dùng được khi cần `Result<Number>`.
- Cast trong `narrow` là unchecked nhưng an toàn vì `Result` là immutable và chỉ "sản xuất" `T`. Đây chính là lập luận mà các ngôn ngữ có declaration-site variance (Kotlin `out T`) để compiler tự làm.
::::

::::deep[Luyện thêm: container dị kiểu type-safe với `Key<T>`]
Đề: viết một `Context` lưu nhiều giá trị khác kiểu (số lần retry là `Integer`, user là `String`...) mà lấy ra không cần cast và không thể lấy sai kiểu. Ý tưởng (từ *Effective Java*, "typesafe heterogeneous container"): đưa type parameter lên **key** thay vì lên container.

```java
final class Key<T> {
    final String name;
    final Class<T> type;

    private Key(String name, Class<T> type) { this.name = name; this.type = type; }

    static <T> Key<T> of(String name, Class<T> type) { return new Key<>(name, type); }
}

final class Context {
    private final Map<Key<?>, Object> values = new HashMap<>();

    <T> void put(Key<T> key, T value) {
        values.put(key, key.type.cast(value));   // cast có kiểm tra, chặn raw type lách luật
    }

    <T> Optional<T> get(Key<T> key) {
        return Optional.ofNullable(key.type.cast(values.get(key)));
    }
}

Key<Integer> RETRIES = Key.of("retries", Integer.class);
Key<String> USER = Key.of("user", String.class);

Context ctx = new Context();
ctx.put(RETRIES, 3);
ctx.put(USER, "vinh");
int retries = ctx.get(RETRIES).orElse(0);   // không cast
// ctx.put(RETRIES, "three");               // lỗi compile
```

`Map<Key<?>, Object>` bên trong không type-safe, nhưng API public đảm bảo mỗi giá trị luôn khớp kiểu key của nó, và `Class.cast` kiểm tra lại lúc chạy. Spring dùng ý tưởng tương tự ở `AttributeAccessor`, Netty ở `AttributeKey<T>`, Reactor ở `Context`.
::::

::::deep[Luyện thêm: record giao dịch generic có bound]
Đề: viết class generic với ba type parameter cho mã giao dịch, số tiền và trạng thái. Mã là số hoặc chuỗi, số tiền là số nguyên hoặc số thực, trạng thái là chuỗi hoặc enum; tạo vài object và in ra.

Dùng record cho gọn, thêm bound `AMOUNT extends Number` để không ai truyền nhầm `String` làm số tiền, và kiểm tra null trong compact constructor.

```java
enum TxStatus { PENDING, SUCCESS, FAILED }

record Transaction<ID, AMOUNT extends Number, STATUS>(ID id, AMOUNT amount, STATUS status) {
    Transaction {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(amount, "amount");
        Objects.requireNonNull(status, "status");
    }
}

var t1 = new Transaction<>(1001L, new BigDecimal("250000.50"), TxStatus.SUCCESS);
var t2 = new Transaction<>("TX-ABC", 99, "FAILED");
System.out.println(t1);   // Transaction[id=1001, amount=250000.50, status=SUCCESS]
```

Nhận xét khi review: ba type parameter là quá nhiều cho một model nghiệp vụ thật. Tiền nên luôn là `BigDecimal` (không dùng `double`), trạng thái nên luôn là enum. Generics hợp với **cấu trúc dữ liệu và hạ tầng** (container, repository, cache); model nghiệp vụ nên có kiểu cụ thể. Bound `AMOUNT extends Number` ít nhất chặn được lỗi rõ ràng nhất.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao `List<Integer>` không phải `List<Number>`, còn `Integer[]` là `Number[]`.
- [ ] Chọn `? extends`, `? super` hay `T` cho từng tham số theo PECS; không trả về kiểu có wildcard.
- [ ] Kể được bốn việc của compiler (kiểm tra, erase, chèn cast, sinh bridge) và các thứ erasure cấm.
- [ ] Biết `ClassCastException` có thể nổ ở dòng bạn không viết, và dùng `Collections.checkedList` để tìm chỗ ghi sai.
- [ ] Chọn `Class<T>`, `Supplier<T>` hay `TypeReference` (nhớ `{}`) khi cần kiểu lúc chạy.
- [ ] Duyệt code AI viết: không raw type, không `TypeReference<List<T>>`, unchecked cast nào cũng có lý do.

::::deep[Tham khảo]
Kiểm tra tháng 11/2026.

- [JLS 16, §15.20.2: toán tử `instanceof`](https://docs.oracle.com/javase/specs/jls/se16/html/jls-15.html#jls-15.20.2) (bỏ yêu cầu reifiable từ Java SE 16)
- [JLS 9, §9.6.4.7: `@SafeVarargs`](https://docs.oracle.com/javase/specs/jls/se9/html/jls-9.html#jls-9.6.4.7) (cho phép trên method `private`)
- [JEP 395: Records](https://openjdk.org/jeps/395) (Java 16) · [JEP 409: Sealed Classes](https://openjdk.org/jeps/409) (Java 17) · [JEP 440: Record Patterns](https://openjdk.org/jeps/440) và [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441) (Java 21)
- [C#: Generics in the runtime](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/generics/generics-in-the-run-time) · [Go 1.18 release notes](https://go.dev/doc/go1.18)
- Joshua Bloch, *Effective Java* (PECS, typesafe heterogeneous container)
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
