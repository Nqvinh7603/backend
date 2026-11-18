---
title: "Generics trong Java: generic class, generic method, bounded type và invariance"
description: "Generics giải quyết vấn đề gì, cách viết generic class và generic method, quy ước đặt tên, bounded type parameter và vì sao List<Integer> không phải List<Number> trong khi Integer[] lại là Number[]."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [generics, generic-method, bounded-type, invariance, type-inference, diamond-operator]
---

> Cụm bài **Generics trong Java**: **1. Generic class, method, bounded type** · [2. Wildcard và PECS](/posts/generics-wildcard-va-pecs) · [3. Type erasure và type token](/posts/generics-type-erasure)

Trước Java 5, mọi collection đều chứa `Object`. Muốn lấy phần tử ra thì phải ép kiểu, và nếu ai đó lỡ nhét nhầm một `Integer` vào danh sách tên, chương trình vẫn compile bình thường rồi nổ `ClassCastException` lúc chạy, thường ở một chỗ cách xa chỗ gây lỗi. **Generics** đưa thông tin kiểu vào chữ ký của class và method để compiler bắt lỗi đó ngay từ lúc biên dịch.

Đây là phần 1 của cụm bài generics: vì sao cần generics, cách viết generic class và generic method, bounded type parameter, và **invariance** (vì sao `List<Integer>` không phải `List<Number>`). Không cần đọc gì trước ngoài [OOP](/posts/lap-trinh-huong-doi-tuong) và [Collections](/posts/java-collections-list-set-map) cơ bản. [Phần 2](/posts/generics-wildcard-va-pecs) là wildcard và quy tắc PECS, [phần 3](/posts/generics-type-erasure) là type erasure và cách Jackson lấy lại kiểu lúc runtime.

## 1. Vì sao cần generics

Code kiểu cũ, dùng **raw type**:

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

Generics mang lại ba thứ:

1. **Phát hiện lỗi sớm**: lỗi kiểu chuyển từ runtime (lúc khách hàng đang dùng) sang compile time (lúc bạn đang gõ code).
2. **Bỏ cast thủ công**: compiler tự chèn cast ở đúng chỗ, và đảm bảo cast đó không bao giờ thất bại nếu code không có cảnh báo unchecked.
3. **Tái sử dụng có kiểm soát**: viết một `Box<T>`, một `Repository<T, ID>`, một `sort` cho mọi kiểu so sánh được, thay vì copy code hoặc dùng `Object` mất kiểu.

Điểm thứ hai rất đáng nhớ: generics không làm code chạy nhanh hơn hay "an toàn hơn" ở bytecode. Cast vẫn có, chỉ là do compiler sinh ra và được chứng minh là đúng (xem [phần 3 về type erasure](/posts/generics-type-erasure)).

## 2. Generic class và generic method

### 2.1. Generic class

**Type parameter** khai báo sau tên class, dùng như một kiểu bình thường bên trong:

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

Một vài thuật ngữ cần phân biệt khi nói chuyện:

- `T` trong `class Box<T>` là **type parameter** (tham số kiểu).
- `String` trong `Box<String>` là **type argument** (đối số kiểu).
- `Box<String>` là một **parameterized type**; `Box` (không có `<>`) là **raw type**.
- `new Box<>(...)` dùng **diamond operator** (Java 7): compiler tự suy ra type argument từ vế trái.

Nhiều type parameter thì phân tách bằng dấu phẩy, ví dụ `Map<K, V>` hay `Pair<A, B>`.

### 2.2. Generic method

Generic method tự khai báo type parameter của riêng nó, đặt **trước kiểu trả về**. Nó không phụ thuộc vào việc class có generic hay không:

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

Phần lớn thời gian compiler tự suy ra `T` (**type inference**) từ đối số và từ kiểu mà kết quả được gán vào. Type witness `Lists.<String>firstOrNull(...)` hiếm khi cần, chủ yếu khi inference bị nhập nhằng.

:::tradeoff[Type parameter đặt ở class hay ở method]{level=mid}
- **Ở class** (`class Cache<K, V>`): khi kiểu là một phần trạng thái của object, nhiều method cùng dùng và phải nhất quán với nhau. Mỗi instance gắn với một bộ type argument.
- **Ở method** (`static <T> T firstOrNull(List<T>)`): khi kiểu chỉ liên quan đến một lần gọi, đặc biệt là method `static` (static method không thấy được type parameter của class).
- Dấu hiệu đặt sai: class có `<T>` nhưng chỉ một method dùng `T`, hoặc phải tạo instance `Util<String>` chỉ để gọi một hàm tiện ích. Khi đó chuyển `T` xuống method.
:::

Một ví dụ generic method khác hay gặp trong tài liệu nhập môn: in mọi phần tử của một mảng bất kỳ kiểu nào.

```java
public static <T> void printArray(T[] arr) {
    for (T e : arr) System.out.print(e + " ");
    System.out.println();
}

printArray(new String[] {"Alice", "Bob"});   // Alice Bob
printArray(new Integer[] {1, 2, 3});         // 1 2 3
```

:::pitfall[`<T> void printArray(T[] arr)` không nhận `int[]`]{level=junior}
`T` chỉ có thể là kiểu tham chiếu, nên `printArray(new int[] {1, 2, 3})` lỗi compile (`method printArray cannot be applied to given types`): `int[]` không phải `T[]` với bất kỳ `T` nào. Autoboxing không áp dụng cho cả mảng. Muốn hỗ trợ mảng primitive thì phải viết overload riêng (`printArray(int[] arr)`), như `Arrays.toString` có 9 overload, hoặc nhận `Object` rồi xử lý bằng `java.lang.reflect.Array`.
:::

### 2.3. Quy ước đặt tên

Tên type parameter có thể là gì cũng được, nhưng cộng đồng Java thống nhất dùng một chữ cái in hoa để không nhầm với tên class thật:

| Ký hiệu | Ý nghĩa thường gặp | Ví dụ trong JDK |
| --- | --- | --- |
| `T` | Type | `Optional<T>`, `Supplier<T>` |
| `E` | Element | `List<E>`, `Set<E>` |
| `K`, `V` | Key, Value | `Map<K, V>` |
| `R` | Result (kiểu trả về) | `Function<T, R>` |
| `N` | Number | ít dùng |
| `S`, `U` | kiểu thứ 2, thứ 3 | `BiFunction<T, U, R>` |

Khi kiểu có ý nghĩa nghiệp vụ rõ, tên dài hơn cũng chấp nhận được (`ID` trong `JpaRepository<T, ID>`), miễn đừng trùng tên một class có thật.

Một chỗ dễ trượt: diamond suy ra type argument từ kiểu ở vế trái, nên `var list = new ArrayList<>();` cho ra `ArrayList<Object>` (vế trái không có kiểu để suy), và `list.add(1); list.add("oops");` đều compile. Khi dùng `var`, ghi type argument ở vế phải: `var list = new ArrayList<String>();`.

## 3. Bounded type parameter

Mặc định `T` có thể là bất kỳ kiểu tham chiếu nào, nên bên trong method bạn chỉ gọi được các method của `Object`. **Bound** (giới hạn) cho phép yêu cầu `T` là con của một kiểu nào đó, đổi lại bạn được gọi các method của kiểu đó:

```java
// T phải là Number hoặc lớp con -> được gọi doubleValue()
static <T extends Number> double sumOf(List<T> values) {
    double total = 0;
    for (T v : values) total += v.doubleValue();
    return total;
}
```

Một số quy tắc:

- Từ khoá luôn là `extends`, kể cả khi bound là interface (`<T extends Comparable<T>>`).
- **Multiple bounds** dùng `&`, class (nếu có) phải đứng đầu, tối đa một class: `<T extends Number & Comparable<T>>`.
- Bound có thể nhắc lại chính `T`, gọi là **recursive bound**. Ví dụ quen thuộc nhất là `Enum<E extends Enum<E>>` và các hàm cần so sánh.

Hàm `max` viết đúng chuẩn trông như sau (giống chữ ký `Collections.max`):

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

Vì sao lại là `Comparable<? super T>` chứ không phải `Comparable<T>`? Xem pitfall ngay dưới.

:::pitfall[`<T extends Comparable<T>>` không nhận `List<LocalDate>`]{level=senior}
`LocalDate` không implement `Comparable<LocalDate>` mà implement `Comparable<ChronoLocalDate>` (nó so sánh được với mọi ngày thuộc các hệ lịch khác). Với chữ ký `static <T extends Comparable<T>> T max(List<T> items)`, gọi `max(dates)` với `List<LocalDate> dates` sẽ lỗi compile: compiler cần `T = LocalDate` (từ list) nhưng cũng cần `T = ChronoLocalDate` (từ bound), mâu thuẫn.

Sửa bằng `<T extends Comparable<? super T>>`: chỉ cần `T` so sánh được với **một kiểu cha nào đó** của chính nó. Tình huống tương tự xảy ra với mọi lớp con kế thừa `compareTo` từ lớp cha, ví dụ `java.sql.Timestamp` kế thừa từ `java.util.Date`.
:::

## 4. Invariance: vì sao `List<Integer>` không phải `List<Number>`

`Integer` là con của `Number`. Trực giác bảo `List<Integer>` cũng là con của `List<Number>`. Nhưng Java nói không:

```java
List<Integer> ints = new ArrayList<>(List.of(1, 2));
// List<Number> nums = ints;    // lỗi compile: incompatible types
```

Lý do: nếu dòng trên được phép thì dòng tiếp theo cũng phải được phép:

```java
nums.add(3.14);                 // Double là Number, hợp lệ với List<Number>
Integer x = ints.get(2);        // nhưng ints và nums là cùng một list -> nổ
```

Vì vậy generics trong Java là **invariant** (bất biến): `List<A>` và `List<B>` không có quan hệ cha con, bất kể `A` và `B` có quan hệ gì. Muốn có quan hệ thì phải dùng wildcard, chủ đề của [phần 2](/posts/generics-wildcard-va-pecs).

Mảng thì ngược lại, mảng trong Java là **covariant**: `Integer[]` là con của `Number[]`. Đây là một quyết định thiết kế từ Java 1.0 (trước khi có generics, để viết được những hàm như `Arrays.sort(Object[])`), và cái giá là kiểm tra kiểu phải dời sang runtime:

```java
Object[] objects = new String[2];   // compile OK vì mảng covariant
objects[0] = 1;                     // ArrayStoreException lúc chạy
```

JVM biết mảng thật là `String[]` (mảng mang kiểu phần tử của nó lúc runtime), nên mỗi lần ghi vào mảng tham chiếu, nó kiểm tra kiểu và ném `ArrayStoreException` nếu sai.

| | Mảng `T[]` | Generics `List<T>` |
| --- | --- | --- |
| Quan hệ cha con | Covariant: `Integer[]` là con của `Number[]` | Invariant: `List<Integer>` không liên quan `List<Number>` |
| Thông tin kiểu lúc chạy | Có (reified) | Không (bị erase) |
| Ghi sai kiểu bị phát hiện khi | Runtime (`ArrayStoreException`) | Compile time |
| Kiểu phần tử primitive | Được (`int[]`) | Không (`List<Integer>`) |

:::pitfall[Mảng covariant làm lỗi kiểu chỉ lộ ra lúc chạy (`ArrayStoreException`)]{level=mid}
`Object[] arr = new String[2];` compile được vì `String[]` là con của `Object[]`. Nhưng `arr[0] = 1;` ném `ArrayStoreException` lúc chạy, vì JVM biết mảng thật là `String[]`. Generics cố tình làm ngược lại: `List<Object> l = new ArrayList<String>();` bị chặn ngay lúc compile. Đây là lý do chính để ưu tiên `List<T>` hơn `T[]` trong API.
:::

:::tradeoff[Dùng mảng hay `List<T>` trong API]{level=mid}
- **Mảng**: chứa được primitive không boxing (`int[]` gọn và nhanh hơn `List<Integer>` nhiều), có kiểu phần tử thật lúc runtime. Nhưng covariant (lỗi ghi lộ ra lúc chạy), không trộn tốt với generics (không tạo được `new T[]`, `new List<String>[]`), và luôn mutable.
- **`List<T>`**: type-safe ở compile time, có bản immutable (`List.of`), API phong phú. Đổi lại phải boxing với số và mất kiểu lúc chạy.
- Chọn: mảng cho dữ liệu số lớn, code nóng về hiệu năng, hoặc varargs; `List<T>` cho hầu hết API nghiệp vụ.
:::

## Bài tập

### Bài 1: Giao dịch generic

Đề (diễn đạt lại): viết class generic với ba type parameter cho mã giao dịch, số tiền và trạng thái, sao cho mã có thể là số hoặc chuỗi, số tiền là số nguyên hoặc số thực, trạng thái là chuỗi hoặc enum; tạo vài object và in ra.

Lời giải: dùng record cho gọn, thêm bound `AMOUNT extends Number` để không ai truyền nhầm `String` làm số tiền, và validate null trong compact constructor.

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

Nhận xét khi review: ba type parameter là quá nhiều cho một model nghiệp vụ thật. Trong hệ thống thật, tiền nên luôn là `BigDecimal` (không dùng `double`), trạng thái nên luôn là enum. Generics hợp với **cấu trúc dữ liệu và hạ tầng** (container, repository, cache), còn model nghiệp vụ nên có kiểu cụ thể. Bound `AMOUNT extends Number` ít nhất chặn được lỗi rõ ràng nhất.

## Câu hỏi phỏng vấn

### Junior

:::interview[Generics giải quyết vấn đề gì?]{level=junior}
Đưa lỗi kiểu từ runtime về compile time: không nhét nhầm kiểu vào collection, không cần cast thủ công khi lấy ra (compiler tự chèn cast và đảm bảo nó đúng), và cho phép viết class/method tái sử dụng cho nhiều kiểu mà vẫn type-safe.
:::

:::interview[Generic class và generic method khác nhau thế nào?]{level=junior}
Generic class khai báo type parameter sau tên class (`class Box<T>`), mọi method instance dùng chung `T` đó và mỗi instance gắn với một type argument. Generic method tự khai báo type parameter trước kiểu trả về (`static <T> T first(List<T>)`), `T` chỉ sống trong một lần gọi và thường được suy ra từ đối số. Static method không dùng được type parameter của class, nên phải là generic method.
:::

:::interview[Diamond operator là gì? Dùng chung với `var` có bẫy gì?]{level=junior}
`new ArrayList<>()` (Java 7) để compiler tự suy ra type argument từ kiểu ở vế trái hoặc từ ngữ cảnh, đỡ phải viết lại `<String>`. Với `var list = new ArrayList<>();` thì vế trái không có kiểu để suy, nên compiler chọn `ArrayList<Object>` và mọi thứ add vào đều compile. Khi dùng `var`, ghi type argument ở vế phải: `var list = new ArrayList<String>();`.
:::

### Mid

:::interview[Vì sao `List<Integer>` không phải là `List<Number>` trong khi `Integer[]` là `Number[]`?]{level=mid}
Generics invariant: nếu cho phép thì có thể `add(3.14)` vào một list thật ra là `List<Integer>`, và compiler không có cách nào bắt. Mảng covariant vì quyết định từ Java 1.0; để bù lại JVM kiểm tra mỗi lần ghi và ném `ArrayStoreException` lúc chạy (mảng biết kiểu phần tử của nó). Generics bị erase nên không kiểm tra được lúc chạy, do đó phải chặn từ compile time.
:::

:::interview[Khi nào đặt type parameter ở class, khi nào ở method?]{level=mid}
Ở class khi kiểu là một phần trạng thái của object và nhiều method phải nhất quán với nhau (`Cache<K, V>`, `Repository<T, ID>`); mỗi instance gắn với một bộ type argument. Ở method khi kiểu chỉ liên quan tới một lần gọi, đặc biệt là method `static` vì static không thấy type parameter của class. Dấu hiệu đặt sai: class có `<T>` mà chỉ một method dùng, hoặc phải tạo `Util<String>` chỉ để gọi một hàm tiện ích.
:::

:::interview[Vì sao `<T> void printArray(T[] arr)` không nhận `int[]`? API nên nhận mảng hay `List<T>`?]{level=mid}
`T` chỉ là kiểu tham chiếu, và `int[]` không phải `T[]` với bất kỳ `T` nào (autoboxing không áp dụng cho cả mảng), nên phải viết overload riêng cho mảng primitive. Trong API nghiệp vụ nên ưu tiên `List<T>`: type-safe lúc compile, có bản immutable, không có lỗi covariant `ArrayStoreException`. Mảng hợp với dữ liệu số lớn và code nóng về hiệu năng (`int[]` gọn hơn `List<Integer>` nhiều) hoặc varargs.
:::

### Senior

:::interview[Vì sao `Collections.max` có chữ ký `<T extends Object & Comparable<? super T>> T max(Collection<? extends T>)`?]{level=senior}
`Comparable<? super T>` để nhận các kiểu kế thừa `compareTo` từ lớp cha, như `LocalDate` implement `Comparable<ChronoLocalDate>`. `Collection<? extends T>` vì collection là producer. Phần `Object &` là mẹo tương thích nhị phân: erasure lấy bound đầu tiên, nên kiểu trả về sau erase là `Object` như bản `max` trước Java 5, thay vì `Comparable`, giúp code đã compile với API cũ không bị vỡ.
:::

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

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
