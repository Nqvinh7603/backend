---
title: "Generics trong Java: type safety, wildcard, PECS và type erasure"
description: "Từ generic class/method, bounded type, invariance, wildcard và quy tắc PECS đến type erasure, bridge method, heap pollution, type token và generics với record/sealed interface."
date: 2026-11-17
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [generics, wildcard, pecs, type-erasure, bounded-type, type-token]
---

Trước Java 5, mọi collection đều chứa `Object`. Muốn lấy phần tử ra thì phải ép kiểu, và nếu ai đó lỡ nhét nhầm một `Integer` vào danh sách tên, chương trình vẫn compile bình thường rồi nổ `ClassCastException` lúc chạy, thường ở một chỗ cách xa chỗ gây lỗi. **Generics** đưa thông tin kiểu vào chữ ký của class và method để compiler bắt lỗi đó ngay từ lúc biên dịch.

Hiểu generics ở mức dùng `List<String>` thì dễ. Phỏng vấn senior thường hỏi phần khó hơn: vì sao `List<Integer>` không phải là `List<Number>`, PECS là gì, type erasure gây ra những hạn chế nào, Jackson làm sao biết bạn muốn `List<User>` khi generics đã bị xoá lúc chạy. Bài này đi theo đúng thứ tự đó.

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

Điểm thứ hai rất đáng nhớ: generics không làm code chạy nhanh hơn hay "an toàn hơn" ở bytecode. Cast vẫn có, chỉ là do compiler sinh ra và được chứng minh là đúng (xem phần type erasure bên dưới).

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

Vì vậy generics trong Java là **invariant** (bất biến): `List<A>` và `List<B>` không có quan hệ cha con, bất kể `A` và `B` có quan hệ gì. Muốn có quan hệ thì phải dùng wildcard (phần 5).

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

## 5. Wildcard và quy tắc PECS

Invariance an toàn nhưng cứng nhắc. Hàm tính tổng nhận `List<Number>` sẽ không nhận `List<Integer>`, trong khi việc đọc số từ một `List<Integer>` hoàn toàn an toàn. **Wildcard** `?` cho phép nói "một kiểu nào đó mà tôi không biết chính xác", kèm hoặc không kèm giới hạn.

### 5.1. Unbounded wildcard `<?>`

`List<?>` nghĩa là "list của một kiểu cụ thể nào đó, tôi không biết là kiểu gì". Dùng khi code chỉ cần những thao tác không phụ thuộc kiểu phần tử: `size()`, `isEmpty()`, `clear()`, `remove(...)`, đọc phần tử ra dưới dạng `Object`.

```java
static void printAll(Collection<?> items) {
    for (Object item : items) System.out.println(item);
}
```

Không thể `add` vào `List<?>` (trừ `null`), vì compiler không biết kiểu thật là gì để kiểm tra. Ba thứ hay bị nhầm với nhau:

| | `List<Object>` | `List<?>` | `List` (raw) |
| --- | --- | --- | --- |
| Nhận `List<String>` làm đối số | Không | Có | Có (kèm cảnh báo khi dùng) |
| `add("x")` | Được, list chứa mọi thứ | Không (chỉ `add(null)`) | Được, kèm cảnh báo unchecked, có thể làm hỏng list |
| Đọc phần tử | `Object` | `Object` | `Object` |
| Type-safe | Có | Có | Không |

`List<?>` là cách viết type-safe của "list gì cũng được". Raw `List` thì không phải: nó tắt luôn việc kiểm tra kiểu.

Khi thật sự cần ghi vào một `List<?>` (ví dụ đổi chỗ hai phần tử), dùng **wildcard capture helper**: một method generic private "bắt" kiểu chưa biết thành một `T` có tên:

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

Chữ ký public vẫn gọn (`List<?>`), phần cài đặt vẫn type-safe. `Collections.swap` và `Collections.reverse` trong JDK dùng chữ ký `List<?>` như vậy.

### 5.2. Upper bounded wildcard `<? extends T>`

`List<? extends Number>` nhận `List<Number>`, `List<Integer>`, `List<Double>`... Bạn **đọc** được phần tử dưới dạng `Number`, nhưng **không ghi** được (trừ `null`):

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

Lý do không ghi được: compiler chỉ biết "đây là list của một kiểu con nào đó của `Number`". Nếu kiểu thật là `List<Double>` thì thêm `Integer` sẽ phá list. Không có giá trị nào (ngoài `null`) chắc chắn hợp lệ cho mọi kiểu con.

### 5.3. Lower bounded wildcard `<? super T>`

`List<? super Integer>` nhận `List<Integer>`, `List<Number>`, `List<Object>`. Bạn **ghi** được `Integer` (và lớp con của nó) vào, nhưng khi **đọc** thì chỉ biết chắc phần tử là `Object`:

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

### 5.4. PECS: Producer Extends, Consumer Super

Hai mục trên gom lại thành một quy tắc ngắn (Joshua Bloch đặt tên trong *Effective Java*):

- Tham số **cung cấp** (produce) giá trị `T` cho bạn đọc → dùng `? extends T`.
- Tham số **nhận** (consume) giá trị `T` bạn ghi vào → dùng `? super T`.
- Vừa đọc vừa ghi → dùng đúng `T`, không wildcard.

Ví dụ kinh điển là hàm copy, chữ ký giống hệt `Collections.copy` trong JDK:

```java
// JDK: public static <T> void copy(List<? super T> dest, List<? extends T> src)
static <T> void copyInto(Collection<? super T> dest, Collection<? extends T> src) {
    for (T item : src) dest.add(item);   // đọc từ producer, ghi vào consumer
}

List<Integer> ints = List.of(1, 2, 3);
List<Number> numbers = new ArrayList<>();
copyInto(numbers, ints);                 // T = Integer: src là List<Integer>, dest là List<Number>
```

Nếu chữ ký là `copy(List<T> dest, List<T> src)` thì lời gọi trên không compile được: không có `T` nào vừa bằng `Number` vừa bằng `Integer`.

PECS xuất hiện khắp JDK, nhận ra được nó giúp bạn đọc chữ ký API nhanh hơn nhiều:

| API | Chữ ký | Đọc theo PECS |
| --- | --- | --- |
| `Collection.addAll` | `addAll(Collection<? extends E> c)` | `c` là producer |
| `Collections.addAll` | `<T> addAll(Collection<? super T> c, T... elements)` | `c` là consumer |
| `List.sort` | `sort(Comparator<? super E> c)` | comparator "tiêu thụ" phần tử để so sánh |
| `Stream.map` | `<R> map(Function<? super T, ? extends R> mapper)` | input là consumer, output là producer |
| `Map.computeIfAbsent` | `computeIfAbsent(K key, Function<? super K, ? extends V> fn)` | tương tự |

Nhờ `Comparator<? super E>`, một `Comparator<Object>` (so theo `toString`) hay `Comparator<Number>` dùng được để sort `List<Integer>`.

Sơ đồ quan hệ cha con khi có wildcard (mũi tên chỉ từ con lên cha):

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

:::pitfall[`Collections.copy` không tự mở rộng list đích]{level=mid}
`Collections.copy(dest, src)` ghi đè bằng `set(i, ...)`, không gọi `add`. Nếu `dest.size() < src.size()` nó ném `IndexOutOfBoundsException: Source does not fit in dest`, kể cả khi `dest` là `new ArrayList<>(100)` (capacity 100 nhưng size vẫn là 0). Muốn sao chép sang list mới thì dùng `new ArrayList<>(src)` hoặc `dest.addAll(src)`; `Collections.copy` chỉ hợp khi muốn ghi đè phần đầu của một list đã có đủ phần tử.
:::

:::tradeoff[Wildcard hay type parameter trong chữ ký method]{level=senior}
`static void printAll(List<?> list)` và `static <T> void printAll(List<T> list)` nhận cùng tập đối số. Cách chọn:

- Type parameter chỉ xuất hiện **một lần** trong chữ ký → dùng wildcard, chữ ký gọn hơn, ý đồ rõ hơn ("tôi không quan tâm kiểu").
- Cần **liên kết** nhiều vị trí với nhau (input và output cùng kiểu, hai tham số cùng kiểu), hoặc cần ghi phần tử có kiểu đó → dùng `T`.
- **Không** trả về kiểu có wildcard (`List<? extends Number> find()`): caller sẽ phải mang wildcard đi khắp nơi. Wildcard thuộc về tham số, không thuộc về kiểu trả về.
- Bên trong có thể kết hợp: chữ ký public dùng wildcard, cài đặt gọi helper `<T>` (wildcard capture).
:::

:::til[Một lời gọi `List.of(...)` có thể khớp `List<Number>` dù biến `List<Integer>` thì không]{level=mid}
Với `static double total(List<Number> l)`, lời gọi `total(List.of(1, 2))` compile được: target typing của Java 8+ suy ra `List.of` phải trả `List<Number>` để khớp tham số. Nhưng `List<Integer> x = List.of(1, 2); total(x);` thì lỗi, vì `x` đã có kiểu cố định và generics là invariant. Đừng để ví dụ kiểu đầu đánh lừa rằng chữ ký `List<Number>` đủ linh hoạt; với API thật vẫn nên viết `List<? extends Number>`.
:::

## 6. Type erasure

### 6.1. Compiler làm gì với generics

Generics trong Java được cài đặt bằng **type erasure** (xoá kiểu). Khi compile, javac:

1. Kiểm tra kiểu với đầy đủ thông tin generics.
2. Thay mỗi type parameter bằng **erasure** của nó: bound đầu tiên nếu có (`<T extends Number>` thành `Number`), không thì `Object`. `List<String>` thành `List`.
3. Chèn `checkcast` ở những chỗ cần đưa giá trị về kiểu cụ thể.
4. Sinh **bridge method** khi cần giữ đa hình (6.3).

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

### 6.2. Hệ quả của erasure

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

### 6.3. Bridge method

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

### 6.4. Heap pollution và `@SafeVarargs`

**Heap pollution** là khi một biến có kiểu tham số hoá (ví dụ `List<String>`) trỏ tới object không thực sự có kiểu đó. Compiler cảnh báo `unchecked` mỗi khi có khả năng này; lỗi thật chỉ lộ ra sau, ở một cast do compiler chèn.

Nguồn phổ biến nhất là raw type (mục 7) và **varargs generic**. Varargs được cài đặt bằng mảng, mà không thể tạo mảng `T[]` thật, nên compiler tạo mảng theo erasure:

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

### 6.5. Erasure không xoá hết mọi thứ

Một hiểu lầm phổ biến (tài liệu nhập môn cũng hay viết vậy) là "lúc chạy mọi thông tin generics bị xoá sạch". Thực tế, **object** không biết type argument của nó, nhưng **khai báo** thì vẫn giữ: chữ ký generic của class, field, method, và kiểu cha được lưu trong attribute `Signature` của file `.class`, đọc được qua reflection.

```java
class Holder {
    Map<String, List<Integer>> data;
}

Field f = Holder.class.getDeclaredField("data");
System.out.println(f.getGenericType());
// java.util.Map<java.lang.String, java.util.List<java.lang.Integer>>
```

Đây là nền tảng của type token ở phần 9: Spring biết bean nào inject vào `Repository<User>`, Jackson biết field `List<Address>` cần deserialize thành `Address`, đều nhờ đọc metadata khai báo này.

:::til[Erasure xoá type argument khỏi object, nhưng chữ ký khai báo vẫn còn trong file `.class`]{level=senior}
`new ArrayList<String>()` lúc chạy không biết mình chứa `String`. Nhưng kiểu khai báo của field, tham số, kiểu trả về và kiểu cha (`class UserRepo extends BaseRepo<User>`) được lưu trong attribute `Signature` và đọc được bằng `Field.getGenericType()`, `Method.getGenericReturnType()`, `Class.getGenericSuperclass()`. Spring (`ResolvableType`), Jackson, Hibernate dựa vào đó để biết `List<Address>` chứa gì. Câu "generics bị xoá hoàn toàn lúc runtime" là sai.
:::

## 7. Raw type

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

## 8. Reifiable type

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

## 9. Lấy lại kiểu lúc runtime: type token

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

**Super type token**: `Class<T>` không biểu diễn được `List<User>` (chỉ có `List.class`). Mẹo của Neal Gafter: tạo một **anonymous subclass** của một class generic trừu tượng. Kiểu cha của anonymous class được ghi vào file `.class` (mục 6.5), nên đọc lại được:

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

## 10. Generics với record và sealed interface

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
- `Err<T>` không dùng `T` trong field nào, nhưng vẫn phải có `T` để là `Result<T>`. Nếu muốn lỗi cũng có kiểu, dùng `Result<T, E>` (bài tập 3 mở rộng ý này).

Mẫu này hay gặp trong backend: kết quả validate, kết quả gọi service ngoài, event trong event sourcing (`sealed interface OrderEvent`), response DTO dạng `ApiResponse<T>`.

:::tradeoff[`Result<T>` sealed hay ném exception cho lỗi nghiệp vụ]{level=senior}
- **Exception**: tự lan lên, gom xử lý tập trung được (`@RestControllerAdvice`), quen thuộc với mọi dev Java, tích hợp với `@Transactional` rollback. Nhưng chữ ký method không cho biết có thể thất bại thế nào (unchecked), và tốn chi phí tạo stack trace nếu dùng cho luồng thường xuyên.
- **`Result<T>` sealed**: lỗi nằm trong kiểu trả về, `switch` exhaustive buộc caller xử lý mọi trường hợp, rẻ. Đổi lại phải truyền tay qua từng tầng (`map`/`flatMap`), không tự kích hoạt rollback, và lạ với team quen exception.
- Thực tế: exception cho lỗi bất thường và lỗi phải dừng request; `Result` cho kết quả "thất bại là chuyện bình thường" như validate hàng loạt, gọi đối tác, parse dữ liệu từng dòng. Xem thêm [Exception trong Java](/posts/exception-trong-java).
:::

Trong Spring bạn dùng generics hằng ngày mà ít để ý: `JpaRepository<User, Long>` (xem [ORM và JPA](/posts/orm-va-jpa)), `ResponseEntity<UserDto>`, `Optional<T>`, `Page<T>`. Spring còn **inject theo generic type**: nếu có `Validator<User>` và `Validator<Order>` là hai bean, `@Autowired Validator<User> v` sẽ nhận đúng bean đầu, nhờ đọc metadata khai báo ở mục 6.5 (xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection)).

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

### Bài 2: Kho hàng với `InventoryItem<T>`

Đề (diễn đạt lại): class `InventoryItem<T>` có mã (số hoặc SKU chuỗi), tên, giá; một class tiện ích có method in thông tin một item và method tính tổng giá của một list item; trong `main` tạo một list chứa cả item mã số và item mã chuỗi rồi in và tính tổng.

Cái bẫy trong đề: nếu viết `static <T> double calculateTotalPrice(List<InventoryItem<T>> items)` thì **không** truyền được list chứa cả `InventoryItem<Integer>` lẫn `InventoryItem<String>`, vì `T` phải là một kiểu duy nhất. Hàm tính tổng không quan tâm kiểu mã, nên dùng wildcard:

```java
final class InventoryItem<T> {
    private final T id;
    private final String name;
    private final BigDecimal price;

    InventoryItem(T id, String name, BigDecimal price) {
        this.id = Objects.requireNonNull(id);
        this.name = Objects.requireNonNull(name);
        if (price.signum() < 0) throw new IllegalArgumentException("price must be >= 0");
        this.price = price;
    }

    T id() { return id; }
    String name() { return name; }
    BigDecimal price() { return price; }
}

final class InventoryUtils {
    private InventoryUtils() {}

    static void printItemInfo(InventoryItem<?> item) {
        System.out.printf("ID: %s, Name: %s, Price: %s%n", item.id(), item.name(), item.price());
    }

    // producer, không quan tâm kiểu id -> ? extends InventoryItem<?>
    static BigDecimal totalPrice(Collection<? extends InventoryItem<?>> items) {
        BigDecimal total = BigDecimal.ZERO;
        for (InventoryItem<?> item : items) total = total.add(item.price());
        return total;
    }

    // ở đây T thật sự liên kết hai tham số: id cần tìm phải cùng kiểu với id của item
    static <T> Optional<InventoryItem<T>> findById(Collection<InventoryItem<T>> items, T id) {
        for (InventoryItem<T> item : items) {
            if (item.id().equals(id)) return Optional.of(item);
        }
        return Optional.empty();
    }
}

List<InventoryItem<?>> items = List.of(
        new InventoryItem<>(101, "Laptop", new BigDecimal("1500.00")),
        new InventoryItem<>("SKU-555", "Phone", new BigDecimal("999.99")));
items.forEach(InventoryUtils::printItemInfo);
System.out.println("Total price: " + InventoryUtils.totalPrice(items));   // 2499.99
```

`totalPrice` nhận được cả `List<InventoryItem<?>>` lẫn `List<InventoryItem<Integer>>`. Giá dùng `BigDecimal` để tổng không bị sai số như `double`.

:::pitfall[`List<Box<T>>` không nhận list trộn `Box<Integer>` và `Box<String>`]{level=mid}
Chữ ký `static <T> double total(List<InventoryItem<T>> items)` buộc mọi phần tử có **cùng** `T`. Một `List<InventoryItem<?>>` chứa cả item mã số lẫn item mã chuỗi sẽ không truyền vào được (`method cannot be applied to given types`). Nếu method không cần biết `T`, dùng `Collection<? extends InventoryItem<?>>`: nhận cả list trộn lẫn list đồng nhất `List<InventoryItem<Integer>>`.
:::

### Bài 3: `Result<T>` với `map` và `flatMap`

Đề: mở rộng `Result<T>` sealed ở phần 10 với `map`, `flatMap`, `orElse`, rồi dùng để parse một chuỗi thành số dương và nhân đôi, không dùng exception để báo lỗi.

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

### Bài 4: Cache LRU generic

Đề: viết `LruCache<K, V>` giới hạn số phần tử, loại phần tử lâu không dùng nhất khi đầy, có `getOrCompute(key, loader)`.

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

Lưu ý: cache này **không thread-safe**. Trong production dùng Caffeine (hoặc `Collections.synchronizedMap` nếu tải nhẹ); đừng tự viết cache đồng thời. Bài này chủ yếu để luyện chữ ký PECS cho `loader` và `putAll`.

### Bài 5: Sửa chữ ký sai

Đề: các chữ ký sau compile được nhưng quá cứng. Sửa để chúng nhận được mọi đối số hợp lý.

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

### Bài 6: Container dị kiểu type-safe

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

:::interview[Generics giải quyết vấn đề gì?]{level=junior}
Đưa lỗi kiểu từ runtime về compile time: không nhét nhầm kiểu vào collection, không cần cast thủ công khi lấy ra (compiler tự chèn cast và đảm bảo nó đúng), và cho phép viết class/method tái sử dụng cho nhiều kiểu mà vẫn type-safe.
:::

:::interview[Generic class và generic method khác nhau thế nào?]{level=junior}
Generic class khai báo type parameter sau tên class (`class Box<T>`), mọi method instance dùng chung `T` đó và mỗi instance gắn với một type argument. Generic method tự khai báo type parameter trước kiểu trả về (`static <T> T first(List<T>)`), `T` chỉ sống trong một lần gọi và thường được suy ra từ đối số. Static method không dùng được type parameter của class, nên phải là generic method.
:::

:::interview[Vì sao không viết được `List<int>`?]{level=junior}
Do type erasure: type parameter bị thay bằng `Object` (hoặc bound), mà `int` không phải `Object`. Phải dùng wrapper `List<Integer>` (có chi phí boxing, mỗi phần tử là một object trên heap), hoặc dùng `int[]`, `IntStream`, thư viện primitive collection khi hiệu năng quan trọng.
:::

:::interview[`List<?>`, `List<Object>` và `List` khác nhau thế nào?]{level=junior}
`List<Object>` là list chứa mọi thứ, nhưng không nhận `List<String>` làm đối số (invariance). `List<?>` là list của một kiểu nào đó không biết, nhận được mọi list, đọc ra `Object`, không add được (trừ `null`), vẫn type-safe. `List` raw tắt kiểm tra kiểu, add gì cũng được và có thể làm hỏng list, chỉ để tương thích code cũ.
:::

### Mid

:::interview[Vì sao `List<Integer>` không phải là `List<Number>` trong khi `Integer[]` là `Number[]`?]{level=mid}
Generics invariant: nếu cho phép thì có thể `add(3.14)` vào một list thật ra là `List<Integer>`, và compiler không có cách nào bắt. Mảng covariant vì quyết định từ Java 1.0; để bù lại JVM kiểm tra mỗi lần ghi và ném `ArrayStoreException` lúc chạy (mảng biết kiểu phần tử của nó). Generics bị erase nên không kiểm tra được lúc chạy, do đó phải chặn từ compile time.
:::

:::interview[PECS là gì? Cho ví dụ trong JDK.]{level=mid}
Producer Extends, Consumer Super: tham số mà method đọc `T` ra thì dùng `? extends T`, tham số mà method ghi `T` vào thì dùng `? super T`, vừa đọc vừa ghi thì dùng `T`. Ví dụ `Collections.copy(List<? super T> dest, List<? extends T> src)`, `Collection.addAll(Collection<? extends E>)`, `List.sort(Comparator<? super E>)`, `Stream.map(Function<? super T, ? extends R>)`.
:::

:::interview[Type erasure là gì và gây ra những hạn chế nào?]{level=mid}
Compiler kiểm tra kiểu đầy đủ rồi xoá type argument: thay `T` bằng bound (hoặc `Object`), chèn cast, sinh bridge method. Hệ quả: không `List<int>`, không `new T()`, không `new T[]`, không `instanceof List<String>` trên `Object`, không field `static T`, không generic exception, không overload hai method chỉ khác type argument, và `ArrayList<String>.class == ArrayList<Integer>.class`. Lý do chọn erasure: tương thích ngược với code trước Java 5 mà không phải đổi JVM.
:::

:::interview[Bridge method là gì, khi nào compiler sinh ra?]{level=mid}
Method synthetic compiler thêm vào để giữ đa hình sau erasure. Ví dụ `class Name implements Comparable<Name>` có `compareTo(Name)`, nhưng interface sau erase là `compareTo(Object)`, nên compiler sinh `compareTo(Object)` cast sang `Name` rồi gọi bản thật. Cũng sinh khi override với kiểu trả về covariant. Gọi qua raw type với sai kiểu sẽ ném `ClassCastException` từ bridge. Framework dùng reflection phải lọc `Method.isBridge()`.
:::

:::interview[Làm sao tạo instance hoặc mảng của `T` khi `new T()` không được phép?]{level=mid}
Truyền kiểu vào: `Supplier<T>` (ví dụ `create(StringBuilder::new)`) cho object, `Class<T>` với `type.getDeclaredConstructor().newInstance()` nếu cần reflection, `Array.newInstance(type, n)` hoặc `IntFunction<T[]>` (`toArray(String[]::new)`) cho mảng. Supplier được ưu tiên vì không dùng reflection và kiểm tra được lúc compile.
:::

### Senior

:::interview[Jackson làm sao biết cần deserialize thành `List<User>` khi generics đã bị erase?]{level=senior}
Super type token: `new TypeReference<List<User>>() {}` tạo một anonymous subclass. Kiểu cha `TypeReference<List<User>>` được lưu trong attribute `Signature` của class đó, đọc bằng `getClass().getGenericSuperclass()` ra một `ParameterizedType` đầy đủ. Erasure chỉ xoá type argument khỏi object, không xoá khỏi khai báo. Spring dùng cùng kỹ thuật với `ParameterizedTypeReference` và `ResolvableType`. Nếu truyền `List.class`, Jackson chỉ tạo được list của `LinkedHashMap`.
:::

:::interview[Heap pollution là gì? `@SafeVarargs` dùng khi nào?]{level=senior}
Biến có kiểu tham số hoá trỏ tới object không đúng kiểu đó, ví dụ qua raw type hoặc unchecked cast; lỗi lộ ra muộn ở cast compiler chèn. Varargs generic là nguồn phổ biến vì mảng varargs được tạo theo erasure (`Object[]`): trả mảng đó ra ngoài sẽ gây `ClassCastException` ở caller. `@SafeVarargs` là cam kết method không ghi vào mảng và không để lộ nó; chỉ đặt được trên method static, final, private và constructor. Gắn sai chỉ giấu cảnh báo.
:::

:::interview[Khi nào dùng wildcard, khi nào dùng type parameter trong chữ ký method?]{level=senior}
Type parameter chỉ xuất hiện một lần → wildcard (gọn, rõ ý). Cần liên kết nhiều vị trí (input và output cùng kiểu, hai tham số cùng kiểu) hoặc cần ghi phần tử → type parameter. Áp PECS cho từng tham số. Không trả về kiểu có wildcard vì ép caller mang theo nó. Khi chữ ký public dùng `List<?>` mà cài đặt cần ghi, dùng private helper `<T>` (wildcard capture).
:::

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
| wildcard | /ˈwaɪldkɛərd/ | ký tự đại diện `?` | "A wildcard says I don't care about the exact element type." |
| invariant | /ɪnˈvɛəriənt/ | bất biến (không kế thừa theo type argument) | "Generics are invariant, so a list of integers isn't a list of numbers." |
| covariant | /koʊˈvɛəriənt/ | hiệp biến | "Arrays are covariant, which is why `ArrayStoreException` exists." |
| producer / consumer | /prəˈduːsər/ /kənˈsuːmər/ | bên cung cấp / bên tiêu thụ | "The source is a producer, so it takes `? extends T`." |
| type erasure | /taɪp ɪˈreɪʒər/ | xoá kiểu | "Because of type erasure, both lists share the same runtime class." |
| reifiable | /ˈriːɪfaɪəbəl/ | còn đủ thông tin kiểu lúc chạy | "You can only create arrays of reifiable types." |
| raw type | /rɔː taɪp/ | kiểu thô, không có type argument | "Raw types exist only for backward compatibility." |
| heap pollution | /hiːp pəˈluːʃən/ | ô nhiễm heap | "Returning a generic varargs array causes heap pollution." |
| bridge method | /brɪdʒ ˈmɛθəd/ | method cầu nối do compiler sinh | "The compiler generates a bridge method to preserve polymorphism." |
| unchecked warning | /ʌnˈtʃɛkt ˈwɔːrnɪŋ/ | cảnh báo không kiểm tra được | "I treat unchecked warnings as bugs unless I can prove the cast is safe." |
| type token | /taɪp ˈtoʊkən/ | giá trị đại diện cho một kiểu | "We pass a type token because the method needs the type at runtime." |
| backward compatibility | /ˈbækwərd kəmˌpætəˈbɪləti/ | tương thích ngược | "Erasure was chosen for backward compatibility with pre-Java 5 code." |
| exhaustive | /ɪɡˈzɔːstɪv/ | bao phủ đủ mọi trường hợp | "With a sealed interface, the switch is exhaustive without a default branch." |

---

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
