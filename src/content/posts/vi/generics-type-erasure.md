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

Phần 1 và 2 của cụm bài nói về những gì generics kiểm tra lúc **compile**. Phần 3 trả lời câu hỏi tiếp theo mà phỏng vấn senior rất hay hỏi: lúc **chạy** thì generics còn lại gì? Java cài đặt generics bằng **type erasure**, và từ đó kéo theo một loạt quy tắc tưởng như rời rạc: không có `List<int>`, không `new T()`, không overload hai method chỉ khác type argument, bridge method, heap pollution với varargs. Sau đó là raw type, reifiable type, cách lấy lại kiểu lúc runtime bằng type token (đúng kỹ thuật mà Jackson `TypeReference` và Spring `ParameterizedTypeReference` dùng), và generics kết hợp với record, sealed interface trong Java 17–21.

Nên đọc [phần 1](/posts/generics-trong-java) (generic class, method, invariance) và [phần 2](/posts/generics-wildcard-va-pecs) (wildcard, PECS) trước.

## 1. Type erasure

### 1.1. Compiler làm gì với generics

Generics trong Java được cài đặt bằng **type erasure** (xoá kiểu). Khi compile, javac:

1. Kiểm tra kiểu với đầy đủ thông tin generics.
2. Thay mỗi type parameter bằng **erasure** của nó: bound đầu tiên nếu có (`<T extends Number>` thành `Number`), không thì `Object`. `List<String>` thành `List`.
3. Chèn `checkcast` ở những chỗ cần đưa giá trị về kiểu cụ thể.
4. Sinh **bridge method** khi cần giữ đa hình (1.3).

Ví dụ `String first(List<String> l) { return l.get(0); }` sau khi compile, nhìn bằng `javap -c`:

```text
invokeinterface #7,  2   // InterfaceMethod java/util/List.get:(I)Ljava/lang/Object;
checkcast       #13      // class java/lang/String
```

`List.get` trả về `Object` ở bytecode; cast sang `String` là do compiler chèn vào. Lúc chạy, `ArrayList<String>` và `ArrayList<Integer>` là **cùng một class**:

```java
new ArrayList<String>().getClass() == new ArrayList<Integer>().getClass()   // true
```

Vì sao Java chọn erasure thay vì giữ kiểu ở runtime như C#? Generics ra đời ở Java 5 (2004), khi đã có hàng triệu dòng code dùng collection không generic. Erasure cho phép code mới và code cũ, thư viện cũ và thư viện mới chạy chung với nhau mà không phải biên dịch lại, và không cần đổi JVM. Cái giá là những hạn chế ở mục tiếp theo.

### 1.2. Hệ quả của erasure

| Không làm được | Vì sao | Cách thay thế |
| --- | --- | --- |
| `List<int>` | Erasure thành `Object`, primitive không phải `Object` | `List<Integer>` (boxing), hoặc `IntStream`, `int[]`, thư viện primitive collection |
| `new T()` | Lúc chạy không biết `T` là class nào | Truyền `Supplier<T>` hoặc `Class<T>` |
| `new T[n]`, `new List<String>[n]` | Mảng cần kiểu phần tử thật lúc runtime | `Array.newInstance(type, n)`, `toArray(String[]::new)`, hoặc dùng `List` |
| `obj instanceof List<String>` (với `obj` là `Object`) | Runtime không phân biệt được `List<String>` và `List<Integer>` | `obj instanceof List<?>`, rồi kiểm tra từng phần tử nếu cần |
| `static T field` | Field static dùng chung cho mọi `Box<String>`, `Box<Integer>` | Đưa `T` xuống generic method static |
| `class MyEx<T> extends Exception`, `catch (T e)` | `catch` được quyết định lúc runtime bằng kiểu thật | Exception không generic, mang dữ liệu bằng field |
| Overload `f(List<String>)` và `f(List<Integer>)` | Hai method cùng erasure `f(List)` | Đặt tên khác nhau |

Riêng `instanceof`: từ Java 16, pattern matching cho phép `instanceof List<String> ls` **khi compiler chứng minh được nó an toàn**, tức kiểu tĩnh đã là `Collection<String>` hay `List<String>`. Với `Object` thì vẫn lỗi `Object cannot be safely cast to List<String>`.

:::pitfall[Hai overload chỉ khác type argument không compile được]{level=mid}
```java
void save(List<String> names) { }
void save(List<Integer> ids) { }   // error: name clash ... have the same erasure
```
Sau erasure cả hai đều là `save(List)`, JVM không thể có hai method trùng chữ ký trong một class. Overloading dựa trên số lượng/kiểu đã erase của tham số, không dựa trên type argument. Cách sửa là đặt tên rõ nghĩa (`saveNames`, `saveIds`), thường cũng dễ đọc hơn.
:::

### 1.3. Bridge method

Erasure có thể làm hỏng overriding. Xét:

```java
public final class Name implements Comparable<Name> {
    private final String value;
    public Name(String value) { this.value = value; }

    @Override
    public int compareTo(Name other) { return value.compareTo(other.value); }
}
```

Sau erasure, interface `Comparable` có method `compareTo(Object)`, còn class có `compareTo(Name)`. Hai chữ ký khác nhau, nên về lý thuyết class chưa override method của interface. Compiler vá bằng cách sinh thêm một **bridge method** (đánh dấu synthetic):

```text
$ javap -p Name
public final class Name implements java.lang.Comparable<Name> {
  public int compareTo(Name);
  public int compareTo(java.lang.Object);     // bridge: checkcast Name, rồi gọi compareTo(Name)
}
```

Bridge giải thích một hiện tượng hay gặp: gọi qua raw type với sai kiểu, `ClassCastException` được ném ra từ một dòng mà bạn không hề viết:

```java
Comparable raw = new Name("a");
raw.compareTo("x");   // ClassCastException: String cannot be cast to Name (từ bridge method)
```

Bridge method cũng là lý do `Method.isBridge()` tồn tại; các framework dùng reflection (Spring, Hibernate, Jackson) phải lọc bridge method ra để không xử lý một method hai lần.

### 1.4. Heap pollution và `@SafeVarargs`

**Heap pollution** là khi một biến có kiểu tham số hoá (ví dụ `List<String>`) trỏ tới object không thực sự có kiểu đó. Compiler cảnh báo `unchecked` mỗi khi có khả năng này; lỗi thật chỉ lộ ra sau, ở một cast do compiler chèn.

Nguồn phổ biến nhất là raw type (mục 2) và **varargs generic**. Varargs được cài đặt bằng mảng, mà không thể tạo mảng `T[]` thật, nên compiler tạo mảng theo erasure:

```java
static <T> T[] toArray(T... args) { return args; }      // cảnh báo: possible heap pollution

static <T> T[] pickTwo(T a, T b, T c) {
    return toArray(a, b);   // T erase thành Object -> luôn tạo Object[]
}

String[] two = pickTwo("a", "b", "c");
// ClassCastException: [Ljava.lang.Object; cannot be cast to [Ljava.lang.String;
```

Bên trong `pickTwo`, compiler không biết `T` là gì, nên mảng varargs tạo ra là `Object[]`. Mảng đó được trả ra ngoài, tới chỗ gọi thì bị cast sang `String[]` và nổ.

`@SafeVarargs` là lời hứa của người viết method rằng method **không ghi** gì vào mảng varargs và **không để lộ** tham chiếu tới mảng ra ngoài. Khi đó cảnh báo ở phía caller biến mất. Chỉ đặt được lên method không thể override: `static`, `final`, `private` (từ Java 9) và constructor. `List.of(E...)`, `Set.of(E...)`, `Arrays.asList(T...)`, `Stream.of(T...)` đều có `@SafeVarargs`.

```java
@SafeVarargs
static <T> List<T> listOf(T... items) {
    return List.of(items);    // chỉ đọc mảng, List.of copy sang cấu trúc riêng
}
```

:::pitfall[Trả về mảng varargs generic gây `ClassCastException` ở caller]{level=senior}
`static <T> T[] toArray(T... a) { return a; }` trông vô hại. Nhưng nếu gọi nó từ một method generic khác (`<T> T[] pickTwo(T a, T b, T c) { return toArray(a, b); }`), mảng được tạo là `Object[]` vì `T` đã bị erase, và `String[] r = pickTwo("a", "b", "c")` ném `ClassCastException` ở caller. Quy tắc: không bao giờ trả mảng varargs generic ra ngoài, không ghi vào nó; chỉ khi tuân thủ cả hai mới gắn `@SafeVarargs`. Gắn annotation này sai chỉ làm tắt cảnh báo, không làm code an toàn.
:::

### 1.5. Erasure không xoá hết mọi thứ

Một hiểu lầm phổ biến (tài liệu nhập môn cũng hay viết vậy) là "lúc chạy mọi thông tin generics bị xoá sạch". Thực tế, **object** không biết type argument của nó, nhưng **khai báo** thì vẫn giữ: chữ ký generic của class, field, method, và kiểu cha được lưu trong attribute `Signature` của file `.class`, đọc được qua reflection.

```java
class Holder {
    Map<String, List<Integer>> data;
}

Field f = Holder.class.getDeclaredField("data");
System.out.println(f.getGenericType());
// java.util.Map<java.lang.String, java.util.List<java.lang.Integer>>
```

Đây là nền tảng của type token ở phần 4: Spring biết bean nào inject vào `Repository<User>`, Jackson biết field `List<Address>` cần deserialize thành `Address`, đều nhờ đọc metadata khai báo này.

:::til[Erasure xoá type argument khỏi object, nhưng chữ ký khai báo vẫn còn trong file `.class`]{level=senior}
`new ArrayList<String>()` lúc chạy không biết mình chứa `String`. Nhưng kiểu khai báo của field, tham số, kiểu trả về và kiểu cha (`class UserRepo extends BaseRepo<User>`) được lưu trong attribute `Signature` và đọc được bằng `Field.getGenericType()`, `Method.getGenericReturnType()`, `Class.getGenericSuperclass()`. Spring (`ResolvableType`), Jackson, Hibernate dựa vào đó để biết `List<Address>` chứa gì. Câu "generics bị xoá hoàn toàn lúc runtime" là sai.
:::

## 2. Raw type

**Raw type** là tên generic type mà không có type argument: `List`, `Map`, `Comparable`. Chúng tồn tại chỉ để tương thích với code trước Java 5. Dùng raw type tắt toàn bộ kiểm tra generic với biến đó, và có thể làm hỏng một collection đang được tham chiếu bằng kiểu đúng:

```java
List<String> strings = new ArrayList<>();
List raw = strings;          // được phép, không cảnh báo
raw.add(42);                 // cảnh báo unchecked, nhưng vẫn chạy
System.out.println(strings.size());   // 1

String s = strings.get(0);   // ClassCastException ở đây, xa chỗ gây lỗi
```

Một số chỗ raw type là hợp lệ và không tránh được:

- Class literal: `List.class` (không có `List<String>.class`).
- `instanceof` (dù `instanceof List<?>` đọc rõ ý hơn).
- Làm việc với thư viện cũ chưa generic.

Khi buộc phải làm việc với code không type-safe, bật `-Xlint:unchecked`, giới hạn `@SuppressWarnings("unchecked")` ở phạm vi nhỏ nhất (một biến cục bộ, kèm comment giải thích vì sao an toàn), và với collection nhận dữ liệu từ code không tin cậy có thể bọc bằng `Collections.checkedList(list, String.class)`: nó kiểm tra kiểu ngay lúc `add` và ném lỗi tại đúng chỗ gây ra.

:::pitfall[Raw type làm `ClassCastException` nổ ở chỗ đọc, không phải chỗ ghi]{level=mid}
Gán `List<String>` cho một biến raw `List` rồi `add(42)` chỉ sinh cảnh báo unchecked, không lỗi. `Integer` nằm lặng lẽ trong list cho đến khi ai đó gọi `String s = strings.get(0)`, lúc đó cast do compiler chèn mới ném `ClassCastException`, có thể ở một module khác, nhiều giờ sau. Để tìm thủ phạm, tạm bọc list bằng `Collections.checkedList(list, String.class)`: lỗi sẽ ném ngay tại lệnh `add` sai.
:::

## 3. Reifiable type

Một kiểu là **reifiable** nếu thông tin của nó còn đầy đủ lúc chạy. Gồm:

- Kiểu primitive (`int`) và kiểu không generic (`String`, `Number`).
- Raw type (`List`).
- Kiểu tham số hoá chỉ toàn unbounded wildcard (`List<?>`, `Map<?, ?>`).
- Mảng mà kiểu phần tử reifiable (`String[]`, `List<?>[]`).

Không reifiable: `List<String>`, `T`, `List<? extends Number>`, `Map<String, T>`.

Khái niệm này giải thích một loạt quy tắc rời rạc ở trên:

- Mảng chỉ tạo được với kiểu phần tử reifiable, vì mảng phải kiểm tra `ArrayStoreException` lúc chạy: `new List<?>[10]` được, `new List<String>[10]` thì không.
- `instanceof` và cast an toàn chỉ áp dụng cho kiểu reifiable; cast sang kiểu không reifiable (`(List<String>) obj`) là unchecked cast.
- Varargs với kiểu không reifiable sinh cảnh báo heap pollution.

## 4. Lấy lại kiểu lúc runtime: type token

Khi một method thật sự cần kiểu lúc chạy (tạo object, tạo mảng, deserialize JSON), cách chuẩn là **truyền kiểu vào như một giá trị**.

**Class token**: truyền `Class<T>`.

```java
static <T> T[] newArray(Class<T> type, int size) {
    @SuppressWarnings("unchecked")   // an toàn: Array.newInstance tạo đúng mảng T[]
    T[] array = (T[]) Array.newInstance(type, size);
    return array;
}

String[] names = newArray(String.class, 3);
```

`Class<T>` có `type.cast(obj)` (cast có kiểm tra) và `type.isInstance(obj)`. JDK dùng mẫu này ở `EnumMap(Class<K>)`, `Collections.checkedList(list, Class<E>)`, `ServiceLoader.load(Class<S>)`.

**Factory**: thay vì `new T()`, nhận `Supplier<T>`. Gọn hơn reflection và cho phép truyền constructor có tham số.

```java
static <T> T create(Supplier<? extends T> factory) { return factory.get(); }

StringBuilder sb = create(StringBuilder::new);
String[] arr = List.of("a", "b").toArray(String[]::new);   // IntFunction<T[]> cũng là một dạng factory
```

**Super type token**: `Class<T>` không biểu diễn được `List<User>` (chỉ có `List.class`). Mẹo của Neal Gafter: tạo một **anonymous subclass** của một class generic trừu tượng. Kiểu cha của anonymous class được ghi vào file `.class` (mục 1.5), nên đọc lại được:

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

Dấu `{}` ở cuối là bắt buộc: nó tạo anonymous subclass. Bỏ `{}` thì không compile được (class abstract), và chính vì thế mẫu này không thể bị dùng sai một cách im lặng.

Thư viện thật dùng đúng mẫu này:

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

:::pitfall[`objectMapper.readValue(json, List.class)` trả về list của `LinkedHashMap`, không phải `User`]{level=mid}
`List.class` không mang type argument, nên Jackson không biết phần tử là `User` và deserialize mỗi object JSON thành `LinkedHashMap`. Code vẫn compile (thường kèm một unchecked cast), và `ClassCastException: LinkedHashMap cannot be cast to User` chỉ nổ khi bạn lấy phần tử ra dùng. Sửa bằng `new TypeReference<List<User>>() {}`, hoặc `objectMapper.getTypeFactory().constructCollectionType(List.class, User.class)`, hoặc deserialize thành `User[]` rồi chuyển sang list. Tương tự với `restTemplate.getForObject(url, List.class)` → dùng `ParameterizedTypeReference`.
:::

:::tradeoff[`Class<T>`, `Supplier<T>` hay super type token]{level=senior}
- **`Class<T>`**: đơn giản, có `cast`/`isInstance`, tạo được mảng bằng `Array.newInstance`. Không biểu diễn được kiểu tham số hoá (`List<User>`). Hợp cho key kiểu dữ liệu, `EnumMap`, tra cứu theo kiểu.
- **`Supplier<T>` / `IntFunction<T[]>`**: không dùng reflection, compile-time safe, truyền được constructor có tham số. Chỉ dùng để tạo object, không dùng để hỏi "T là kiểu gì".
- **Super type token** (`TypeReference`, `ParameterizedTypeReference`): giữ được kiểu lồng nhau đầy đủ, cần cho serialization và HTTP client. Đổi lại phải tạo anonymous class, kết quả là `java.lang.reflect.Type` (phải tự phân tích), và không cast an toàn được như `Class<T>.cast`.
:::

## 5. Generics với record và sealed interface

Record và sealed interface (Java 17) kết hợp với generics rất tự nhiên, và từ Java 21 có thêm record pattern trong `switch`.

**Generic record**: một cặp giá trị không cần viết `equals/hashCode/toString`:

```java
public record Pair<A, B>(A first, B second) {
    public static <A, B> Pair<A, B> of(A first, B second) { return new Pair<>(first, second); }

    public <C> Pair<A, C> withSecond(C newSecond) { return new Pair<>(first, newSecond); }
}

Pair<String, Integer> p = Pair.of("age", 30);
Pair<String, Boolean> q = p.withSecond(true);
```

**Sealed interface + generic record** cho kiểu tổng (sum type), ví dụ kết quả thành công hoặc thất bại:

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

Những điểm đáng chú ý:

- `switch` **exhaustive**: vì `Result` là sealed với đúng hai lớp con, compiler biết đã đủ case và không cần `default`. Thêm một lớp con mới vào `permits` thì mọi `switch` thiếu case sẽ lỗi compile, đúng chỗ cần sửa.
- Record pattern **suy ra type argument**: `case Ok(var v)` được compiler hiểu là `Ok<Integer>`, `v` có kiểu `Integer`.
- `Err<T>` không dùng `T` trong field nào, nhưng vẫn phải có `T` để là `Result<T>`. Nếu muốn lỗi cũng có kiểu, dùng `Result<T, E>` (bài tập 1 mở rộng ý này).

Mẫu này hay gặp trong backend: kết quả validate, kết quả gọi service ngoài, event trong event sourcing (`sealed interface OrderEvent`), response DTO dạng `ApiResponse<T>`.

:::tradeoff[`Result<T>` sealed hay ném exception cho lỗi nghiệp vụ]{level=senior}
- **Exception**: tự lan lên, gom xử lý tập trung được (`@RestControllerAdvice`), quen thuộc với mọi dev Java, tích hợp với `@Transactional` rollback. Nhưng chữ ký method không cho biết có thể thất bại thế nào (unchecked), và tốn chi phí tạo stack trace nếu dùng cho luồng thường xuyên.
- **`Result<T>` sealed**: lỗi nằm trong kiểu trả về, `switch` exhaustive buộc caller xử lý mọi trường hợp, rẻ. Đổi lại phải truyền tay qua từng tầng (`map`/`flatMap`), không tự kích hoạt rollback, và lạ với team quen exception.
- Thực tế: exception cho lỗi bất thường và lỗi phải dừng request; `Result` cho kết quả "thất bại là chuyện bình thường" như validate hàng loạt, gọi đối tác, parse dữ liệu từng dòng. Xem thêm [Exception trong Java](/posts/exception-trong-java).
:::

Trong Spring bạn dùng generics hằng ngày mà ít để ý: `JpaRepository<User, Long>` (xem [ORM và JPA](/posts/orm-va-jpa)), `ResponseEntity<UserDto>`, `Optional<T>`, `Page<T>`. Spring còn **inject theo generic type**: nếu có `Validator<User>` và `Validator<Order>` là hai bean, `@Autowired Validator<User> v` sẽ nhận đúng bean đầu, nhờ đọc metadata khai báo ở mục 1.5 (xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection)).

## Bài tập

### Bài 1: `Result<T>` với `map` và `flatMap`

Đề: mở rộng `Result<T>` sealed ở phần 5 với `map`, `flatMap`, `orElse`, rồi dùng để parse một chuỗi thành số dương và nhân đôi, không dùng exception để báo lỗi.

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

Giải thích chữ ký: `Function<? super T, ? extends R>` là PECS (hàm nhận `T`, trả ra `R`). `flatMap` nhận hàm trả `Result<? extends R>` để một hàm trả `Result<Integer>` dùng được khi cần `Result<Number>`. Cast trong `narrow` là unchecked nhưng an toàn vì `Result` là immutable và chỉ "sản xuất" `T`; đây chính là lập luận mà các ngôn ngữ có declaration-site variance (Kotlin `out T`) để compiler tự làm.

### Bài 2: Container dị kiểu type-safe

Đề: viết một `Context` lưu nhiều giá trị khác kiểu (số lần retry là `Integer`, user là `String`...) mà lấy ra không cần cast và không thể lấy sai kiểu.

Ý tưởng (từ *Effective Java*, "typesafe heterogeneous container"): đưa type parameter lên **key** thay vì lên container.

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

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao không viết được `List<int>`?]{level=junior}
Do type erasure: type parameter bị thay bằng `Object` (hoặc bound), mà `int` không phải `Object`. Phải dùng wrapper `List<Integer>` (có chi phí boxing, mỗi phần tử là một object trên heap), hoặc dùng `int[]`, `IntStream`, thư viện primitive collection khi hiệu năng quan trọng.
:::

### Mid

:::interview[Type erasure là gì và gây ra những hạn chế nào?]{level=mid}
Compiler kiểm tra kiểu đầy đủ rồi xoá type argument: thay `T` bằng bound (hoặc `Object`), chèn cast, sinh bridge method. Hệ quả: không `List<int>`, không `new T()`, không `new T[]`, không `instanceof List<String>` trên `Object`, không field `static T`, không generic exception, không overload hai method chỉ khác type argument, và `ArrayList<String>.class == ArrayList<Integer>.class`. Lý do chọn erasure: tương thích ngược với code trước Java 5 mà không phải đổi JVM.
:::

:::interview[Bridge method là gì, khi nào compiler sinh ra?]{level=mid}
Method synthetic compiler thêm vào để giữ đa hình sau erasure. Ví dụ `class Name implements Comparable<Name>` có `compareTo(Name)`, nhưng interface sau erase là `compareTo(Object)`, nên compiler sinh `compareTo(Object)` cast sang `Name` rồi gọi bản thật. Cũng sinh khi override với kiểu trả về covariant. Gọi qua raw type với sai kiểu sẽ ném `ClassCastException` từ bridge. Framework dùng reflection phải lọc `Method.isBridge()`.
:::

:::interview[Làm sao tạo instance hoặc mảng của `T` khi `new T()` không được phép?]{level=mid}
Truyền kiểu vào: `Supplier<T>` (ví dụ `create(StringBuilder::new)`) cho object, `Class<T>` với `type.getDeclaredConstructor().newInstance()` nếu cần reflection, `Array.newInstance(type, n)` hoặc `IntFunction<T[]>` (`toArray(String[]::new)`) cho mảng. Supplier được ưu tiên vì không dùng reflection và kiểm tra được lúc compile.
:::

:::interview[Raw type nguy hiểm thế nào? Khi nào buộc phải dùng?]{level=mid}
Raw type (`List` không có `<...>`) tắt toàn bộ kiểm tra generic với biến đó: gán `List<String>` cho một biến `List` rồi `add(42)` chỉ sinh cảnh báo unchecked, và `ClassCastException` nổ muộn ở chỗ đọc, có khi ở module khác. Chỉ dùng ở chỗ không tránh được: class literal (`List.class`), làm việc với thư viện trước Java 5. Khi phải chơi với code không type-safe, bật `-Xlint:unchecked`, giới hạn `@SuppressWarnings` ở phạm vi nhỏ nhất, và bọc bằng `Collections.checkedList` để lỗi ném ngay ở chỗ `add` sai.
:::

### Senior

:::interview[Jackson làm sao biết cần deserialize thành `List<User>` khi generics đã bị erase?]{level=senior}
Super type token: `new TypeReference<List<User>>() {}` tạo một anonymous subclass. Kiểu cha `TypeReference<List<User>>` được lưu trong attribute `Signature` của class đó, đọc bằng `getClass().getGenericSuperclass()` ra một `ParameterizedType` đầy đủ. Erasure chỉ xoá type argument khỏi object, không xoá khỏi khai báo. Spring dùng cùng kỹ thuật với `ParameterizedTypeReference` và `ResolvableType`. Nếu truyền `List.class`, Jackson chỉ tạo được list của `LinkedHashMap`.
:::

:::interview[Heap pollution là gì? `@SafeVarargs` dùng khi nào?]{level=senior}
Biến có kiểu tham số hoá trỏ tới object không đúng kiểu đó, ví dụ qua raw type hoặc unchecked cast; lỗi lộ ra muộn ở cast compiler chèn. Varargs generic là nguồn phổ biến vì mảng varargs được tạo theo erasure (`Object[]`): trả mảng đó ra ngoài sẽ gây `ClassCastException` ở caller. `@SafeVarargs` là cam kết method không ghi vào mảng và không để lộ nó; chỉ đặt được trên method static, final, private và constructor. Gắn sai chỉ giấu cảnh báo.
:::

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

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
