---
title: "Generics trong Java: type erasure, raw type và type token"
description: "Compiler làm gì với generics, hệ quả của type erasure, bridge method, heap pollution và @SafeVarargs, raw type, reifiable type, type token như Jackson TypeReference, và generics với record, sealed interface."
date: 2026-11-17
area: java-core
level: senior
kind: concept
series: backend-fundamentals
tags: [type-erasure, bridge-method, heap-pollution, raw-type, type-token, sealed-interface]
---

> Cụm bài **Generics trong Java**: [1. Generic class, method, bounded type](/posts/generics-trong-java) · [2. Wildcard và PECS](/posts/generics-wildcard-va-pecs) · **3. Type erasure và type token**

Phần 1 và 2 nói về những gì generics kiểm tra lúc **compile**; bài này trả lời câu senior hay hỏi: lúc **chạy** generics còn lại gì? Bạn sẽ giải thích được type erasure, lấy lại kiểu bằng type token và dùng generics với record, sealed interface (Java 17–21). Nên đọc [phần 1](/posts/generics-trong-java) và [phần 2](/posts/generics-wildcard-va-pecs) trước.

:::summary
- Erasure: kiểm tra kiểu xong, compiler thay `T` bằng bound (hoặc `Object`) và chèn cast.
- Lúc chạy, `ArrayList<String>` và `ArrayList<Integer>` là cùng một class.
- Hệ quả: không có `List<int>`, `new T()`, `new T[n]`, `instanceof List<String>` trên `Object`.
- Bridge method: compiler tự sinh để overriding vẫn đúng sau erasure.
- Erasure xoá type argument khỏi **object**, không xoá khỏi **khai báo** trong `.class`; type token dựa vào đó.
- Đánh đổi: tương thích ngược với code trước Java 5, trả giá bằng các hạn chế trên.
- Bẫy số 1: raw type và unchecked cast làm `ClassCastException` nổ ở chỗ đọc, xa chỗ ghi sai.

**Hình dung:** type argument như nhãn dán trên thùng hàng. Nhãn được soát kỹ lúc nhập kho (compile) rồi bị bóc khỏi thùng, nhưng sổ kho (khai báo trong file `.class`) vẫn ghi thùng nào chứa gì.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  S["List#lt;String#gt;"] -->|compiler kiểm tra| E[Erasure]
  E --> B["T → bound/Object + cast"]
  E --> BR[Bridge method]
  E --> RT["Runtime: cùng một class"]
  RT --> L["Không new T(), List#lt;int#gt;, instanceof"]
  E --> D["Khai báo trong .class còn giữ"]
  D --> TT[Type token]
  RAW["Raw type / unchecked cast"] -.->|bẫy| CCE["ClassCastException ở chỗ đọc"]
```

::::sheet
### Compiler làm gì với generics
**Type erasure**: compiler kiểm tra kiểu đầy đủ, rồi thay `T` bằng bound (hoặc `Object`) và tự chèn cast. Java chọn cách này để **tương thích ngược** với code trước Java 5.

```mermaid
flowchart TD
  A["List#lt;String#gt; trong source"] --> B["Kiểm tra kiểu đầy đủ"]
  B --> C["T thành bound hoặc Object"]
  C --> D["Chèn checkcast khi đọc"]
  C --> E["Sinh bridge method nếu cần"]
  D --> F["Runtime: ArrayList#lt;String#gt; = ArrayList#lt;Integer#gt;"]
```

### Những gì erasure cấm
Lúc chạy không biết `T` là gì, nên mọi thao tác cần kiểu thật đều không làm được. Mỗi hạn chế có cách thay thế.

| Không làm được | Thay bằng |
| --- | --- |
| `List<int>` | `List<Integer>`, `IntStream`, `int[]` |
| `new T()` | `Supplier<T>` hoặc `Class<T>` |
| `new T[n]` | `Array.newInstance`, `toArray(String[]::new)` |
| Overload chỉ khác type argument | Đặt tên method khác nhau |

### Raw type và heap pollution
**Raw type** (`List` không type argument) tắt kiểm tra generic. Kết quả là **heap pollution**: `ClassCastException` xảy ra ở chỗ đọc, xa chỗ ghi sai.

```java
List<String> strings = new ArrayList<>();
List raw = strings;   // không cảnh báo
raw.add(42);          // chỉ cảnh báo unchecked
String s = strings.get(0);   // ClassCastException
// tìm thủ phạm: Collections.checkedList(
//   list, String.class) ném ngay ở add sai
```

### Erasure không xoá khai báo
Object không biết type argument của nó, nhưng **khai báo** (field, method, kiểu cha) vẫn nằm trong attribute `Signature` của file `.class`, đọc được bằng reflection.

- `Field.getGenericType()` in đủ `Map<String, List<Integer>>`
- Spring dựa vào đó để inject `Repository<User>`
- Bridge method: compiler sinh để override đúng sau erasure
- `Method.isBridge()` giúp framework lọc bridge method

### Lấy lại kiểu lúc runtime
Khi thật sự cần kiểu lúc chạy, **truyền kiểu vào như một giá trị**. `Class<T>` không biểu diễn được `List<User>`, nên cần **super type token**.

| Cách | Hợp khi |
| --- | --- |
| `Class<T>` | Tạo mảng, `cast`, `isInstance` |
| `Supplier<T>` | Chỉ cần tạo object, không reflection |
| `new TypeReference<List<User>>() {}` | Deserialize JSON, HTTP client |

### Ghi nhớ
- Lúc chạy, `ArrayList<String>` và `ArrayList<Integer>` là cùng một class.
- Reifiable: kiểu còn đầy đủ lúc chạy, như `String`, `List<?>`.
- `@SafeVarargs` chỉ khi không ghi, không để lộ mảng varargs.
- Sealed `Result<T>` cho lỗi "bình thường", exception cho lỗi bất thường.
### Điểm phỏng vấn
- Type erasure là gì? → Kiểm tra kiểu lúc compile, xoá type argument khỏi bytecode.
- Vì sao không `new T()`? → Runtime không biết `T`; truyền `Supplier<T>`.
- Bridge method để làm gì? → Giữ overriding đúng sau erasure.
### Lỗi thường gặp
- `readValue(json, List.class)` trả list `LinkedHashMap`, không phải `User`.
- Quên `{}` sau `TypeReference`: không tạo anonymous subclass.
- Trả mảng varargs generic ra ngoài: `Object[]` cast sang `String[]` sẽ lỗi.
::::
## 1. Type erasure

**Ý chính:** compiler kiểm tra kiểu đầy đủ rồi bỏ type argument khỏi bytecode; gần như mọi hạn chế "lạ" của generics suy ra từ đây.

### 1.1. Compiler làm gì với generics

| Bước | javac làm gì |
| --- | --- |
| 1 | Kiểm tra kiểu với đầy đủ thông tin generics |
| 2 | Thay type parameter bằng **erasure**: bound đầu tiên (`<T extends Number>` thành `Number`) hoặc `Object`; `List<String>` thành `List` |
| 3 | Chèn `checkcast` (lệnh ép kiểu có kiểm tra) ở chỗ cần kiểu cụ thể |
| 4 | Sinh **bridge method** khi cần giữ đa hình (1.3) |

Lúc chạy, `ArrayList<String>` và `ArrayList<Integer>` là **cùng một class**:

```java
new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass()   // true
```

Java chọn erasure để tương thích ngược với code trước Java 5; cái giá là các hạn chế ở 1.2.

::::deep[Bytecode `javap -c` sau erasure và vì sao Java không giữ kiểu như C#]
Ví dụ `String first(List<String> l) { return l.get(0); }` sau khi compile, nhìn bằng `javap -c`:

```text
invokeinterface #7,  2   // InterfaceMethod java/util/List.get:(I)Ljava/lang/Object;
checkcast       #13      // class java/lang/String
```

`List.get` trả về `Object` ở bytecode; cast sang `String` là do compiler chèn vào.

Vì sao Java chọn erasure thay vì giữ kiểu ở runtime như C#? Generics ra đời ở Java 5 (2004), khi đã có hàng triệu dòng code dùng collection không generic. Erasure cho phép code mới và code cũ, thư viện cũ và thư viện mới chạy chung với nhau mà không phải biên dịch lại, và không cần đổi JVM.
::::

### 1.2. Hệ quả của erasure

| Không làm được | Vì sao | Thay bằng |
| --- | --- | --- |
| `List<int>` | Primitive không phải `Object` | `List<Integer>`, `IntStream`, `int[]`, thư viện primitive collection |
| `new T()` | Không biết `T` là class nào | `Supplier<T>` hoặc `Class<T>` |
| `new T[n]`, `new List<String>[n]` | Mảng cần kiểu phần tử thật | `Array.newInstance(type, n)`, `toArray(String[]::new)`, `List` |
| `obj instanceof List<String>` (với `obj` là `Object`) | Không phân biệt được `List<String>` và `List<Integer>` | `obj instanceof List<?>`, rồi kiểm tra từng phần tử |
| `static T field` | Dùng chung cho mọi `Box<String>`, `Box<Integer>` | Đưa `T` xuống generic method static |
| `class MyEx<T> extends Exception`, `catch (T e)` | `catch` quyết định bằng kiểu thật lúc chạy | Exception không generic, dữ liệu để trong field |
| Overload `f(List<String>)` và `f(List<Integer>)` | Cùng erasure `f(List)` | Đặt tên khác nhau |

::::deep[Ngoại lệ của `instanceof` từ Java 16 và lỗi overload trùng erasure]
Từ Java 16, pattern matching cho phép `instanceof List<String> ls` **khi compiler chứng minh được nó an toàn**, tức kiểu tĩnh đã là `Collection<String>` hay `List<String>`. Với `Object` thì vẫn lỗi `Object cannot be safely cast to List<String>`.

:::pitfall[Hai overload chỉ khác type argument không compile được]{level=mid}
```java
void save(List<String> names) { }
void save(List<Integer> ids) { }   // error: name clash ... have the same erasure
```
Sau erasure cả hai đều là `save(List)`, mà một class không thể có hai method trùng chữ ký. Overloading dựa trên số lượng và kiểu đã erase của tham số, không dựa trên type argument. Sửa bằng tên rõ nghĩa (`saveNames`, `saveIds`), thường cũng dễ đọc hơn.
:::
::::

### 1.3. Bridge method

**Ý chính:** erasure có thể làm hỏng overriding, nên compiler sinh thêm một method cầu nối.

```java
public final class Name implements Comparable<Name> {
    private final String value;
    public Name(String value) { this.value = value; }

    @Override
    public int compareTo(Name other) { return value.compareTo(other.value); }
}
```

Sau erasure, `Comparable` có `compareTo(Object)` còn class có `compareTo(Name)`: hai chữ ký khác nhau. Compiler sinh **bridge method** synthetic `compareTo(Object)`, cast tham số sang `Name` rồi gọi `compareTo(Name)`.

- Gọi qua raw type sai kiểu: `ClassCastException` ném từ bridge, một dòng bạn không viết.
- Framework reflection (Spring, Hibernate, Jackson) lọc bằng `Method.isBridge()` để không xử lý một method hai lần.

::::deep[Bridge method nhìn bằng `javap -p` và `ClassCastException` ném từ bridge]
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
::::

### 1.4. Heap pollution và `@SafeVarargs`

**Ý chính:** heap pollution là biến kiểu `List<String>` trỏ tới object không thật sự có kiểu đó; lỗi chỉ lộ ra sau, ở một cast do compiler chèn.

Compiler cảnh báo `unchecked` mỗi khi có khả năng này. Nguồn phổ biến: raw type (mục 2) và **varargs generic**, vì varargs là mảng mà không tạo được `T[]` thật:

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

::::deep[`@SafeVarargs` dùng đúng và bẫy trả mảng varargs ra ngoài]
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

### 1.5. Erasure không xoá hết mọi thứ

**Ý chính:** object không biết type argument của nó, nhưng **khai báo** vẫn giữ trong attribute `Signature` của file `.class`.

```java
class Holder {
    Map<String, List<Integer>> data;
}

Field f = Holder.class.getDeclaredField("data");
System.out.println(f.getGenericType());
// java.util.Map<java.lang.String, java.util.List<java.lang.Integer>>
```

Chữ ký generic của class, field, method, kiểu cha đọc được qua reflection; đó là nền của type token (phần 4) và cách Spring biết inject gì vào `Repository<User>`. Câu "generics bị xoá hoàn toàn lúc runtime" là sai.

::::deep[API reflection đọc kiểu khai báo]
Kiểu khai báo của field, tham số, kiểu trả về và kiểu cha (`class UserRepo extends BaseRepo<User>`) đọc bằng `Field.getGenericType()`, `Method.getGenericReturnType()`, `Class.getGenericSuperclass()`. Spring (`ResolvableType`), Jackson, Hibernate dựa vào đó để biết field `List<Address>` cần deserialize thành `Address`. Hiểu lầm "xoá sạch" hay gặp cả trong tài liệu nhập môn.
::::

## 2. Raw type

**Ý chính:** raw type (`List`, `Map`, `Comparable` không type argument) chỉ để tương thích code trước Java 5; dùng nó là tắt kiểm tra generic với biến đó.

Raw type làm hỏng được cả collection đang được tham chiếu bằng kiểu đúng:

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

::::deep[Vì sao lỗi nổ ở chỗ đọc, không phải chỗ ghi]
`raw.add(42)` chỉ sinh cảnh báo unchecked, không lỗi. `Integer` nằm im trong list cho đến khi ai đó gọi `String s = strings.get(0)`. Lúc đó cast do compiler chèn mới ném `ClassCastException`, có thể ở module khác, nhiều giờ sau. Để tìm thủ phạm, tạm bọc list bằng `Collections.checkedList`: lỗi ném ngay tại lệnh `add` sai.
::::

## 3. Reifiable type

**Ý chính:** kiểu reifiable là kiểu còn đủ thông tin lúc chạy; mảng, `instanceof` và cast có kiểm tra chỉ làm việc với nó.

| Reifiable | Không reifiable |
| --- | --- |
| Primitive (`int`), không generic (`String`, `Number`) | `List<String>`, `T` |
| Raw type (`List`) | `List<? extends Number>` |
| Chỉ unbounded wildcard (`List<?>`, `Map<?, ?>`) | `Map<String, T>` |
| Mảng có phần tử reifiable (`String[]`, `List<?>[]`) | |

Hệ quả:

- Mảng cần kiểm tra `ArrayStoreException`, nên `new List<?>[10]` được, `new List<String>[10]` thì không.
- Cast sang kiểu không reifiable (`(List<String>) obj`) là unchecked cast.
- Varargs kiểu không reifiable sinh cảnh báo heap pollution.

## 4. Lấy lại kiểu lúc runtime: type token

**Ý chính:** method cần kiểu lúc chạy (tạo object, mảng, deserialize JSON) thì **truyền kiểu vào như một giá trị**: `Class<T>`, `Supplier<T>` hoặc super type token.

**Class token**: truyền `Class<T>`, có `type.cast(obj)` (cast có kiểm tra) và `type.isInstance(obj)`.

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

**Super type token**: `Class<T>` không biểu diễn được `List<User>`. Mẹo của Neal Gafter: tạo **anonymous subclass** của class generic trừu tượng; kiểu cha được ghi vào `.class` (mục 1.5) nên đọc lại được.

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

::::deep[JDK dùng class token ở đâu]
JDK dùng mẫu `Class<T>` ở `EnumMap(Class<K>)`, `Collections.checkedList(list, Class<E>)`, `ServiceLoader.load(Class<S>)`.
::::

::::deep[Tự viết super type token: `TypeRef<T>` trong mười dòng]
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
::::

:::pitfall[`objectMapper.readValue(json, List.class)` trả về list của `LinkedHashMap`, không phải `User`]{level=mid}
`List.class` không mang type argument, nên Jackson deserialize mỗi object thành `LinkedHashMap`; `ClassCastException: LinkedHashMap cannot be cast to User` chỉ nổ khi lấy phần tử ra. Sửa: `new TypeReference<List<User>>() {}`, `objectMapper.getTypeFactory().constructCollectionType(List.class, User.class)`, hoặc đọc thành `User[]`. Với `restTemplate.getForObject(url, List.class)` → dùng `ParameterizedTypeReference`.
:::

Chọn nhanh: `Class<T>` cho key theo kiểu, `Supplier<T>` để tạo object, super type token cho JSON và HTTP client.

::::deep[So sánh `Class<T>`, `Supplier<T>` và super type token]
| Cách | Mạnh | Yếu | Hợp khi |
| --- | --- | --- | --- |
| `Class<T>` | Có `cast`/`isInstance`, tạo mảng bằng `Array.newInstance` | Không biểu diễn được `List<User>` | Key theo kiểu, `EnumMap` |
| `Supplier<T>` / `IntFunction<T[]>` | Không reflection, compile-time safe | Chỉ tạo object, không hỏi "T là gì" | Tạo object |
| Super type token (`TypeReference`, `ParameterizedTypeReference`) | Giữ đủ kiểu lồng nhau | Phải tạo anonymous class, ra `java.lang.reflect.Type`, không cast an toàn như `Class<T>.cast` | Serialization, HTTP client |
::::

## 5. Generics với record và sealed interface

**Ý chính:** sealed interface cộng generic record cho một kiểu tổng (sum type) như `Result<T>`, và compiler kiểm tra `switch` đủ mọi dạng.

Record và sealed interface có từ Java 17, record pattern trong `switch` từ Java 21.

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

Hay gặp: kết quả validate, gọi service ngoài, event sourcing (`sealed interface OrderEvent`), `ApiResponse<T>`.

Chọn: exception cho lỗi bất thường, phải dừng request; `Result<T>` khi thất bại là chuyện bình thường. Xem thêm [Exception trong Java](/posts/exception-trong-java).

::::deep[`Result<T>` sealed hay exception cho lỗi nghiệp vụ]
| Lỗi nghiệp vụ | Exception | `Result<T>` sealed |
| --- | --- | --- |
| Lan truyền | Tự lan lên, gom ở `@RestControllerAdvice` | Truyền tay qua từng tầng (`map`/`flatMap`) |
| Chữ ký method | Không cho biết thất bại thế nào (unchecked) | Lỗi nằm trong kiểu trả về, `switch` buộc xử lý đủ |
| Rollback | Tích hợp `@Transactional` | Không tự kích hoạt |
| Chi phí | Tạo stack trace nếu dùng thường xuyên | Rẻ |
| Dùng cho | Lỗi bất thường, phải dừng request | "Thất bại là bình thường": validate hàng loạt, gọi đối tác, parse từng dòng |
::::

::::deep[Generic record `Pair<A, B>`, ghi chú về `Err<T>` và generics hằng ngày trong Spring]
`Err<T>` không dùng `T` trong field nào, nhưng vẫn phải có `T` để là `Result<T>`. Nếu muốn lỗi cũng có kiểu, dùng `Result<T, E>` (bài tập 1 mở rộng ý này).

**Generic record**: một cặp giá trị không cần viết `equals/hashCode/toString`:

```java
public record Pair<A, B>(A first, B second) {
    public static <A, B> Pair<A, B> of(A first, B second) { return new Pair<>(first, second); }

    public <C> Pair<A, C> withSecond(C newSecond) { return new Pair<>(first, newSecond); }
}

Pair<String, Integer> p = Pair.of("age", 30);
Pair<String, Boolean> q = p.withSecond(true);
```

Trong Spring bạn dùng generics hằng ngày mà ít để ý: `JpaRepository<User, Long>` (xem [ORM và JPA](/posts/orm-va-jpa)), `ResponseEntity<UserDto>`, `Optional<T>`, `Page<T>`.

Spring còn **inject theo generic type**: nếu có `Validator<User>` và `Validator<Order>` là hai bean, `@Autowired Validator<User> v` sẽ nhận đúng bean đầu, nhờ đọc metadata khai báo ở mục 1.5 (xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection)).
::::

## Bài tập

### Bài 1: `Result<T>` với `map` và `flatMap`

Đề: mở rộng `Result<T>` sealed ở phần 5 với `map`, `flatMap`, `orElse`, rồi dùng để parse một chuỗi thành số dương và nhân đôi, không dùng exception để báo lỗi.

::::deep[Lời giải Bài 1: `Result<T>` với `map`, `flatMap`, `orElse`]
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

Giải thích chữ ký:

- `Function<? super T, ? extends R>` là PECS (hàm nhận `T`, trả ra `R`).
- `flatMap` nhận hàm trả `Result<? extends R>` để một hàm trả `Result<Integer>` dùng được khi cần `Result<Number>`.
- Cast trong `narrow` là unchecked nhưng an toàn vì `Result` là immutable và chỉ "sản xuất" `T`. Đây chính là lập luận mà các ngôn ngữ có declaration-site variance (Kotlin `out T`) để compiler tự làm.
::::

### Bài 2: Container dị kiểu type-safe

Đề: viết một `Context` lưu nhiều giá trị khác kiểu (số lần retry là `Integer`, user là `String`...) mà lấy ra không cần cast và không thể lấy sai kiểu.

Ý tưởng (từ *Effective Java*, "typesafe heterogeneous container"): đưa type parameter lên **key** thay vì lên container.

::::deep[Lời giải Bài 2: `Key<T>` và `Context`]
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
## Ghi nhớ

- [ ] Bốn việc của compiler: kiểm tra, erase, chèn cast, sinh bridge; erasure vì tương thích ngược.
- [ ] Erasure cấm `List<int>`, `new T()`, `new T[n]`, `instanceof List<String>`, overload trùng erasure.
- [ ] `ClassCastException` có thể ném từ dòng bạn không viết: bridge method, cast do compiler chèn.
- [ ] Khai báo generic vẫn còn trong `.class`, đọc được bằng reflection.
- [ ] `Class<T>`, `Supplier<T>`, hay `TypeReference` (nhớ `{}`) cho `List<User>`.
- [ ] `@SafeVarargs` chỉ khi không ghi, không để lộ mảng; `Result<T>` cho lỗi "bình thường".

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| type erasure | /taɪp ɪˈreɪʒər/ | xoá kiểu | "Because of type erasure, both lists share the same runtime class." |
| reifiable | /ˈriːɪfaɪəbəl/ | còn đủ thông tin kiểu lúc chạy | "You can only create arrays of reifiable types." |
| raw type | /rɔː taɪp/ | kiểu thô, không có type argument | "Raw types exist only for backward compatibility." |
| heap pollution | /hiːp pəˈluːʃən/ | ô nhiễm heap | "Returning a generic varargs array causes heap pollution." |
| bridge method | /brɪdʒ ˈmɛθəd/ | method cầu nối do compiler sinh | "The compiler generates a bridge method to preserve polymorphism." |
| unchecked warning | /ʌnˈtʃɛkt ˈwɔːrnɪŋ/ | cảnh báo không kiểm tra được | "I treat unchecked warnings as bugs unless I can prove the cast is safe." |
| type token | /taɪp ˈtoʊkən/ | giá trị đại diện cho một kiểu | "We pass a type token because the method needs the type at runtime." |
| backward compatibility | /ˈbækwərd kəmˌpætəˈbɪləti/ | tương thích ngược | "Erasure was chosen for backward compatibility with pre-Java 5 code." |
| exhaustive | /ɪɡˈzɔːstɪv/ | bao phủ đủ mọi trường hợp | "With a sealed interface, the switch is exhaustive without a default branch." |
