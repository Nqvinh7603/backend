---
title: "Tạo object đúng cách: static factory, builder, singleton và vì sao \"chỉ một instance\" hay vỡ"
description: "Constructor buộc người gọi quyết định thứ tự tham số, việc tạo mới và class cụ thể. Khi nào chuyển quyết định đó vào static factory, builder hay container; singleton đúng nghĩa trong phạm vi nào và bốn cách phá nó; object thừa, reference lỗi thời, Cleaner thay finalize; cách duyệt builder và singleton do AI viết."
date: 2026-11-19
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [static-factory, builder-pattern, singleton, object-creation, effective-java]
---

:::summary
```mermaid
flowchart TD
  Q["Ai quyết định object<br/>được tạo thế nào?"] --> C["Người gọi: constructor"]
  Q --> K["Chính class: static factory, builder"]
  Q --> D["Container: bean Spring"]
  Q --> DB["Database: sequence cho cả cụm"]
```

- **Constructor** bắt người gọi ghép tham số theo vị trí, luôn tạo object mới, đúng một class cụ thể.
- **Static factory** (`of`, `from`, `valueOf`) có tên, trả được object cache hoặc lớp con ẩn.
- **Builder** hợp khi nhiều tham số tuỳ chọn và có constraint giữa field: kiểm một chỗ trong `build()`.
- "Chỉ một instance" luôn có **phạm vi**: mỗi ClassLoader, mỗi container, hay cả cụm; nhiều pod là nhiều JVM.
- Leak thật là **reference lỗi thời**; dọn tài nguyên bằng try-with-resources, không `finalize`.

**Đọc tiếp nếu:** service của bạn có `getInstance()` tự viết, hoặc bạn sắp duyệt builder AI sinh.
:::

::::sheet
### Static factory thay constructor
Method `static` trả về instance: **có tên**, được trả object có sẵn, được trả lớp con ẩn. JDK dùng khắp nơi: `List.of`, `Integer.valueOf`, `Duration.ofSeconds`.

```java
public static Money of(BigDecimal a, String cur) {
  if (a.signum() == 0 && cur.equals("VND"))
    return ZERO_VND;          // object có sẵn
  return new Money(a, cur);
}
public static Money vnd(long a) { ... }
```

### Builder cho nhiều tham số tuỳ chọn
Từ khoảng bốn tham số, nhiều cái tuỳ chọn: tham số bắt buộc vào lúc tạo builder, tuỳ chọn qua method có tên, **kiểm tra trong `build()`**, ra object immutable.

| Cách | Vấn đề |
| --- | --- |
| Telescoping constructor | `2, 1` không ai đọc ra là gì |
| JavaBeans + setter | Object dở dang, không immutable |
| Builder | Rõ tên, kiểm tra tập trung |

### Viết singleton
Singleton là một instance trong một phạm vi. Trong Spring, dùng **bean**; ngoài container, chọn theo nhu cầu lazy và mức phòng thủ.

```mermaid
flowchart TD
  Q{"Chỉ một instance"} -->|"Có Spring"| B["Bean scope singleton"]
  Q -->|"Không Spring, cần lazy"| H["Holder idiom, không lock"]
  Q -->|"Chống reflection, serialization"| E["Enum một hằng"]
  Q -->|"Đơn giản nhất"| F["public static final INSTANCE"]
```

### Bốn cách phá singleton
"Constructor `private` + field `static`" chỉ chặn `new` từ bên ngoài. **Enum** chống được ba cách đầu vì chính JVM từ chối.

| Cách phá | Cách chống |
| --- | --- |
| Reflection | Cờ trong constructor; tuyệt đối thì enum |
| Serialization | `readResolve()` trả `INSTANCE` |
| Clone | Đừng implement `Cloneable` |
| Nhiều ClassLoader | Đặt ở loader cha dùng chung |

### Object thừa, rò bộ nhớ, dọn dẹp
Tạo object rẻ, chỉ lo ở **hot path**. Quên bỏ tham chiếu mới là leak thật; tài nguyên ngoài heap đóng bằng **try-with-resources**.

- `Long sum` 302 ms, `long sum` 54 ms
- `Pattern.compile`, `ObjectMapper`: dựng một lần
- Stack tự viết: gán `null` phần tử đã pop
- Chép object: copy constructor, không `clone()`

### Ghi nhớ
- Utility class: constructor `private` ném `AssertionError`.
- Record vài field thì không cần builder.
- Lombok `@Builder` không tự kiểm tra constraint.
- Object pool chỉ cho thứ đắt: connection, thread.
### Điểm phỏng vấn
- Static factory hơn constructor ở đâu? → Có tên, trả object cache, trả lớp con.
- Singleton thread-safe chọn cách nào? → Bean Spring; ngoài Spring thì holder hoặc enum.
- Vì sao không dùng `finalize()`? → Deprecated để xoá; dùng try-with-resources, `Cleaner`.
### Lỗi thường gặp
- Đánh dấu utility class `abstract`: vẫn kế thừa được.
- Tin cờ trong constructor chống reflection tuyệt đối.
- Tự viết object pool cho object nhẹ.
::::

## 1. Vấn đề

`OrderNumberGenerator` là singleton tự viết, giữ `AtomicLong` nạp từ `max(order_no)` lúc khởi động. Service scale từ 1 lên 3 pod; ngày đầu có **37 cặp đơn trùng mã**. Code không đổi một dòng, test vẫn xanh.

## 2. Ý chính

Mỗi lần tạo object có vài quyết định ẩn. Constructor giao gần hết cho người gọi, và "chỉ một" thì không ai nói rõ trong phạm vi nào. Chuyển quyết định về chỗ biết rõ nhất: class biết ràng buộc của nó, container biết vòng đời, database biết "duy nhất trong cả cụm".

| Cách tạo | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Constructor | vài tham số khác kiểu; framework cần (JPA, Jackson) | nhiều tham số cùng kiểu: đảo `adults` và `children` vẫn biên dịch |
| Static factory | cần tên, cache, trả lớp con ẩn, trả `Optional` | class được thiết kế để kế thừa |
| Builder | từ khoảng bốn tham số, nhiều cái tuỳ chọn | record 2–4 field nghĩa rõ |
| Bean Spring (singleton) | có Spring, cần inject và mock | "duy nhất" phải đúng trên nhiều pod |
| Enum một hằng, holder idiom | ngoài container: bảng tra immutable | có dependency cần thay trong test |
| DB sequence | duy nhất trên cả cụm: mã đơn, số hoá đơn | chỉ cần duy nhất trong một process |

### 2.1 Singleton vỡ ở đâu?

- `private` constructor + field `static` chỉ chặn `new`. **Reflection**, **serialization**, `clone()` và nhiều ClassLoader vẫn tạo được bản thứ hai; enum chặn được ba cách đầu.
- Bean singleton của Spring là "một mỗi container", không phải một mỗi cụm.
- Bean singleton dùng chung giữa các thread: không giữ trạng thái đổi theo request.

### 2.2 Object thừa có đáng lo không?

Tạo object trong Java rẻ, chỉ lo ở hot path: 200 triệu phép cộng với `Long sum` mất 302 ms, `long sum` mất 54 ms. `Pattern`, `ObjectMapper` dựng một lần rồi giữ lại. Leak thật là mảng tự quản lý quên gán `null` ô đã lấy ra.

## 3. Trong Java

```java
// Static factory: có tên, trả object có sẵn
public static Money of(BigDecimal amount, String currency) {
    if (amount.signum() == 0 && currency.equals("VND")) return ZERO_VND;
    return new Money(amount, currency);
}

// Builder: bắt buộc ở builder(), tuỳ chọn có tên, kiểm ràng buộc ở build()
FlightSearch s = FlightSearch.builder("HAN", "DAD", LocalDate.of(2026, 12, 20))
        .returnOn(LocalDate.of(2026, 12, 24))
        .adults(2).children(1)
        .build();   // from == to hay ngày về trước ngày đi -> IllegalArgumentException

// Lazy singleton ngoài Spring: holder idiom, không lock
public final class Lazy {
    private Lazy() {}
    private static final class Holder { static final Lazy INSTANCE = new Lazy(); }
    public static Lazy get() { return Holder.INSTANCE; }  // tạo ở lần get() đầu tiên
}
```

Ngôn ngữ khác: Go dùng hàm `NewX` và `sync.Once`; Kotlin, Python có tham số đặt tên nên ít cần builder; module Node.js là singleton mỗi process.

## 4. Làm việc với AI

**Giao cho AI:** sinh builder và test cho mọi constraint, tìm mọi `getInstance()`, field `static` có trạng thái và `finalize()` trong repo.

**Tự kiểm trong code AI viết:**

- [ ] `build()` copy mọi collection (`List.copyOf`); dùng lại builder không làm đổi object đã tạo.
- [ ] Constraint giữa field nằm trong `build()` hoặc compact constructor.
- [ ] Không có singleton tự viết khi đã có Spring.
- [ ] Thứ phải duy nhất trên cả cụm đến từ database, không từ counter trong RAM.
- [ ] Không có `finalize()` hay `clone()` mới; tài nguyên đóng bằng try-with-resources.

## 5. Bài tập

### Bài 1: Builder "immutable"

AI mô tả: "`FlightSearch` immutable, builder dùng lại được cho nhiều lần tìm".

```java
private FlightSearch(Builder b) {
    this.from = b.from; this.to = b.to; this.adults = b.adults;
    this.airlines = b.airlines;
}
public FlightSearch build() {
    if (adults < 1) throw new IllegalArgumentException("adults >= 1");
    return new FlightSearch(this);
}
```

Tìm lỗi, viết test chứng minh, sửa.

::::deep[Lời giải Bài 1]
Object và builder dùng chung một `ArrayList`. Dùng lại builder thì object đã tạo bị sửa theo:

```java
var b = FlightSearch.builder("HAN", "SGN", d).airline("VN");
FlightSearch first = b.build();
b.airline("VJ");
assertEquals(List.of("VN"), first.airlines());   // đỏ: [VN, VJ]
```

Sửa: `this.airlines = List.copyOf(b.airlines)`. Lỗi thứ hai: `build()` bỏ sót constraint giữa field: `from == to`, ngày về trước ngày đi, quá 2 trẻ em mỗi người lớn. Kiểm tất cả và báo mọi lỗi một lần.
::::

### Bài 2: Chỗ sinh mã đơn hàng

Quay lại mục 1. AI đưa: (A) giữ singleton, viết lại bằng holder idiom với `AtomicLong`; (B) bean Spring gọi `nextval('order_no_seq')`. Chọn cho 3 pod; khi nào A vẫn chấp nhận được?

::::deep[Lời giải Bài 2]
Chọn **B**. A sửa lỗi không có thật (khởi tạo đã thread-safe) mà bỏ qua lỗi thật: mỗi pod một JVM, một `AtomicLong` riêng, cùng nạp một `max` rồi cùng tăng. Sequence là nguồn duy nhất trên cả cụm; bean bọc lời gọi nên mock được.

A chấp nhận được khi chỉ có một process (job batch, CLI), hoặc mỗi node có id riêng ghép vào mã (kiểu Snowflake). Sequence không liên tục (rollback làm mất số): đừng dùng khi luật bắt số hoá đơn không có lỗ.
::::

## Tóm tắt

- Static factory có tên, trả object cache hoặc lớp con ẩn.
- Builder khi nhiều tham số tuỳ chọn; constraint kiểm trong `build()`, collection luôn copy.
- Singleton trong Spring là bean; ngoài Spring dùng holder idiom hoặc enum.
- "Duy nhất trên cụm" thuộc về database.
- Không `finalize`, không `clone`: try-with-resources và copy constructor.

Đọc thêm: [Object bất biến, equals và hashCode](/posts/bat-bien-equals-hashcode-va-final).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| static factory method | /ˈstæt.ɪk ˈfæk.tɚ.i ˈmeθ.əd/ | method static trả instance | "A static factory can return a cached instance instead of a new one." |
| telescoping constructor | /ˈtel.ə.skoʊ.pɪŋ kənˈstrʌk.tɚ/ | chuỗi constructor thêm dần tham số | "Telescoping constructors make it easy to swap two int arguments." |
| builder | /ˈbɪl.dɚ/ | đối tượng dựng object từng bước | "The builder validates cross-field rules in build()." |
| utility class | /juːˈtɪl.ə.t̬i klæs/ | class chỉ có method static | "A utility class gets a private constructor that throws." |
| holder idiom | /ˈhoʊl.dɚ ˈɪd.i.əm/ | singleton lười nhờ class lồng | "The holder idiom is lazy and needs no explicit locking." |
| enum singleton | /ˈiː.nʌm ˈsɪŋ.ɡəl.tən/ | singleton bằng enum một hằng | "An enum singleton is safe against reflection and serialization." |
| readResolve | /riːd rɪˈzɑːlv/ | method thay object khi deserialize | "readResolve returns the existing instance after deserialization." |
| obsolete reference | /ˌɑːb.səˈliːt ˈref.ɚ.əns/ | tham chiếu không còn cần | "Nulling out obsolete references matters when a class manages its own memory." |
| copy constructor | /ˈkɑː.pi kənˈstrʌk.tɚ/ | constructor nhận object cùng kiểu để chép | "I prefer a copy constructor to clone()." |
| object pool | /ˈɑːb.dʒekt puːl/ | kho object dùng lại | "Pooling cheap objects usually hurts; pooling connections helps." |
| scope | /skoʊp/ | phạm vi tồn tại của một instance | "A Spring singleton is one per container, not one per cluster." |
