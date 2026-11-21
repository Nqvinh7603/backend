---
title: "Generics trong Java: wildcard và quy tắc PECS"
description: "Unbounded, upper bounded và lower bounded wildcard, quy tắc PECS qua các API trong JDK, wildcard capture, khi nào dùng wildcard thay cho type parameter, kèm Lab 10 InventoryItem có lời giải đầy đủ."
date: 2026-11-17
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [wildcard, pecs, upper-bounded-wildcard, lower-bounded-wildcard, wildcard-capture]
---

> Cụm bài **Generics trong Java**: [1. Generic class, method, bounded type](/posts/generics-trong-java) · **2. Wildcard và PECS** · [3. Type erasure và type token](/posts/generics-type-erasure)

[Phần 1](/posts/generics-trong-java) kết thúc ở invariance: `List<Integer>` không phải `List<Number>`, an toàn nhưng cứng nhắc. Bài này nói về **wildcard** (`<?>`, `<? extends T>`, `<? super T>`) và quy tắc **PECS**, công cụ để nới lỏng điều đó mà vẫn an toàn. Đọc xong, bạn chọn đúng wildcard cho từng tham số và đọc nhanh chữ ký JDK như `Collections.copy`, `Stream.map`, `List.sort`. Nên đọc phần 1 trước; vì sao generics không kiểm tra được lúc runtime nằm ở [phần 3](/posts/generics-type-erasure).

:::summary
- `List<?>`: list của một kiểu chưa biết. Nhận mọi list, đọc ra `Object`, không `add` được (trừ `null`).
- `? extends T`: **đọc** ra `T`, không ghi được. `? super T`: **ghi** `T` vào, đọc ra chỉ là `Object`.
- PECS: tham số cung cấp dữ liệu (producer) → `extends`; tham số nhận dữ liệu (consumer) → `super`; vừa đọc vừa ghi → `T`.
- Type parameter chỉ xuất hiện một lần trong chữ ký → dùng wildcard. Cần liên kết nhiều vị trí hoặc cần ghi → dùng `T`.
- Đánh đổi: wildcard làm API nhận được nhiều đối số hơn, nhưng chữ ký khó đọc hơn. Không trả về kiểu có wildcard.
- Bẫy số 1: `<T> total(List<Item<T>>)` buộc mọi phần tử cùng một `T`, nên không nhận list trộn `Item<Integer>` và `Item<String>`.

**Hình dung:** `? extends Number` là chiếc hộp dán nhãn "bên trong là một loại số nào đó": lấy ra chắc chắn được số, nhưng không dám bỏ gì vào. `? super Integer` là chiếc thùng "nhận Integer": bỏ vào luôn được, lấy ra thì chỉ biết đó là một đồ vật.
:::

::::sheet
### Wildcard là gì
Generic là **invariant**: `List<Integer>` không phải con của `List<Number>`, dù đọc số từ nó là an toàn. **Wildcard** `?` ("một kiểu nào đó chưa biết") nới lỏng điều này.

| Wildcard | Đọc ra | Ghi vào |
| --- | --- | --- |
| `List<?>` | `Object` | Chỉ `null` |
| `? extends Number` | `Number` | Chỉ `null` |
| `? super Integer` | `Object` | `Integer` và lớp con |

### `List<?>`, `List<Object>` và raw `List`
Ba thứ hay bị nhầm. `List<?>` là cách viết **type-safe** của "list gì cũng được"; raw `List` tắt luôn kiểm tra kiểu.

- `List<Object>`: không nhận `List<String>` làm đối số
- `List<?>`: nhận mọi list, không `add` được
- Raw `List`: nhận mọi list, `add` kèm cảnh báo unchecked
- Cần ghi vào `List<?>`: dùng helper `<T>` (wildcard capture)

### Quy tắc PECS
**Producer Extends, Consumer Super** (Joshua Bloch, *Effective Java*). Hỏi: method **đọc** từ tham số hay **ghi** vào nó?

```mermaid
flowchart TD
  Q{"Method làm gì với tham số?"}
  Q -->|"đọc T ra (producer)"| E["? extends T"]
  Q -->|"ghi T vào (consumer)"| S["? super T"]
  Q -->|"vừa đọc vừa ghi"| T["T, không wildcard"]
```

### PECS trong JDK
Nhận ra PECS giúp đọc chữ ký API nhanh hơn. Hàm copy đọc từ `src`, ghi vào `dest`, nên `List<Integer>` copy được vào `List<Number>`.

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

### Wildcard hay type parameter
Hai chữ ký `List<?>` và `<T> List<T>` nhận cùng tập đối số. Chọn theo việc `T` có cần **liên kết** nhiều vị trí không.

| Tình huống | Dùng |
| --- | --- |
| `T` xuất hiện một lần | Wildcard, gọn hơn |
| Input, output cùng kiểu | `T` |
| Cần ghi phần tử kiểu đó | `T` |
| Kiểu trả về | Không bao giờ wildcard |

### Ghi nhớ
- `extends` để đọc, `super` để ghi.
- `List<?>` type-safe, raw `List` thì không.
- Wildcard thuộc về tham số, không thuộc kiểu trả về.
- `Comparator<? super E>` cho phép sort bằng comparator của lớp cha.
### Điểm phỏng vấn
- Vì sao không `add` vào `? extends Number`? → Kiểu thật có thể là `List<Double>`.
- PECS là gì? → Producer dùng `extends`, consumer dùng `super`.
- `List<?>` khác `List<Object>`? → `List<?>` nhận `List<String>`, nhưng không ghi được.
### Lỗi thường gặp
- `<T> total(List<Item<T>>)` không nhận list trộn `Item<Integer>`, `Item<String>`.
- Trả về `List<? extends Number>`, bắt caller mang wildcard khắp nơi.
- Dùng raw `List` thay cho `List<?>`, mất kiểm tra kiểu.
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
Viết `legacyImport(List rows)` (raw type) gọi `rows.add("A;500")`, truyền `List<Credit>` vào. Compiler chỉ cảnh báo `unchecked call to add(E)`, list có 2 phần tử, và lỗi nổ ở chỗ khác: `ClassCastException: class java.lang.String cannot be cast to class miniwallet.core.generics.Entry` tại `Ledger.java:13`.

### Agent hỏi lại bạn
- Vì sao `List<Credit>` không phải `List<Entry>`, còn `Credit[]` lại là `Entry[]`?
- `type.cast` trong `EventBus` để làm gì khi kiểu đã bị erase?
- `copyInto` có cần type parameter `T` không, hay `List<?>` là đủ?
::::

## 1. Wildcard và quy tắc PECS

**Ý chính:** wildcard `?` nghĩa là "một kiểu nào đó mà tôi không biết chính xác". Chọn loại nào tuỳ vào việc method **đọc** từ tham số (`extends`) hay **ghi** vào tham số (`super`).

Invariance nghĩa là kiểu generic không kế thừa theo type argument. Hệ quả: hàm tính tổng nhận `List<Number>` sẽ từ chối `List<Integer>`, dù đọc số từ `List<Integer>` hoàn toàn an toàn. Wildcard sinh ra để gỡ chỗ cứng này.

### 1.1. Unbounded wildcard `<?>`

**Ý chính:** `List<?>` là cách viết type-safe của "list gì cũng được". Dùng khi code không phụ thuộc kiểu phần tử.

Các thao tác dùng được: `size()`, `isEmpty()`, `clear()`, `remove(...)`, và đọc phần tử ra dưới dạng `Object`.

```java
static void printAll(Collection<?> items) {
    for (Object item : items) System.out.println(item);
}
```

Không thể `add` vào `List<?>` (trừ `null`), vì compiler không biết kiểu thật để kiểm tra. Ba thứ hay bị nhầm với nhau:

| | `List<Object>` | `List<?>` | `List` (raw) |
| --- | --- | --- | --- |
| Nhận `List<String>` làm đối số | Không | Có | Có (kèm cảnh báo khi dùng) |
| `add("x")` | Được, list chứa mọi thứ | Không (chỉ `add(null)`) | Được, kèm cảnh báo unchecked, có thể làm hỏng list |
| Đọc phần tử | `Object` | `Object` | `Object` |
| Type-safe | Có | Có | Không |

Raw `List` (list viết thiếu type argument) tắt luôn việc kiểm tra kiểu, nên không thay được `List<?>`.

Khi thật sự cần ghi vào một `List<?>` (ví dụ đổi chỗ hai phần tử), dùng **wildcard capture helper**. Đó là một method generic private "bắt" kiểu chưa biết thành một `T` có tên:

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

::::deep[Bảng so sánh `List<?>` với type parameter `T`]
So sánh theo việc có thể làm gì với list:

| | `List<?>` | `<T> ... List<T>` |
| --- | --- | --- |
| Ý nghĩa | Một kiểu cụ thể nào đó, không biết là gì | Một kiểu cụ thể do caller quyết định, có tên `T` |
| Khai báo | Không cần khai báo gì thêm | Phải khai báo `<T>` trước kiểu trả về (hoặc trên class) |
| Dùng để định nghĩa class generic | Không (`class Box<?>` không hợp lệ) | Có |
| `add`/`set` phần tử | Không (trừ `null`) | Được, với giá trị kiểu `T` |
| `remove`, `clear` | Được | Được |
| Đọc phần tử | Ra `Object` | Ra `T`, không cần cast |
| Hợp với | Method chỉ đọc hoặc xoá, không quan tâm kiểu | Method cần ghi, trả về, hoặc liên kết kiểu giữa nhiều tham số |
::::

### 1.2. Upper bounded wildcard `<? extends T>`

**Ý chính:** `? extends T` cho **đọc** phần tử ra dưới dạng `T`, nhưng **không ghi** được (trừ `null`).

`List<? extends Number>` nhận `List<Number>`, `List<Integer>`, `List<Double>`...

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

### 1.3. Lower bounded wildcard `<? super T>`

**Ý chính:** `? super T` cho **ghi** `T` (và lớp con của nó) vào, nhưng khi **đọc** chỉ biết chắc phần tử là `Object`.

`List<? super Integer>` nhận `List<Integer>`, `List<Number>`, `List<Object>`.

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

### 1.4. PECS: Producer Extends, Consumer Super

**Ý chính:** tham số bạn đọc `T` ra thì dùng `? extends T`, tham số bạn ghi `T` vào thì dùng `? super T`. Vừa đọc vừa ghi thì dùng đúng `T`.

Tên quy tắc do Joshua Bloch đặt trong *Effective Java*:

- Tham số **cung cấp** (produce) giá trị `T` cho bạn đọc → `? extends T`.
- Tham số **nhận** (consume) giá trị `T` bạn ghi vào → `? super T`.
- Vừa đọc vừa ghi → `T`, không wildcard.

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

PECS xuất hiện khắp JDK. Nhận ra nó giúp đọc chữ ký API nhanh hơn nhiều:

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

:::tradeoff[Wildcard hay type parameter trong chữ ký method]{level=senior}
`static void printAll(List<?> list)` và `static <T> void printAll(List<T> list)` nhận cùng tập đối số. Cách chọn:

- Type parameter chỉ xuất hiện **một lần** trong chữ ký → dùng wildcard, chữ ký gọn hơn, ý đồ rõ hơn ("tôi không quan tâm kiểu").
- Cần **liên kết** nhiều vị trí với nhau (input và output cùng kiểu, hai tham số cùng kiểu), hoặc cần ghi phần tử có kiểu đó → dùng `T`.
- **Không** trả về kiểu có wildcard (`List<? extends Number> find()`): caller sẽ phải mang wildcard đi khắp nơi. Wildcard thuộc về tham số, không thuộc về kiểu trả về.
- Bên trong có thể kết hợp: chữ ký public dùng wildcard, cài đặt gọi helper `<T>` (wildcard capture).
:::

::::deep[Hai chi tiết dễ vấp: `Collections.copy` và target typing của `List.of`]
:::pitfall[`Collections.copy` không tự mở rộng list đích]{level=mid}
`Collections.copy(dest, src)` ghi đè bằng `set(i, ...)`, không gọi `add`. Nếu `dest.size() < src.size()` nó ném `IndexOutOfBoundsException: Source does not fit in dest`, kể cả khi `dest` là `new ArrayList<>(100)` (capacity 100 nhưng size vẫn là 0).

Muốn sao chép sang list mới thì dùng `new ArrayList<>(src)` hoặc `dest.addAll(src)`. `Collections.copy` chỉ hợp khi muốn ghi đè phần đầu của một list đã có đủ phần tử.
:::

:::til[Một lời gọi `List.of(...)` có thể khớp `List<Number>` dù biến `List<Integer>` thì không]{level=mid}
Với `static double total(List<Number> l)`, lời gọi `total(List.of(1, 2))` compile được. Lý do là target typing của Java 8+ (compiler suy kiểu từ chỗ giá trị được dùng): `List.of` phải trả `List<Number>` để khớp tham số.

Nhưng `List<Integer> x = List.of(1, 2); total(x);` thì lỗi, vì `x` đã có kiểu cố định và generics là invariant. Đừng để ví dụ đầu đánh lừa rằng chữ ký `List<Number>` đủ linh hoạt; với API thật vẫn nên viết `List<? extends Number>`.
:::
::::

## Bài tập

### Bài 1: Lab 10: kho hàng với `InventoryItem<T>`

**Đề (diễn đạt lại):**

- Class `InventoryItem<T>` có mã (số hoặc SKU chuỗi), tên, giá, constructor và getter/setter.
- Class tiện ích `InventoryUtils` có generic method `printItemInfo` in một item theo dạng `ID: ..., Name: ..., Price: ...`, và generic method `calculateTotalPrice` tính tổng giá của một list item.
- Trong `main`: tạo một list chứa cả item mã số lẫn item mã chuỗi, in từng item rồi in tổng tiền. Ví dụ hai item 1500 và 1200 thì in `Total price: 2700.0`.

Cái bẫy trong đề: nếu viết `static <T> double calculateTotalPrice(List<InventoryItem<T>> items)` thì **không** truyền được list chứa cả `InventoryItem<Integer>` lẫn `InventoryItem<String>`, vì `T` phải là một kiểu duy nhất. Hàm tính tổng không quan tâm kiểu mã, nên dùng wildcard.

:::pitfall[`List<Box<T>>` không nhận list trộn `Box<Integer>` và `Box<String>`]{level=mid}
Chữ ký `static <T> double total(List<InventoryItem<T>> items)` buộc mọi phần tử có **cùng** `T`. Một `List<InventoryItem<?>>` chứa cả item mã số lẫn item mã chuỗi sẽ không truyền vào được (`method cannot be applied to given types`).

Nếu method không cần biết `T`, dùng `Collection<? extends InventoryItem<?>>`: nhận cả list trộn lẫn list đồng nhất `List<InventoryItem<Integer>>`.
:::

::::deep[Lời giải Bài 1: code đầy đủ, output và giải thích]
Chạy được bằng `java Main.java`:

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

Giải thích:

- `calculateTotalPrice` nhận được cả `List<InventoryItem<?>>` (list trộn) lẫn `List<InventoryItem<Integer>>` (list đồng nhất): `? extends InventoryItem<?>` là producer (chỉ đọc ra) và không quan tâm kiểu mã.
- `printItemInfo` giữ đúng chữ ký generic mà đề yêu cầu. Lời gọi `items.forEach(InventoryUtils::printItemInfo)` vẫn compile dù phần tử là `InventoryItem<?>`, vì compiler "capture" kiểu chưa biết thành một `T` cho từng lần gọi. Vì `T` chỉ xuất hiện một lần trong chữ ký, viết `printItemInfo(InventoryItem<?> item)` là tương đương và gọn hơn.
- `findById` là chỗ `T` thật sự cần: nó buộc kiểu id cần tìm phải trùng kiểu id của item, nên `findById(laptops, "2")` bị chặn ngay lúc compile.
- Giá dùng `BigDecimal` thay vì `double` như đề để tổng tiền không bị sai số làm tròn; `new BigDecimal("1500.0")` in ra đúng `1500.0` như output mẫu.

Một senior sẽ cải thiện thêm:

- Bỏ setter của `price` và `name`: item bất biến, đổi giá thì tạo bản mới hoặc ghi lịch sử giá.
- Dùng `record InventoryItem<T>(T id, String name, BigDecimal price)` với compact constructor để validate.
- Cân nhắc lại việc cho mã có hai kiểu: trong hệ thống thật, một kiểu `Sku` riêng (record bọc `String`) rõ nghĩa hơn generic `T`.
::::

### Bài 2: Cache LRU generic

**Đề:** viết `LruCache<K, V>` giới hạn số phần tử, loại phần tử lâu không dùng nhất khi đầy, có `getOrCompute(key, loader)`. Mục đích chính là luyện chữ ký PECS cho `loader` và `putAll`.

::::deep[Lời giải Bài 2: `LruCache` trên `LinkedHashMap`]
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

### Bài 3: Sửa chữ ký sai

**Đề:** các chữ ký sau compile được nhưng quá cứng. Sửa để chúng nhận được mọi đối số hợp lý.

```java
// Trước
static double average(List<Number> nums)
static <T> void addAll(List<T> target, List<T> source)
static <T> T maxBy(List<T> items, Comparator<T> cmp)
static <T> void forEachMatching(List<T> src, Predicate<T> p, Consumer<T> action)
```

::::deep[Lời giải Bài 3: bốn chữ ký sau khi áp PECS]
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

## Ghi nhớ

- Giải thích được vì sao không `add` được vào `List<? extends Number>` và không đọc ra `Integer` được từ `List<? super Integer>`.
- Phân biệt được `List<?>`, `List<Object>` và raw `List`.
- Đọc được chữ ký `Collections.copy`, `List.sort`, `Stream.map` theo PECS.
- Biết khi nào dùng wildcard, khi nào dùng type parameter, và vì sao không trả về kiểu có wildcard.
- Viết được chữ ký hàm nhận list trộn `InventoryItem<Integer>` và `InventoryItem<String>`.

## Câu hỏi phỏng vấn

### Junior

:::interview[`List<?>`, `List<Object>` và `List` khác nhau thế nào?]{level=junior}
**`List<Object>` chứa mọi thứ nhưng không nhận `List<String>`; `List<?>` nhận mọi list và vẫn type-safe; raw `List` tắt kiểm tra kiểu.**

- `List<Object>`: không nhận `List<String>` làm đối số vì invariance.
- `List<?>`: list của một kiểu chưa biết, đọc ra `Object`, không add được (trừ `null`).
- `List` raw: add gì cũng được và có thể làm hỏng list, chỉ để tương thích code cũ.
:::

:::interview[Vì sao không `add` được `Integer` vào `List<? extends Number>`?]{level=junior}
**Vì list đó có thể đang là `List<Double>`, và thêm `Integer` vào sẽ phá list.**

Compiler chỉ biết "list của một kiểu con nào đó của `Number`": có thể là `List<Double>`, `List<Integer>` hay `List<Number>`. Không có giá trị nào (ngoài `null`) chắc chắn hợp lệ với mọi kiểu con. Vì vậy `? extends` chỉ để **đọc** (ra `Number`); muốn ghi thì dùng `? super Integer`.
:::

### Mid

:::interview[PECS là gì? Cho ví dụ trong JDK.]{level=mid}
**Producer Extends, Consumer Super: tham số mà method đọc `T` ra thì dùng `? extends T`, tham số mà method ghi `T` vào thì dùng `? super T`.** Vừa đọc vừa ghi thì dùng `T`.

Ví dụ: `Collections.copy(List<? super T> dest, List<? extends T> src)`, `Collection.addAll(Collection<? extends E>)`, `List.sort(Comparator<? super E>)`, `Stream.map(Function<? super T, ? extends R>)`.
:::

:::interview[Viết chữ ký cho hàm tính tổng giá của một list chứa cả `InventoryItem<Integer>` lẫn `InventoryItem<String>`.]{level=mid}
**`static BigDecimal total(Collection<? extends InventoryItem<?>> items)`.**

Chữ ký `<T> total(List<InventoryItem<T>>)` sai vì `T` phải là một kiểu duy nhất cho cả list, nên list trộn không truyền vào được. `InventoryItem<?>` nói "item với mã kiểu gì cũng được", `? extends` cho phép truyền cả `List<InventoryItem<Integer>>`. Method chỉ đọc giá nên đây là producer.
:::

:::interview[Wildcard capture là gì? Khi nào cần helper method?]{level=mid}
**Capture là việc compiler đặt một tên tạm cho kiểu chưa biết của `List<?>`. Cần helper khi phải ghi lại vào list đó.**

Tên tạm hiện trong lỗi dạng `CAP#1`. Bạn không viết được tên đó, nên không thể `set` phần tử vừa đọc ra trở lại list. Cách giải là gọi một private generic method `<T> void helper(List<T> list)`: compiler suy ra `T` = kiểu đã capture, và bên trong helper đọc ghi bình thường. Nhờ vậy chữ ký public vẫn là `List<?>` gọn gàng, như `Collections.swap` và `Collections.reverse`.
:::

:::interview[Vì sao `List.sort` nhận `Comparator<? super E>` chứ không phải `Comparator<E>`?]{level=mid}
**Vì comparator tiêu thụ phần tử (nhận vào để so sánh), nên theo PECS là `? super E`.**

Nhờ đó một `Comparator<Number>` hay `Comparator<Object>` dùng được để sort `List<Integer>`, và một comparator viết cho lớp cha (`Comparator<Employee>`) dùng được cho list lớp con (`List<Manager>`). Với `Comparator<E>` thì phải viết lại comparator cho từng kiểu con.
:::

### Senior

:::interview[Khi nào dùng wildcard, khi nào dùng type parameter trong chữ ký method?]{level=senior}
**Type parameter chỉ xuất hiện một lần → wildcard. Cần liên kết nhiều vị trí hoặc cần ghi phần tử → type parameter.**

- Wildcard gọn và rõ ý hơn khi không quan tâm kiểu.
- "Liên kết" nghĩa là input và output cùng kiểu, hoặc hai tham số cùng kiểu.
- Áp PECS cho từng tham số.
- Không trả về kiểu có wildcard vì ép caller mang theo nó.
- Khi chữ ký public dùng `List<?>` mà cài đặt cần ghi, dùng private helper `<T>` (wildcard capture).
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| wildcard | /ˈwaɪldkɛərd/ | ký tự đại diện `?` | "A wildcard says I don't care about the exact element type." |
| producer / consumer | /prəˈduːsər/ /kənˈsuːmər/ | bên cung cấp / bên tiêu thụ | "The source is a producer, so it takes `? extends T`." |
| invariant | /ɪnˈvɛəriənt/ | bất biến (không kế thừa theo type argument) | "Generics are invariant, so a list of integers isn't a list of numbers." |
| upper bound | /ˈʌpər baʊnd/ | giới hạn trên (`? extends T`) | "An upper-bounded wildcard lets me read elements as T." |
| lower bound | /ˈloʊər baʊnd/ | giới hạn dưới (`? super T`) | "With a lower bound I can safely add a T to the list." |
| unbounded wildcard | /ʌnˈbaʊndɪd/ | wildcard không giới hạn (`?`) | "`List<?>` is the type-safe way to say any list." |
| wildcard capture | /ˈwaɪldkɛərd ˈkæptʃər/ | compiler đặt tên tạm cho `?` | "A private helper uses wildcard capture so the public signature can stay `List<?>`." |
| method signature | /ˈmɛθəd ˈsɪɡnətʃər/ | chữ ký method | "Wildcards belong in parameter types, not in the return type of the signature." |

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
