---
title: "Nested class và lambda: tham chiếu ẩn tới outer, effectively final và chọn loại nào"
description: "Vì sao một listener nhỏ giữ cả object 50 MB không cho GC thu hồi: closure giữ thứ nó dùng. Hai câu hỏi để chọn static nested, inner, anonymous class, lambda hay record; vì sao lambda chỉ đọc biến effectively final; cách duyệt callback và listener do AI viết."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [nested-class, inner-class-memory-leak, anonymous-class, lambda, effectively-final]
---

> Cụm bài **Enum và nested class**: [1. Enum là một class](/posts/enum-va-nested-class) · [2. Enum ở production](/posts/enum-trong-database-va-api) · **3. Nested class và lambda**

:::summary
```mermaid
flowchart LR
  G["static LISTENERS<br/>(sống mãi)"] --> L["listener<br/>inner class"]
  L -->|"this$0"| J["ReportJob"]
  J --> B["buffer 50 MB"]
```

- Mọi callback mang theo thứ nó dùng; inner class, anonymous class và lambda dùng `this` giữ tham chiếu mạnh tới outer.
- Đưa callback đó vào chỗ sống lâu (event bus tĩnh, executor, cache) là outer không bao giờ được GC thu hồi.
- Mặc định static nested, builder luôn static; dữ liệu bất biến dùng record; một hàm dùng lambda.
- Lambda chỉ đọc biến cục bộ effectively final vì nhận bản sao giá trị; `this` trong lambda là class bao quanh.
- Duyệt code AI: callback nào giữ `this`, sống lâu hơn ai, và ai huỷ đăng ký nó.

**Đọc tiếp nếu:** service của bạn đăng ký listener, lên lịch task hay cache lambda, hoặc heap sau GC cứ tăng dần.
:::

::::sheet
### Bốn loại nested class
Khác nhau ở hai điểm: có **gắn với một outer instance** không, và dùng được ở phạm vi nào. Mặc định chọn **static nested**.

| Loại | Gắn outer | Dùng điển hình |
| --- | --- | --- |
| Static nested | không | Builder, node, DTO phụ |
| Inner | có | iterator, view lên outer |
| Local | có, nếu non-static | helper trong một method |
| Anonymous | có, nếu non-static | implement một lần |

### Chọn loại nào
Đi theo câu hỏi: chỉ là một hàm? cần state của outer? là dữ liệu bất biến? Record, enum, interface lồng đều **ngầm static**.

```mermaid
flowchart TD
  A["Cần một kiểu phụ"] --> B{"Chỉ là một hàm?"}
  B -->|có| L["Lambda, method reference"]
  B -->|không| C{"Cần state của outer?"}
  C -->|không| D{"Dữ liệu bất biến?"}
  D -->|có| R["Record lồng"]
  D -->|không| S["Static nested"]
  C -->|có| I["Inner hoặc anonymous"]
```

### Tham chiếu ẩn tới outer
Inner class, anonymous class và lambda dùng `this` đều giữ **tham chiếu mạnh** tới outer. Đưa vào chỗ sống lâu là outer không được thu hồi.

- Compiler thêm field ẩn `this$0` vào inner class
- Listener inner đăng ký vào event bus tĩnh: rò bộ nhớ
- Thử: buffer 50 MB × 100 job với `-Xmx512m` là OOM
- Sửa: static nested chỉ nhận thứ nó cần

### Effectively final
Lambda có thể chạy sau khi method return, trên thread khác, nên nó nhận **bản sao giá trị** biến cục bộ. Cho gán lại thì bản sao lệch bản gốc, nên Java cấm.

```java
int count = 0;
Runnable r = () -> count++;  // lỗi biên dịch
// field thì được: lambda giữ this
// stream: dùng count(), sum(), reduce
```

### Lambda khác anonymous class
Lambda không chỉ là cú pháp ngắn. Khác nhau ở `this`, kiểu đích và state.

| Khía cạnh | Anonymous | Lambda |
| --- | --- | --- |
| `this` | chính nó (`Demo$1`) | class bao quanh |
| Target | interface, class bất kỳ | functional interface |
| Field riêng | có | không |

### Ghi nhớ
- Builder luôn là static nested.
- Túi dữ liệu bất biến: dùng record.
- Tập trường hợp mang dữ liệu: sealed interface + record.
- Logic dài vài dòng: tách method có tên.
### Điểm phỏng vấn
- Static nested khác inner? → Inner giữ tham chiếu tới một outer instance.
- Vì sao lambda cần effectively final? → Nó nhận bản sao giá trị biến cục bộ.
- `this` trong lambda là gì? → Object của class bao quanh.
### Lỗi thường gặp
- Double brace initialization: anonymous subclass giữ luôn outer object.
- Lách effectively final bằng `int[]`, rồi chạy `parallelStream()`.
- Bỏ `static` khỏi nested class khi không cần outer.
::::

## 1. Vấn đề thật

Mỗi `ReportJob` giữ buffer 50 MB và đăng ký một listener đếm sự kiện vào event bus tĩnh. Job nào cũng chạy xong, vậy mà tới job thứ 100, service chạy `-Xmx512m` chết vì `OutOfMemoryError`. Heap dump chỉ ra: `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`.

## 2. Vì sao một callback nhỏ giữ cả object lớn

**Ý chính:** callback là một closure: hàm mang theo ngữ cảnh nó dùng. Chỗ giữ closure sống bao lâu thì mọi thứ closure chạm tới sống bấy lâu, kể cả object bao ngoài.

```mermaid
flowchart LR
  R["GC root:<br/>static field, thread đang chạy"] --> H["Chỗ sống lâu:<br/>event bus, executor, cache"]
  H --> C["Closure:<br/>listener, callback, task"]
  C -->|"dùng this hay field"| O["Object bao ngoài"]
  O --> D["Dữ liệu lớn nó giữ"]
```

GC chỉ thu hồi object không còn đường nào từ GC root tới, nên rò rỉ ở đây là một tham chiếu bị quên.

| Ngôn ngữ | Closure giữ gì | Rò rỉ điển hình |
| --- | --- | --- |
| Java | inner, anonymous class: outer instance; lambda: `this` nếu dùng field hay method | listener trong event bus tĩnh, task định kỳ không huỷ |
| JavaScript, Node.js | mọi biến trong scope nó dùng | `addEventListener`, `setInterval` không gỡ |
| C# | `this` và biến bị capture | `event += handler` không có `-=` |
| Go | biến bị capture, theo tham chiếu | goroutine chờ channel không bao giờ đóng |

Go, JavaScript, C# capture **chính biến**; Java capture **bản sao giá trị**, nên cấm gán lại biến cục bộ đã bị capture: quy tắc effectively final.

## 3. Mô hình tư duy

**Ý chính:** trước khi khai báo một kiểu phụ hay truyền một hàm đi, hỏi hai câu: nó có cần object bao ngoài không, và nó có sống lâu hơn object đó không.

Không cần outer thì đừng giữ outer; sống lâu hơn outer thì phải có đường huỷ đăng ký.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Static nested class | kiểu phụ có state, không cần outer (builder, node, DTO phụ) | cần đọc state của một outer instance cụ thể |
| Inner class | object phụ chỉ có nghĩa gắn với outer (iterator, view) | được đưa vào chỗ sống lâu hơn outer |
| Lambda, method reference | một hàm của functional interface | cần state riêng, nhiều method, hoặc `this` trỏ vào chính handler |
| Anonymous class | extends class (kể cả abstract), interface nhiều method, cần field riêng | chỉ là một hàm: dùng lambda |
| Local class | helper có tên dùng nhiều lần trong một method | đã có lambda hay local record làm được |
| Record lồng | dữ liệu bất biến, so sánh theo giá trị | object có state thay đổi |
| Sealed interface + record | tập trường hợp cố định, mỗi trường hợp mang dữ liệu riêng | biến thể do người khác mở rộng |

## 4. Trong Java

**Ý chính:** compiler thêm field ẩn `this$0` vào inner class dùng outer; sửa rò rỉ là cho listener chỉ nhận thứ nó cần và luôn huỷ đăng ký.

```java
class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    // Lỗi: class OnPriceChanged (không static) dùng field của outer, nên có this$0 -> ReportJob
    // Sửa: static nested, chỉ nhận đúng bộ đếm nó cần
    static final class OnPriceChanged implements Consumer<String> {
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }

    @Override public void close() { if (unsubscribe != null) unsubscribe.run(); }
}
```

Đổi listener sang lambda `e -> handled++` không cứu được, vì lambda đó vẫn capture `this`. Ngôn ngữ khác: C# gỡ handler bằng `-=`; Node.js gọi `removeEventListener`; Go huỷ `context`. Code đơn hàng ở Bài 2, demo rò rỉ và demo `this` trong bài đã chạy trên JDK 21.

::::deep[Lời mở đầu cũ, sơ đồ chọn và hình dung]
Chọn sai loại nested class có hệ quả thật: một inner class làm listener có thể giữ một object 50 MB mãi không được thu hồi. Bài tập có Lab 07 (nay là Bài 2) kèm lời giải; không cần đọc [phần 1](/posts/enum-va-nested-class) trước vì enum `OrderStatus` được viết lại ở đây. Code dùng Java 21.

Hình dung: inner class như đứa trẻ nắm tay bố mẹ (outer): còn ai giữ đứa trẻ thì bố mẹ cũng không đi đâu được.
::::

::::deep[Bốn loại nested class: bảng đầy đủ, static nested, inner, local, anonymous]
Khác nhau ở hai điểm: có gắn với outer instance không, và dùng được ở phạm vi nào.

| Loại | Gắn outer instance | Dùng điển hình |
| --- | --- | --- |
| Static nested | Không | Builder, node cấu trúc dữ liệu, DTO phụ |
| Inner | Có (`Outer.this`) | Iterator, view lên dữ liệu outer |
| Local | Có, nếu ngữ cảnh non-static | Helper dùng nhiều lần trong một method |
| Anonymous | Có, nếu ngữ cảnh non-static | Implement interface/class một lần |

Record, enum và interface khai báo lồng (kể cả trong method, từ Java 16) đều **ngầm là static**.

```mermaid
flowchart TD
  A["Cần một kiểu phụ cho class này"] --> B{"Chỉ là một hàm của interface có 1 method?"}
  B -->|Có| L["Lambda hoặc method reference"]
  B -->|Không| C{"Cần đọc state của một outer instance cụ thể?"}
  C -->|Không| D{"Là dữ liệu bất biến?"}
  D -->|Có| R["Record lồng (ngầm static)"]
  D -->|Không| S["Static nested class"]
  C -->|Có| E{"Chỉ dùng trong một method?"}
  E -->|Không| I["Inner class"]
  E -->|"Có, dùng 1 lần"| AN["Anonymous class"]
  E -->|"Có, dùng nhiều lần"| LC["Local class"]
```

**Bảng đầy đủ bốn loại**

| Loại | Khai báo ở đâu | Gắn với outer instance | Truy cập được | Dùng điển hình |
| --- | --- | --- | --- | --- |
| Static nested class | Trong thân class, có `static` | Không | Static member của outer (kể cả `private`) | Builder, node của cấu trúc dữ liệu, DTO phụ |
| Inner class | Trong thân class, không `static` | Có (`Outer.this`) | Mọi member của outer instance | Iterator của collection, view lên dữ liệu outer |
| Local class | Trong method/khối lệnh, có tên | Có, nếu ở ngữ cảnh non-static | Outer + biến cục bộ effectively final | Helper dùng nhiều lần trong một method |
| Anonymous class | Ngay trong biểu thức `new`, không tên | Có, nếu ở ngữ cảnh non-static | Như local class | Implement một interface/class một lần |

**1.1. Static nested class**

Một class top-level đặt trong namespace của class khác: không giữ outer instance, nhưng truy cập được member `private` của outer (và ngược lại).

```java
public final class HttpCall {
    private final String url;
    private final String method;
    private final Map<String, String> headers;
    private final Duration timeout;

    private HttpCall(Builder b) {
        this.url = b.url;
        this.method = b.method;
        this.headers = Map.copyOf(b.headers);
        this.timeout = b.timeout;
    }

    public static Builder to(String url) { return new Builder(url); }

    public static final class Builder {
        private final String url;
        private String method = "GET";
        private final Map<String, String> headers = new LinkedHashMap<>();
        private Duration timeout = Duration.ofSeconds(5);

        private Builder(String url) { this.url = Objects.requireNonNull(url, "url"); }

        public Builder method(String method) { this.method = method; return this; }
        public Builder header(String name, String value) { headers.put(name, value); return this; }
        public Builder timeout(Duration timeout) { this.timeout = timeout; return this; }
        public HttpCall build() { return new HttpCall(this); }
    }
}

HttpCall call = HttpCall.to("https://api.example.com/orders")
        .method("POST")
        .header("Content-Type", "application/json")
        .build();
```

Builder phải là static vì lúc dùng builder chưa có `HttpCall` nào làm outer. Ví dụ khác trong JDK: `HashMap.Node`, `Map.Entry`, `AbstractMap.SimpleEntry`.

**1.2. Inner class và tham chiếu ẩn tới outer**

Phải có outer object mới tạo được inner object, và nó dùng field của outer như của mình; cái giá là một tham chiếu mạnh tới outer.

```java
public class Playlist {
    private final List<String> songs = new ArrayList<>();
    private int version;

    public class Cursor {
        private int index;
        private final int expectedVersion = version;   // đọc field của outer

        public String next() {
            if (version != expectedVersion) throw new ConcurrentModificationException();
            return songs.get(index++);                 // tương đương Playlist.this.songs
        }
    }
}

Playlist playlist = new Playlist();
Playlist.Cursor cursor = playlist.new Cursor();        // cú pháp outer.new Inner()
```

Compiler thêm field ẩn `final Playlist this$0` và một tham số ẩn cho constructor. Dùng inner đúng chỗ khi object phụ chỉ có nghĩa gắn với object chính, như `ArrayList.Itr` của `ArrayList.iterator()`.

:::pitfall[Inner class và lambda giữ tham chiếu ẩn tới outer object, gây rò rỉ bộ nhớ]{level=senior}
Đưa inner class, anonymous class, lambda dùng `this`/field vào chỗ sống lâu (event bus tĩnh, executor chạy mãi, entry cache) thì outer và mọi thứ nó giữ không bao giờ được GC thu hồi.

Thử: `ReportJob` giữ buffer 50 MB, đăng ký inner listener `handled++`; 100 job với `-Xmx512m` là `OutOfMemoryError`. Heap dump: `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`. Sửa: listener static nested chỉ nhận thứ cần (một `AtomicInteger`), và luôn huỷ đăng ký.
:::

**JDK 18 bỏ `this$0` khi không dùng outer, và ngoại lệ Serializable**

Từ Java 16 (JEP 395), inner class được khai báo member static, kể cả record lồng; trước đó chỉ hằng số (constant variable) mới được.

:::til[Từ JDK 18, javac bỏ field `this$0` nếu inner class không dùng tới outer]{level=senior}
Trước JDK 18, mọi inner class và anonymous class trong ngữ cảnh non-static đều có `this$0`, kể cả khi không dùng. Từ JDK 18 (JDK-8271623), javac chỉ giữ field đó khi thân class thật sự dùng outer instance; ngoại lệ là class `Serializable`, vẫn luôn giữ.

Kiểm tra bằng `Inner.class.getDeclaredFields()`: inner class trống không có `this$0`, nhưng chỉ cần đọc một field của outer là nó xuất hiện. Vì vậy một anonymous `HashMap` (vốn Serializable) trong method non-static vẫn luôn giữ outer. Đừng dựa vào tối ưu này để tránh rò rỉ; mặc định vẫn là static nested.
:::

**1.3. Local class**

Khai báo trong method hoặc khối lệnh, có tên, chỉ dùng trong phạm vi đó; đọc được field của outer và biến cục bộ **effectively final** (gán đúng một lần).

```java
void exportReport(List<Order> orders, String tenant) {
    class Row {
        final String id;
        final String amount;
        Row(Order o) {
            this.id = tenant + "-" + o.id();            // dùng biến cục bộ của method
            this.amount = o.total().toPlainString();
        }
        String toCsv() { return id + "," + amount; }
    }
    orders.stream().map(Row::new).map(Row::toCsv).forEach(System.out::println);
}
```

Ít gặp trong code hiện đại vì đã có lambda hoặc **local record**. Local record, local enum, local interface (Java 16+) ngầm là static, nên **không** đọc được biến cục bộ hay `this` của method bao quanh.

**Local record không đọc được biến cục bộ**

Ví dụ `record R(int v) { String show() { return prefix + v; } }` với `prefix` là biến cục bộ là lỗi biên dịch. Muốn dùng giá trị đó, truyền nó vào làm component của record.

**1.4. Anonymous class**

Khai báo và tạo instance trong cùng một biểu thức, không tên; implement interface hoặc extends class (kể cả abstract), có field và nhiều method.

```java
Comparator<Order> byTotalDesc = new Comparator<>() {
    @Override
    public int compare(Order a, Order b) {
        return b.total().compareTo(a.total());
    }
};
```

Lambda đã thay gần hết cho interface một abstract method. Anonymous class còn chỗ khi cần extends abstract class, implement interface nhiều method, hoặc cần state riêng.

:::pitfall[Double brace initialization tạo một anonymous subclass giữ outer object]{level=mid}
`new HashMap<>() {{ put("a", 1); }}` là **anonymous subclass** của `HashMap`, mỗi chỗ dùng sinh một class mới (`Outer$1`, `Outer$2`...). Vì `HashMap` là `Serializable`, trong method non-static nó luôn giữ `this$0`, kể cả từ JDK 18.

Dùng `Map.of(...)`, `List.of(...)` (bất biến) hoặc tạo map rồi `put` bình thường.
:::

**Anonymous class trước Java 8 và double brace**

- Trước Java 8, anonymous class là cách duy nhất để truyền "một hàm" đi.
- Double brace là anonymous subclass kèm một instance initializer; `getClass()` không còn là `HashMap`. Trả map ra ngoài hay đưa vào cache là giữ luôn outer.
::::

::::deep[Effectively final: vì sao lambda chỉ đọc được biến cục bộ gán một lần]
Lambda có thể chạy sau khi method return, trên thread khác, nên compiler **sao chép giá trị** biến cục bộ vào nó; cho gán lại thì bản sao lệch bản gốc, nên Java cấm.

```java
int count = 0;
Runnable r = () -> count++;   // lỗi: local variables referenced from a lambda expression
                              //      must be final or effectively final
```

Quy tắc áp dụng cho lambda, anonymous class, local class, và chỉ cho **biến cục bộ**: field thì đọc ghi thoải mái vì lambda giữ `this`, không sao chép field ([Java cơ bản phần 2](/posts/java-co-ban-phan-2)).

:::pitfall[Lách effectively final bằng mảng một phần tử hay `AtomicInteger` thường là sai thiết kế]{level=mid}
`int[] counter = {0}; list.forEach(x -> counter[0]++);` biên dịch được nhưng đưa state mutable dùng chung vào lambda: với `parallelStream()` hay executor, `counter[0]++` là race condition, sai mà không báo lỗi.

Với stream, dùng `count()`, `sum()`, `reduce`, `Collectors.groupingBy(..., counting())`. Cần đếm chung giữa các thread thì dùng `AtomicInteger`/`LongAdder` có chủ đích ([bài thread và concurrency](/posts/race-condition-volatile-deadlock)).
:::

**Bản sao nằm ở đâu**

Biến cục bộ sống trên stack của method; bản sao nằm trong object lambda (thành field hoặc tham số ẩn). Mẹo mảng biên dịch được vì `counter` không bị gán lại, chỉ nội dung mảng đổi; `AtomicInteger` không nên dùng như mẹo qua compiler.
::::

::::deep[Anonymous class khác lambda: `this`, kiểu đích, biên dịch, serialization]
Lambda không phải "cú pháp ngắn của anonymous class": khác ở `this`, kiểu đích, state và cách JVM chạy.

| Khía cạnh | Anonymous class | Lambda |
| --- | --- | --- |
| `this` | Chính object anonymous class | Object của class bao quanh (lexical scope) |
| Target | Interface bất kỳ hoặc class (kể cả abstract) | Chỉ functional interface (một abstract method) |
| State, nhiều method | Có field, nhiều method, initializer | Không có field riêng |
| Giữ outer | Luôn có nếu dùng outer (và luôn có nếu class Serializable) | Chỉ khi thân lambda dùng `this`, field hoặc method instance |

```java
class Demo {
    void run() {
        Runnable anon = new Runnable() {
            public void run() { System.out.println(this.getClass().getName()); }   // Demo$1
        };
        Runnable lambda = () -> System.out.println(this.getClass().getName());     // Demo
        anon.run();
        lambda.run();
    }
}
```

:::tradeoff[Anonymous class hay lambda]{level=mid}
- **Lambda**: mặc định cho functional interface; `this` trỏ về class bao quanh, không sinh class file.
- **Anonymous class**: cần extends (abstract) class, interface nhiều abstract method, field riêng, hoặc `this` trỏ vào handler (`bus.unsubscribe(this)`).
- **Method reference** (`Order::total`, `this::handle`): khi lambda chỉ gọi một method có sẵn.
:::

**Scope tên biến, biên dịch, instance, serialization và hiệu năng**

| Khía cạnh | Anonymous class | Lambda |
| --- | --- | --- |
| Phạm vi tên biến | Scope mới, được khai báo trùng tên biến bên ngoài (shadowing) | Cùng scope với method bao quanh, khai báo trùng tên là lỗi |
| Biên dịch | Một file `.class` riêng (`Outer$1.class`) cho mỗi chỗ khai báo | Thân lambda thành private method trong class bao quanh; class thật được sinh lúc runtime qua `invokedynamic` + `LambdaMetafactory` |
| Instance | Mỗi lần biểu thức chạy là một object mới | Lambda không capture gì thường được dùng lại một instance (chi tiết cài đặt của HotSpot, không được đặc tả); lambda có capture tạo object mới |
| Serialization | Serializable nếu kiểu cha Serializable, kéo theo cả outer | Chỉ khi target type Serializable (`(Runnable & Serializable) () -> ...`); dạng serialize phụ thuộc tên method do compiler sinh, rất dễ vỡ, không nên dùng |

Hiệu năng: anonymous class tốn chi phí load một class riêng cho mỗi chỗ khai báo; ứng dụng có hàng nghìn anonymous class sẽ thấy rõ ở thời gian khởi động và metaspace. Lambda tốn một lần bootstrap `invokedynamic` ở lần chạy đầu, sau đó rẻ. Trong code nghiệp vụ thông thường, chênh lệch này không đáng để chọn theo hiệu năng; chọn theo ngữ nghĩa.

- Lambda không capture outer nếu không dùng; anonymous class hợp khi cần bộ đếm của chính handler hoặc tự huỷ đăng ký. Method reference dễ đọc hơn cả lambda. Logic dài hơn vài dòng thì tách thành method có tên, hoặc class riêng test được độc lập.
- Functional interface, method reference và cách lambda chạy trong một Stream pipeline lười có ở [bài Lambda và Stream API](/posts/lambda-va-stream-api).
::::

::::deep[Record và sealed interface thay cho nested class]
Nhiều nested class cũ chỉ là "túi dữ liệu" (field `private final`, constructor, getter, `equals`/`hashCode`); từ Java 16, đó là việc của **record**.

```java
public class PricingService {
    // Thay cho một static nested class 30 dòng
    record Quote(String sku, BigDecimal unitPrice, int quantity) {
        Quote {
            if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        }
        BigDecimal total() { return unitPrice.multiply(BigDecimal.valueOf(quantity)); }
    }
}
```

| Cần gì | Dùng |
| --- | --- |
| Dữ liệu bất biến, so sánh theo giá trị | **record** (lồng trong class nếu chỉ class đó dùng, hoặc local record) |
| Tập giá trị cố định, cùng hình dạng | **enum** |
| Tập trường hợp cố định, mỗi trường hợp mang dữ liệu riêng | **sealed interface + record** |
| Object có state thay đổi và hành vi, không phụ thuộc outer | **static nested class** (hoặc top-level nếu dùng rộng) |
| Object phụ gắn chặt với một outer instance (iterator, view) | **inner class** |
| Hàm truyền đi một lần | **lambda** hoặc method reference |
::::

::::deep[Builder bằng static nested class có validation]
Đề: viết class bất biến mô tả một lời gọi HTTP (url bắt buộc, method mặc định GET, header, timeout mặc định 5 giây) có builder. Builder phải chặn timeout không dương và chặn request GET khai báo `Content-Type`.

Dùng class `HttpCall` ở phần static nested trong fold bốn loại nested class, thêm validation vào builder. Kiểm tra từng tham số ngay trong setter (lỗi sớm, rõ ràng), kiểm tra ràng buộc giữa nhiều field trong `build()`.

```java
public Builder timeout(Duration timeout) {
    if (timeout.isNegative() || timeout.isZero()) throw new IllegalArgumentException("timeout must be > 0");
    this.timeout = timeout;
    return this;
}

public HttpCall build() {
    if (method.equals("GET") && headers.containsKey("Content-Type")) {
        throw new IllegalStateException("GET request should not declare a body type");
    }
    return new HttpCall(this);
}
```

Vì sao static: builder tồn tại trước `HttpCall`, nên không thể có outer instance. Constructor `HttpCall(Builder)` là `private`, chỉ builder gọi được (nested class truy cập được member private của outer). `Map.copyOf` trong constructor đảm bảo sửa builder sau `build()` không làm đổi object đã tạo.
::::

::::deep[Java 22 trở lên: `_` cho tham số lambda không dùng]
JEP 456 (Unnamed Variables & Patterns) chính thức từ JDK 22: tham số lambda không dùng tới viết là `_`, ví dụ `map.forEach((_, value) -> total.add(value))`. Compiler cấm đọc `_`, nên người đọc (và AI) biết chắc tham số đó cố ý bị bỏ. Trên JDK 21 cú pháp này chỉ có ở chế độ preview (`--enable-preview`).
::::

## 5. Làm việc với AI

**Ý chính:** AI chuyển anonymous class sang lambda và nested class sang record rất nhanh, nhưng ít khi tự hỏi callback đó sống bao lâu; câu hỏi ấy là việc của bạn.

**Giao cho AI:** đổi anonymous class sang lambda, đổi "túi dữ liệu" sang record, viết builder, tóm tắt "path to GC roots" từ báo cáo heap dump.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi listener, callback, task định kỳ đăng ký vào thứ sống lâu (event bus, executor, cache) có đường huỷ (`close()`, `@PreDestroy`, `ScheduledFuture.cancel`).
- [ ] Callback đưa vào chỗ sống lâu không dùng `this`, field hay method instance; chỉ capture giá trị cần.
- [ ] Nested class không dùng outer có `static`; nghi ngờ thì `javap -p` hoặc `getDeclaredFields()` tìm `this$0`.
- [ ] Không có double brace initialization; dùng `Map.of`, `List.of`.
- [ ] Không lách effectively final bằng `int[]` hay `AtomicInteger` trong stream; dùng `count()`, `sum()`, `reduce`.
- [ ] Khi đổi anonymous class sang lambda, mọi chỗ dùng `this` (như `bus.unsubscribe(this)`) vẫn đúng nghĩa.

**Prompt mẫu:**

```text
Review đoạn code dưới đây về rò rỉ bộ nhớ.
Với mỗi lambda, inner class, anonymous class: nó capture gì (this, field, biến cục bộ)?
Nó được đưa vào đâu (static field, executor, cache, event bus) và chỗ đó sống bao lâu?
Có đường huỷ đăng ký không, ai gọi nó?
Đề xuất sửa: static nested hoặc lambda chỉ capture giá trị cần, kèm handle huỷ đăng ký.
Không đổi hành vi nghiệp vụ.
```

## 6. Bài tập thời AI

**Ý chính:** luyện ba việc: thấy bản "sửa rò rỉ" chưa sửa gì, chọn thiết kế, đọc heap đang phình.

### Bài 1: Duyệt bản "sửa rò rỉ" của AI

Bạn nhờ AI sửa `ReportJob` có listener là inner class. AI trả về bản dưới, mô tả: "Đã sửa rò rỉ: lambda không sinh inner class nên không còn `this$0`". Đúng không? Chứng minh và sửa.

```java
class ReportJob {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private int handled;

    void start() {
        EventBus.subscribe(event -> handled++);
    }
}
```

::::deep[Lời giải Bài 1]
Inner class `OnPriceChanged` dùng field `handled` của outer nên có `this$0` trỏ tới `ReportJob`. Event bus tĩnh giữ listener mãi, nên mọi `ReportJob` (cùng buffer 50 MB) không bao giờ được thu hồi. Đổi sang lambda `e -> handled++` cũng không cứu được vì lambda đó vẫn capture `this`. Sửa hai tầng: listener không giữ outer, và luôn huỷ đăng ký.

```java
static final class EventBus {
    private static final List<Consumer<String>> LISTENERS = new CopyOnWriteArrayList<>();

    static Runnable subscribe(Consumer<String> listener) {
        LISTENERS.add(listener);
        return () -> LISTENERS.remove(listener);           // trả về cách huỷ đăng ký
    }
}

static class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    static final class OnPriceChanged implements Consumer<String> {   // static: không có this$0
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }

    @Override
    public void close() { if (unsubscribe != null) unsubscribe.run(); }
}

try (ReportJob job = new ReportJob()) {
    job.start();
    // ...
}
```

Mình đã chạy bản lỗi với `-Xmx512m`: tạo 100 job là `OutOfMemoryError`. Bản sửa chỉ giữ lại listener nhỏ và `AtomicInteger`, buffer được thu hồi. Thực tế, tìm loại lỗi này bằng heap dump (`jcmd <pid> GC.heap_dump`) rồi xem "path to GC roots" của object bị giữ trong Eclipse MAT hoặc IntelliJ.

Ở bản của AI, `handled++` là `this.handled++`, nên lambda capture `this`: vẫn là đường `LISTENERS -> lambda -> ReportJob -> buffer`. Đúng là lambda không có field `this$0`, nhưng object lambda giữ `this` như một giá trị capture. Chứng minh: chạy 100 job với `-Xmx512m` vẫn `OutOfMemoryError`. Thêm một lỗi thứ hai: `subscribe` không trả cách huỷ đăng ký, nên dù listener nhỏ, danh sách vẫn tăng theo số job.
::::

### Bài 2: Chọn giữa hai thiết kế cho đơn hàng

Class `Order` có id và trạng thái. Inner class `CustomerInfo` giữ tên, số điện thoại khách và in kèm trạng thái đơn. Static nested `DiscountHelper` tính chiết khấu theo trạng thái (đang giao 10%, đã giao hoặc đã huỷ 0%, còn lại 5%). Ngoài ra có một local class để log và một anonymous `Runnable`.

AI đề xuất: (A) giữ cấu trúc, chỉ đổi `Runnable` sang lambda; (B) `CustomerInfo` thành record, tỉ lệ chiết khấu thành thuộc tính của enum trạng thái. Chọn, giải thích, và nêu khi nào tỉ lệ **không** nên nằm trong enum.

::::deep[Lời giải Bài 2: code đầy đủ và review như code thật]
Một file chạy được bằng `java Lab07.java`. Cuối `main` có thêm hai dòng để thấy cú pháp `outer.new Inner()` từ bên ngoài và bảng chiết khấu của mọi trạng thái.

```java
import java.math.BigDecimal;

public class Lab07 {
    enum OrderStatus {
        PENDING("Chờ xác nhận"),
        SHIPPED("Đang giao hàng"),
        DELIVERED("Đã giao"),
        CANCELLED("Đã huỷ");

        private final String label;

        OrderStatus(String label) { this.label = label; }

        String label() { return label; }

        boolean isFinal() { return this == DELIVERED || this == CANCELLED; }
    }

    static class Order {
        private final String id;
        private OrderStatus status;
        private final CustomerInfo customer;

        Order(String id, OrderStatus status, String name, String phone) {
            this.id = id;
            this.status = status;
            this.customer = new CustomerInfo(name, phone);   // trong outer thì không cần this.new
        }

        class CustomerInfo {                                   // inner: đọc status của outer
            private final String name;
            private final String phone;
            CustomerInfo(String name, String phone) { this.name = name; this.phone = phone; }
            void printInfo() {
                System.out.println("Customer: " + name + " - " + phone + " | order status: " + status.label());
            }
        }

        static class DiscountHelper {                          // static nested: không cần outer
            private DiscountHelper() {}
            static BigDecimal discountRate(OrderStatus status) {
                return switch (status) {
                    case SHIPPED -> new BigDecimal("0.10");
                    case DELIVERED, CANCELLED -> BigDecimal.ZERO;
                    case PENDING -> new BigDecimal("0.05");
                };
            }
        }

        void process() {
            class Logger {                                     // local class: đọc id của outer
                void log(String message) { System.out.println("[LOG] order " + id + " - " + message); }
            }
            Logger logger = new Logger();
            logger.log("start processing, status: " + status.label());
            customer.printInfo();
            System.out.println("Discount: "
                + DiscountHelper.discountRate(status).movePointRight(2).stripTrailingZeros().toPlainString() + "%");
            System.out.println("Final status: " + status.isFinal());
        }

        String id() { return id; }
        OrderStatus status() { return status; }
    }

    public static void main(String[] args) {
        Order order = new Order("A001", OrderStatus.PENDING, "Lan", "0900000000");
        order.process();

        Runnable task = new Runnable() {                       // anonymous class
            @Override
            public void run() {
                System.out.println("Order " + order.id() + " is being processed in status: " + order.status().label());
            }
        };
        task.run();

        Order.CustomerInfo other = order.new CustomerInfo("Minh", "0911111111");   // tạo inner từ bên ngoài: outer.new
        other.printInfo();
        for (OrderStatus s : OrderStatus.values()) {
            System.out.println(s + " -> " + Order.DiscountHelper.discountRate(s));
        }
    }
}
```

```text
[LOG] order A001 - start processing, status: Chờ xác nhận
Customer: Lan - 0900000000 | order status: Chờ xác nhận
Discount: 5%
Final status: false
Order A001 is being processed in status: Chờ xác nhận
Customer: Minh - 0911111111 | order status: Chờ xác nhận
PENDING -> 0.05
SHIPPED -> 0.10
DELIVERED -> 0
CANCELLED -> 0
```

Code chạy đúng, nhưng là bài tập cú pháp. Nếu review như code thật, mình sẽ sửa:

- **Tỷ lệ chiết khấu** là thuộc tính của trạng thái, nên đưa vào enum (`SHIPPED("Đang giao hàng", new BigDecimal("0.10"))`) thay vì helper class với switch. Switch exhaustive ít ra bắt thiếu hằng lúc build; một chuỗi `if` với `else` trả 5% thì không. Dùng `BigDecimal` chứ không `double` cho tiền.
- **`CustomerInfo`** không cần đọc trạng thái đơn: khách hàng là dữ liệu bất biến, nên là `record CustomerInfo(String name, String phone)`; in kèm trạng thái là việc của `Order`. Inner class ở đây khiến mỗi `CustomerInfo` giữ ngầm một `Order`.
- **Local class `Logger`** nên là một logger thật (SLF4J) dạng field `private static final`.
- **Anonymous `Runnable`** viết lại bằng lambda: `Runnable task = () -> System.out.println(...);`. Biến `order` là effectively final nên capture được.

Vì vậy chọn (B). Tỉ lệ không nên nằm trong enum khi nó đổi theo tenant, theo chiến dịch hay do vận hành chỉnh. Lúc đó enum chỉ giữ trạng thái, còn tỉ lệ đọc từ cấu hình hoặc bảng giá, để đổi số không cần build lại.
::::

### Bài 3: Đọc một heap đang phình

Tình huống giả định. Dashboard: old gen sau mỗi Full GC tăng đều khoảng 200 MB mỗi giờ, sau 8 giờ thì OOM.

`jcmd <pid> GC.class_histogram`: `byte[]` chiếm 1,6 GB, có 31 instance `ReportJob` và 31 `ScheduledFutureTask`, trong khi chỉ 2 job đang chạy. Path to GC roots: `ScheduledThreadPoolExecutor$DelayedWorkQueue -> ScheduledFutureTask -> ReportJob$$Lambda -> ReportJob`. Trong `start()` có `scheduler.scheduleAtFixedRate(() -> flushProgress(), 0, 10, SECONDS)`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** mỗi job lên lịch một task định kỳ mà không bao giờ huỷ. Task định kỳ nằm trong hàng đợi của executor mãi mãi; lambda `() -> flushProgress()` gọi method instance nên capture `this`, giữ luôn `ReportJob` và buffer. 31 task cho 31 job, dù 29 job đã xong.

**Trong 15 phút:** lấy một heap dump để giữ bằng chứng (`jcmd <pid> GC.heap_dump`), rồi restart lần lượt từng instance để mua thời gian. Nếu có cờ tắt tính năng báo cáo tiến độ thì tắt.

**Sửa gốc:**

- Giữ `ScheduledFuture` trả về từ `scheduleAtFixedRate` và gọi `cancel(false)` trong `close()`; job chạy trong try-with-resources.
- Task chỉ capture thứ nó cần (ví dụ id job và bộ đếm), không capture cả job.
- Alert theo xu hướng bộ nhớ old gen sau GC, không chỉ khi OOM.
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [JEP 395: Records](https://openjdk.org/jeps/395) (JDK 16): record lồng và local record, local enum, local interface đều ngầm static; inner class được khai báo member static (trước đó chỉ hằng số mới được).
- [JEP 456: Unnamed Variables & Patterns](https://openjdk.org/jeps/456) (JDK 22).
- [JDK-8271623](https://bugs.openjdk.org/browse/JDK-8271623), release note [JDK-8277604](https://bugs.openjdk.org/browse/JDK-8277604): từ JDK 18 javac bỏ field `this$0` không dùng. Hành vi với class `Serializable` (vẫn giữ `this$0`) mình kiểm trực tiếp trên JDK 21: anonymous `HashMap` có `this$0`, anonymous `Runnable` trống thì không.
::::

## Ghi nhớ

- [ ] Mặc định static nested; builder bắt buộc là static.
- [ ] Vẽ được đường giữ `static field -> listener -> this$0 -> outer` và hai cách sửa.
- [ ] Biến cục bộ trong lambda phải effectively final, field thì không; `this` trong lambda là class bao quanh.
- [ ] Còn cần anonymous class khi extends class, nhiều method, state riêng.
- [ ] Thay nested class bằng record hoặc sealed interface + record.
- [ ] Duyệt callback AI viết: capture gì, sống bao lâu, ai huỷ đăng ký.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| nested class | /ˈnestɪd klæs/ | class lồng | "I default to a static nested class unless I really need the outer instance." |
| inner class | /ˈɪnər klæs/ | class lồng non-static | "An inner class keeps an implicit reference to its enclosing instance." |
| enclosing instance | /ɪnˈkloʊzɪŋ ˈɪnstəns/ | object bao ngoài | "The iterator needs the enclosing instance to read the list's elements." |
| anonymous class | /əˈnɑːnɪməs klæs/ | class vô danh | "I'd only use an anonymous class if I need state or to extend an abstract class." |
| effectively final | /ɪˈfektɪvli ˈfaɪnl/ | gán đúng một lần | "Captured local variables must be effectively final." |
| capture | /ˈkæptʃər/ | giữ lại (biến) trong closure | "This lambda captures `this`, so it keeps the whole service alive." |
| memory leak | /ˈmeməri liːk/ | rò rỉ bộ nhớ | "The static listener list caused a memory leak through the inner class." |
| path to GC roots | /pæθ tə ˌdʒiː ˈsiː ruːts/ | đường giữ object từ GC root | "The heap dump showed the path to GC roots going through `this$0`." |
