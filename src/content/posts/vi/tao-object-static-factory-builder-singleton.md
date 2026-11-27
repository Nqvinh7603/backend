---
title: "Tạo object đúng cách: static factory, builder, singleton và vì sao \"chỉ một instance\" hay vỡ"
description: "Constructor buộc người gọi quyết định thứ tự tham số, việc tạo mới và class cụ thể. Khi nào chuyển quyết định đó vào static factory, builder hay container; singleton đúng nghĩa trong phạm vi nào và bốn cách phá nó; object thừa, reference lỗi thời, Cleaner thay finalize; cách duyệt builder và singleton do AI viết."
date: 2026-11-19
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [static-factory, builder-pattern, singleton, object-creation, effective-java]
---

:::summary
```mermaid
flowchart TD
  Q["Ai quyết định object<br/>được tạo thế nào?"] --> C["Người gọi:<br/>constructor"]
  Q --> K["Chính class:<br/>static factory, builder"]
  Q --> D["Container:<br/>bean Spring"]
  Q --> S["Hạ tầng dùng chung:<br/>DB sequence, khoá phân tán"]
```

- Constructor bắt người gọi tự ghép tham số theo vị trí, luôn nhận object mới và đúng một class cụ thể.
- Static factory (`of`, `from`, `valueOf`) có tên, trả được object cache hoặc lớp con ẩn.
- Builder hợp khi nhiều tham số tuỳ chọn và có ràng buộc giữa field: kiểm tra một chỗ trong `build()`.
- "Chỉ một instance" luôn có phạm vi: mỗi ClassLoader, mỗi container, hay cả cụm; nhiều pod là nhiều JVM.
- Object thừa chỉ đáng lo ở hot path; leak thật là reference lỗi thời; dọn tài nguyên bằng try-with-resources, không `finalize`.

**Đọc tiếp nếu:** service của bạn có `getInstance()` tự viết, constructor bốn tham số cùng kiểu, hoặc bạn sắp duyệt builder AI sinh.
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
Từ khoảng bốn tham số, nhiều cái tuỳ chọn: tham số bắt buộc vào lúc tạo builder, tuỳ chọn qua method có tên, **kiểm tra trong `build()`**, ra object bất biến.

| Cách | Vấn đề |
| --- | --- |
| Telescoping constructor | `2, 1` không ai đọc ra là gì |
| JavaBeans + setter | Object dở dang, không bất biến |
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
- Lombok `@Builder` không tự kiểm tra ràng buộc.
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

## 1. Vấn đề thật

`OrderNumberGenerator` là singleton tự viết, giữ một `AtomicLong` nạp từ `max(order_no)` lúc khởi động. Service scale từ 1 lên 3 pod; ngày đầu có 37 cặp đơn trùng mã, đối soát thanh toán lệch. Code không đổi một dòng, test vẫn xanh.

## 2. Vì sao xảy ra

**Ý chính:** mỗi lần tạo object có năm quyết định ẩn; constructor giao gần hết cho người gọi, và "chỉ một" thì không ai nói rõ trong phạm vi nào.

```mermaid
flowchart LR
  CL["Field static:<br/>một mỗi ClassLoader"] --> CT["Bean singleton:<br/>một mỗi container"]
  CT --> J["Một mỗi JVM, mỗi pod"]
  J --> CU["Cả cụm:<br/>DB sequence"]
```

| Quyết định | Constructor trả lời | Lỗi khi bỏ qua |
| --- | --- | --- |
| Tham số nghĩa là gì | theo vị trí | đảo `adults` và `children` vẫn biên dịch |
| Có cần object mới | luôn tạo mới | boxing trong vòng lặp: `Long sum` 302 ms so với 54 ms |
| Class cụ thể nào | cố định lúc viết | không đổi được cài đặt mà không sửa người gọi |
| Bao nhiêu instance, phạm vi nào | không trả lời | singleton bị nhân bản: reflection, serialization, nhiều pod |
| Khi nào dọn | không có destructor | trông vào `finalize`, hoặc quên gán `null` |

Code backend thật tạo object bằng nhiều thứ ngoài constructor: `List.of`, `Instant.now()`, builder của DTO, bean. Không riêng Java. Go không có constructor, quy ước là hàm `NewX` và `sync.Once` cho khởi tạo một lần. Kotlin và Python có tham số đặt tên nên ít cần builder. Module Node.js được cache nên là singleton mỗi process, và cũng vỡ y hệt khi chạy nhiều process.

## 3. Mô hình tư duy

**Ý chính:** chuyển quyết định về chỗ biết rõ nhất: class biết ràng buộc của nó, container biết vòng đời, database biết "duy nhất trong cả cụm".

| Cách tạo | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Constructor | vài tham số khác kiểu, nghĩa rõ; framework cần (JPA, Jackson) | nhiều tham số cùng kiểu, cần tên |
| Static factory | cần tên, cache, trả lớp con ẩn, trả `Optional` | class được thiết kế để kế thừa |
| Builder | từ khoảng bốn tham số, nhiều cái tuỳ chọn, ràng buộc giữa field | record 2–4 field nghĩa rõ |
| Bean Spring (scope singleton) | có Spring, cần inject và mock trong test | "duy nhất" phải đúng trên nhiều pod |
| Enum một hằng, holder idiom | ngoài container: bảng tra bất biến, formatter | có dependency cần thay trong test |
| DB sequence, khoá phân tán | duy nhất trên cả cụm: mã đơn, số hoá đơn | dữ liệu chỉ cần duy nhất trong một process |

Hai quy tắc kèm theo. Object tạo ra nên bất biến (xem [object bất biến](/posts/bat-bien-equals-hashcode-va-final)). Thứ gì có trạng thái dùng chung giữa các thread thì phải thread-safe, bất kể là bean hay singleton tự viết. Nền về constructor và `static` ở [class, constructor và static](/posts/lap-trinh-huong-doi-tuong).

## 4. Trong Java

**Ý chính:** bốn mẫu ngắn đủ cho phần lớn backend; mọi chi tiết, thí nghiệm và lời giải nằm trong các phần gập.

```java
// Static factory: có tên, trả object có sẵn
public static Money of(BigDecimal amount, String currency) {
    if (amount.signum() == 0 && currency.equals("VND")) return ZERO_VND;
    return new Money(amount, currency);
}

// Builder: bắt buộc ở builder(...), tuỳ chọn có tên, kiểm tra trong build()
FlightSearch search = FlightSearch.builder("HAN", "DAD", LocalDate.of(2026, 12, 20))
        .returnOn(LocalDate.of(2026, 12, 24))
        .adults(2).children(1)
        .build();

// Ngoài Spring: enum một hằng, JVM chặn reflection và serialization
public enum Slugger { INSTANCE; /* method */ }

// Trong Spring: một bean mỗi container, inject qua constructor
@Component class OrderNumbers { /* gọi DB sequence, không giữ bộ đếm trong RAM */ }

// Dọn tài nguyên: try-with-resources, không finalize()
try (var reader = Files.newBufferedReader(path)) { /* đọc */ }
```

Ngôn ngữ khác: Go dùng `NewX` và `sync.Once`; C# có `Lazy<T>` và DI container sẵn trong ASP.NET Core; Node.js dựa vào cache của module. Thí nghiệm trong bài chạy trên JDK 21.

::::deep[Static factory: bốn lợi thế, quy ước tên, so với constructor]
Method `static` trả về instance: có tên, không bắt buộc tạo mới, trả được lớp con bất kỳ.

```java
public final class Money {
    private static final Money ZERO_VND = new Money(BigDecimal.ZERO, "VND");
    private final BigDecimal amount;
    private final String currency;

    private Money(BigDecimal amount, String currency) { this.amount = amount; this.currency = currency; }

    public static Money of(BigDecimal amount, String currency) {          // tên nói rõ ý định
        if (amount.signum() == 0 && currency.equals("VND")) return ZERO_VND;   // trả object có sẵn
        return new Money(amount, currency);
    }
    public static Money vnd(long amount) { return of(BigDecimal.valueOf(amount), "VND"); }
    public static Money parse(String text) {                              // "150000 VND"
        String[] parts = text.trim().split("\\s+");
        return of(new BigDecimal(parts[0]), parts[1]);
    }
}
```

| Lợi thế | Ví dụ |
| --- | --- |
| Có tên | `Money.vnd(150_000)`, `Money.parse("150000 VND")` |
| Không bắt buộc tạo mới | `Integer.valueOf(100)` trả object cache (-128..127) |
| Trả lớp con ẩn | `EnumSet.noneOf` trả `RegularEnumSet` hoặc `JumboEnumSet` |
| Lớp trả về có thể chưa tồn tại lúc viết API | `DriverManager.getConnection` |

Quy ước tên: `from` (chuyển kiểu), `of` (gom tham số), `valueOf`, `getInstance`/`instance` (có thể dùng chung), `create`/`newInstance` (luôn mới), `getXxx`/`newXxx` khi nằm ở class khác (`Files.newBufferedReader`).

**Chi tiết bốn lợi thế; static factory hay constructor**

JDK dùng khắp nơi: `List.of`, `Integer.valueOf`, `Optional.empty`, `EnumSet.noneOf`, `Duration.ofSeconds`.

- **Có tên**: hai constructor cùng nhận một `String` thì không thể khai báo cả hai.
- **Không bắt buộc tạo mới**: `Boolean.valueOf` chỉ có hai object. Class bất biến hưởng lợi nhiều nhất.
- **Trả lớp con ẩn**: `RegularEnumSet` (≤ 64 hằng, một `long`); `List.of` trả các class nội bộ khác nhau theo số phần tử. Người gọi chỉ biết interface, JDK đổi cài đặt mà không ai phải sửa code.
- **Lớp chưa tồn tại**: `DriverManager.getConnection` trả `Connection` của driver được nạp lúc chạy (ý tưởng service provider).

:::tradeoff[Static factory hay constructor public]{level=mid}
- **Static factory** thắng khi:
  - có nhiều cách tạo với cùng kiểu tham số;
  - muốn cache hoặc kiểm soát số instance;
  - muốn giấu class cài đặt;
  - muốn kiểm tra rồi trả kết quả khác nhau (`Optional`, sealed type).
- **Constructor** thắng khi: class đơn giản, cần cho framework dùng (JPA cần constructor không tham số, Jackson mặc định dùng constructor), hoặc class được thiết kế để kế thừa. Class chỉ có constructor `private` thì không có lớp con; với class bất biến thì đó lại là điều tốt.
- Nhược điểm nhỏ: static factory không nổi bật trong Javadoc như constructor; dùng tên theo quy ước để người đọc đoán được.
:::
::::

::::deep[Builder: telescoping constructor, JavaBeans, Lombok và record]
Từ khoảng bốn tham số, nhiều cái tuỳ chọn: bắt buộc vào lúc tạo builder, tuỳ chọn qua method có tên, `build()` kiểm tra ràng buộc rồi tạo object bất biến.

| Cách cũ | Vấn đề |
| --- | --- |
| Telescoping constructor | `new FlightSearch("HAN", "SGN", d, null, 2, 1, BUSINESS)`: không ai đọc ra `2` và `1`; đổi chỗ hai `int` vẫn biên dịch |
| JavaBeans (constructor rỗng + setter) | Object dở dang giữa các setter, không bất biến, không có chỗ kiểm tra ràng buộc giữa field |

```java
FlightSearch search = FlightSearch.builder("HAN", "DAD", LocalDate.of(2026, 12, 20))   // bắt buộc
        .returnOn(LocalDate.of(2026, 12, 24))                                            // tuỳ chọn, có tên
        .adults(2).children(1)
        .cabin(Cabin.BUSINESS)
        .airline("VN").airline("VJ")
        .build();                                          // kiểm tra ràng buộc, rồi tạo object bất biến
```

Lombok `@Builder` sinh phần lặp nhưng **không** tự kiểm tra ràng buộc, không phân biệt tham số bắt buộc.

:::til[Record với vài field thì không cần builder]{level=mid}
Với 2–4 field có nghĩa rõ, `new DateRange(from, to)` hoặc `DateRange.of(from, to)` là đủ.
:::

**Builder lồng, Lombok và record**

Builder thường là static nested class của chính class đó (lý do ở [nested class](/posts/nested-class-va-lambda)). Với Lombok, ràng buộc vẫn phải viết tay (trong constructor hoặc method `build()` tuỳ biến).

Record cho bạn constructor chuẩn, `equals`, `hashCode`, `toString`; kiểm tra đặt trong compact constructor. Builder đáng công khi số tham số tuỳ chọn lớn hoặc object được dựng từng bước (từ query param, từ nhiều nguồn). Record và cách kiểm tra trong compact constructor ở [Java 17, 21 và 25](/posts/java-17-21-record-sealed-pattern-matching).
::::

::::deep[Utility class: constructor private ném AssertionError]
Class chỉ có method `static` (kiểu `Collections`, `Objects`) dùng constructor `private` ném `AssertionError`; `abstract` là sai vì vẫn kế thừa được.

```java
public final class Slugs {
    private Slugs() { throw new AssertionError("utility class"); }   // chặn cả reflection trong chính class
    public static String of(String title) {
        return title.toLowerCase(Locale.ROOT).trim().replaceAll("[^a-z0-9]+", "-");
    }
}
```

Logic có trạng thái hoặc cần mock trong test (gọi API, đọc giờ hệ thống) nên là bean được inject, không phải `static`.

**Khi nào không nên làm utility class**

Đánh dấu `abstract` còn gợi ý sai rằng class được thiết kế để kế thừa. `Clock` inject được tốt hơn `LocalDate.now()` rải khắp code (xem [ngày giờ trong backend](/posts/datetime-timezone-cho-backend)).
::::

::::deep[Năm cách viết singleton, holder idiom và bean Spring]
Trong Spring, dùng bean scope singleton; ngoài container, chọn giữa `static final` (eager), holder idiom (lazy, không lock) và enum một hằng (chống reflection, serialization).

| Cách | Lazy? | Thread-safe? | Chống reflection/serialization? | Ghi chú |
| --- | --- | --- | --- | --- |
| `public static final INSTANCE` | không | có (khởi tạo class) | không | đơn giản nhất |
| `private static final` + `getInstance()` | không | có | không | đổi được cách tạo mà không đổi API |
| Holder idiom | có | có, không lock | không | dựa trên khởi tạo class lười |
| Double-checked locking + `volatile` | có | có nếu đủ `volatile` | không | dài, dễ viết sai; hiếm khi cần |
| Enum một hằng | không | có | **có** | không kế thừa class khác được |

```java
public final class Lazy {
    private Lazy() { System.out.println("  Lazy() chạy"); }
    private static final class Holder { static final Lazy INSTANCE = new Lazy(); }
    public static Lazy get() { return Holder.INSTANCE; }
    public static void hello() { System.out.println("  hello, chưa tạo instance"); }
}
```

```text
holder idiom:
  hello, chưa tạo instance      ← gọi method static khác không tạo instance
  Lazy() chạy                   ← lần get() đầu tiên
                                ← get() lần hai: không in gì
```

**Holder idiom, DCL và singleton tự viết hay bean Spring**

Holder idiom: class lồng `Holder` chỉ được khởi tạo khi `get()` được gọi lần đầu, và JVM đảm bảo khởi tạo class chạy đúng một lần dưới lock (xem [vòng đời class](/posts/jvm-vung-nho-va-classloader)).

Double-checked locking và vì sao thiếu `volatile` thì vỡ nằm ở [race condition, volatile và deadlock](/posts/race-condition-volatile-deadlock); enum singleton đầy đủ ở [enum ở production](/posts/enum-trong-database-va-api).

:::tradeoff[Singleton tự viết hay bean Spring]{level=mid}
- **Singleton tĩnh** (`getInstance()`): global state, mọi nơi gọi thẳng nên khó thay bằng bản giả trong test, phụ thuộc bị giấu đi (không thấy trong constructor). Hợp với thứ không có dependency và không cần thay: bảng tra cứu bất biến, formatter.
- **Bean scope singleton**: một instance mỗi container, được inject qua constructor nên nhìn thấy và mock được, container lo vòng đời (`@PostConstruct`, shutdown). Lưu ý: "singleton" của Spring là một instance **mỗi container và mỗi định nghĩa bean**, không phải mỗi JVM; hai `ApplicationContext` là hai instance.
- Cả hai đều dùng chung giữa các thread: field có trạng thái thay đổi phải thread-safe hoặc không có.
:::
::::

::::deep[Bốn cách phá singleton và cách chống]
"constructor `private` + field `static`" chỉ chặn `new` từ bên ngoài; enum chống được ba cách đầu vì chính JVM từ chối.

Thí nghiệm trên JDK 21 với `Registry` (singleton viết tay, cố tình `implements Serializable, Cloneable`), `SafeRegistry` (có phòng thủ) và một enum:

```text
reflection    : false      ← c.setAccessible(true); c.newInstance() tạo instance thứ hai
serialization : false      ← readObject tạo object mới
clone         : false      ← super.clone() chép object
safe reflect  : SafeRegistry đã có instance
safe serialize: true
enum reflect  : Cannot reflectively create enum objects
enum serialize: true
```

| Cách phá | Vì sao được | Cách chống |
| --- | --- | --- |
| Reflection | `setAccessible(true)` gọi constructor `private` | constructor kiểm tra cờ và ném exception; tuyệt đối thì dùng enum |
| Serialization | deserialize tạo object bằng cơ chế riêng, không gọi constructor của class | `readResolve()` trả `INSTANCE`; field instance khai báo `transient`; hoặc dùng enum |
| Clone | `Object.clone()` chép từng field | đừng implement `Cloneable`; nếu lớp cha có, override `clone()` ném `CloneNotSupportedException` |
| Nhiều ClassLoader | class được định danh bằng tên + loader, mỗi loader có field `static` riêng | đặt class singleton ở loader cha dùng chung; hoặc chấp nhận "một mỗi loader" |

:::pitfall[Cờ kiểm tra trong constructor không phải phòng thủ tuyệt đối]{level=senior}
Reflection gán lại được cờ; "chỉ một instance" thật thì đặt ở database sequence hoặc khoá phân tán.
:::

**Vì sao cờ không đủ và enum mạnh hơn**

`SafeRegistry` ném exception khi constructor chạy lần hai, nhưng kẻ có reflection cũng có thể dùng reflection gán lại cờ `created = false` rồi gọi tiếp, hoặc dùng `sun.misc.Unsafe.allocateInstance` tạo object mà không chạy constructor. Phòng thủ bằng code chỉ chặn được dùng nhầm, không chặn được người cố tình có toàn quyền trong JVM.

Enum mạnh hơn vì chính JVM từ chối: `Constructor.newInstance` trên enum ném `IllegalArgumentException`, và deserialize enum luôn tra theo tên ra đúng hằng có sẵn. Nếu "chỉ một instance" là yêu cầu nghiệp vụ thật (ví dụ một bộ phát số thứ tự), đừng đặt nó vào một object trong JVM. Service chạy nhiều pod thì đằng nào cũng có nhiều JVM.
::::

::::deep[Thí nghiệm: phá rồi vá một singleton, code đầy đủ]
**Đề:** viết `Registry` singleton (`private static final INSTANCE`, constructor `private`, `implements Serializable, Cloneable`). Chứng minh tạo được instance thứ hai bằng reflection, serialization và clone. Sau đó viết `SafeRegistry` chặn cả ba và so với một enum.

**Code và kết quả**

```java
import java.io.*;

public class Registry implements Serializable, Cloneable {
    private static final Registry INSTANCE = new Registry();
    private Registry() {}
    public static Registry getInstance() { return INSTANCE; }
    @Override public Registry clone() throws CloneNotSupportedException { return (Registry) super.clone(); }
}
```

```java
import java.io.*;

public final class SafeRegistry implements Serializable {
    private static final SafeRegistry INSTANCE = new SafeRegistry();
    private static boolean created;

    private SafeRegistry() {
        synchronized (SafeRegistry.class) {
            if (created) throw new IllegalStateException("SafeRegistry đã có instance");
            created = true;
        }
    }
    public static SafeRegistry getInstance() { return INSTANCE; }

    @Serial private Object readResolve() { return INSTANCE; }   // deserialize trả về bản đang có
    // không implement Cloneable: Object.clone() sẽ ném CloneNotSupportedException
}
```

```java
import java.io.*;
import java.lang.reflect.*;

public class Break {
    enum Single { INSTANCE }

    static Object roundTrip(Object o) throws Exception {
        var bos = new ByteArrayOutputStream();
        try (var out = new ObjectOutputStream(bos)) { out.writeObject(o); }
        try (var in = new ObjectInputStream(new ByteArrayInputStream(bos.toByteArray()))) { return in.readObject(); }
    }

    public static void main(String[] args) throws Exception {
        Registry r = Registry.getInstance();
        Constructor<Registry> c = Registry.class.getDeclaredConstructor();
        c.setAccessible(true);
        System.out.println("reflection    : " + (c.newInstance() == r));
        System.out.println("serialization : " + (roundTrip(r) == r));
        System.out.println("clone         : " + (r.clone() == r));

        SafeRegistry s = SafeRegistry.getInstance();
        Constructor<SafeRegistry> sc = SafeRegistry.class.getDeclaredConstructor();
        sc.setAccessible(true);
        try { sc.newInstance(); }
        catch (InvocationTargetException e) { System.out.println("safe reflect  : " + e.getCause().getMessage()); }
        System.out.println("safe serialize: " + (roundTrip(s) == s));

        Constructor<?> ec = Single.class.getDeclaredConstructors()[0];
        ec.setAccessible(true);
        try { ec.newInstance("X", 1); }
        catch (IllegalArgumentException e) { System.out.println("enum reflect  : " + e.getMessage()); }
        System.out.println("enum serialize: " + (roundTrip(Single.INSTANCE) == Single.INSTANCE));
    }
}
```

```text
reflection    : false
serialization : false
clone         : false
safe reflect  : SafeRegistry đã có instance
safe serialize: true
enum reflect  : Cannot reflectively create enum objects
enum serialize: true
```

Hai điểm tinh ý: exception từ constructor đi qua reflection bị bọc trong `InvocationTargetException`; và `readResolve` phải trả `Object`, khai báo `private` là đủ (đánh dấu `@Serial` để compiler kiểm tra chữ ký). Lớp phòng thủ cuối cùng vẫn là enum, như pitfall trong phần gập "Bốn cách phá singleton".
::::

::::deep[Object thừa, object pool và reference lỗi thời]
Tạo object trong Java rẻ (TLAB, GC thế hệ), chỉ lo ở hot path; quên bỏ tham chiếu mới là memory leak thật.

| Chỗ đáng sửa | Cách sửa |
| --- | --- |
| Boxing trong vòng lặp: 200 triệu số, `Long sum` 302 ms, `long sum` 54 ms (JDK 21) | Primitive, primitive stream (`mapToLong`) |
| `Pattern.compile`, `ObjectMapper` dựng lại mỗi lần | Dựng một lần, giữ trong field `static final` hoặc bean |
| `new String("x")`, `new Boolean(true)` | Literal và `valueOf` |

:::pitfall[Mảng tự quản lý quên gán null cho phần tử đã bỏ là memory leak]{level=mid}
Stack tự viết phải gán `items[size] = null` khi pop, không thì GC không dọn được.
:::

**Object thừa, object pool và stack tự viết làm rò bộ nhớ**

- Boxing kèm 39 lần GC chỉ để dọn `Long`.
- `String.matches` gọi `compile` mỗi lần; tránh trong method được gọi liên tục. `ObjectMapper` đừng tạo mới mỗi request.
- `new String("x")` vô nghĩa với kiểu bất biến.

Đừng làm: object pool tự viết cho object nhẹ (pool làm GC khó hơn và thêm lỗi đồng bộ). Pool chỉ đáng với thứ thật sự đắt hoặc có giới hạn bên ngoài: connection database ([HikariCP](/posts/connection-pool-hikaricp)), thread.

Khi class tự quản lý bộ nhớ của nó (mảng nội bộ, cache, danh sách listener), GC không biết phần tử nào "đã bỏ":

```java
public class BoundedStack<E> {
    private Object[] items = new Object[16];
    private int size;

    public void push(E e) { /* grow nếu cần */ items[size++] = e; }

    @SuppressWarnings("unchecked")
    public E pop() {
        if (size == 0) throw new NoSuchElementException();
        E e = (E) items[--size];
        items[size] = null;          // không có dòng này: mảng vẫn giữ object đã pop, GC không dọn được
        return e;
    }
}
```

Không có dòng gán `null`, stack từng có một triệu phần tử rồi pop hết vẫn giữ một triệu object sống. `ArrayList.remove` và `ArrayDeque.poll` của JDK đều gán `null` vì lý do này. Quy tắc: chỉ gán `null` khi class tự quản lý vùng nhớ; biến cục bộ thì để nó ra khỏi phạm vi là đủ. Ba nguồn leak cùng họ: cache không giới hạn, listener/callback đăng ký không gỡ, `ThreadLocal` trên pool thread. Cách tìm leak bằng heap dump ở [garbage collector và OOM](/posts/garbage-collector-g1-zgc-va-oom).
::::

::::deep[Huỷ và chép object: try-with-resources, Cleaner, copy constructor]
Tài nguyên ngoài heap đóng bằng try-with-resources; `Cleaner` chỉ là lưới an toàn; chép object bằng copy constructor, không `clone()`.

| Cơ chế | Dùng thế nào |
| --- | --- |
| try-with-resources với `AutoCloseable` | Cách chính: đóng theo thứ tự ngược, giữ suppressed exception |
| `Cleaner` (JDK 9) | Dự phòng trong `close()` khi người dùng quên đóng |
| `finalize()` | Deprecated để xoá (JDK 18): đừng viết mới |

:::pitfall[`clone()` và `Cloneable` là thiết kế lỗi, đừng dùng cho class mới]{level=mid}
`Object.clone()` chép **nông** và không deep copy được field `final`; dùng copy constructor hoặc copy factory.

```java
public Itinerary(Itinerary other) {                 // copy constructor
    this.code = other.code;
    this.legs = new ArrayList<>(other.legs);        // chép sâu đúng chỗ cần
}
public static Itinerary copyOf(Itinerary other) { return new Itinerary(other); }   // copy factory
```
:::

**Vì sao bỏ finalize và clone**

- Tài nguyên ngoài heap: file, socket, connection, lock. Chi tiết try-with-resources ở [exception trong Java](/posts/exception-trong-java).
- **`finalize()`** không biết khi nào chạy (có thể không bao giờ), chạy trên thread lạ, làm object sống thêm một chu kỳ GC và từng là lỗ hổng bảo mật (finalizer attack).
- **`Cleaner`** đăng ký một hành động dọn chạy khi object không còn reachable; dùng trong class bọc tài nguyên native, không thay cho `close()`.
- `Cloneable` là marker interface không có method `clone`; `Object.clone()` là `protected`, trả `Object`, ném checked exception; field tham chiếu vẫn trỏ chung. Field `final` trỏ tới object mutable thì không thể deep copy trong `clone()`. Lớp con phải tự nhớ gọi `super.clone()`.
- Ngoại lệ chấp nhận được: `array.clone()` với mảng (nhanh, đúng, chép nông theo phần tử). Class bất biến thì không cần chép gì cả.
::::

::::deep[Trạng thái tháng 11/2026: finalization và lazy constants]
**Finalization.** `finalize()` bị đánh dấu deprecated for removal từ JDK 18 (JEP 421) nhưng vẫn bật mặc định. Cờ `--finalization=disabled` (có từ JDK 18) tắt hẳn finalizer, dùng để thử xem ứng dụng có còn phụ thuộc vào nó không. JDK 27 xoá method rỗng `ThreadPoolExecutor.finalize()`, nên code gọi `super.finalize()` từ lớp con có thể lỗi biên dịch. Hướng thay thế vẫn là try-with-resources và `Cleaner` (JDK 9).

**Lazy constants.** JDK đang thử một API cho giá trị khởi tạo lười mà JVM vẫn coi là hằng. Bản đầu là Stable Values (JEP 502, preview ở JDK 25). Bản sau đổi tên thành Lazy Constants (JEP 526, preview lần hai ở JDK 26), rồi preview lần ba ở JDK 27 (JEP 531).

Dạng dùng: `LazyConstant.of(() -> Logger.create(...))` rồi `.get()`. JEP phân tích holder idiom và double-checked locking như các cách hiện có, kèm nhược điểm của từng cách. Vì vẫn là preview (cần `--enable-preview`, API còn đổi), code production hôm nay vẫn dùng holder idiom hoặc bean.
::::

::::deep[Tham khảo]
Kiểm ngày 27/11/2026:

- [JEP 421: Deprecate Finalization for Removal](https://openjdk.org/jeps/421) (JDK 18; `--finalization=disabled`; `Cleaner` từ Java 9).
- [Inside Java: JDK 27 xoá `ThreadPoolExecutor.finalize()`](https://inside.java/2026/02/10/quality-heads-up/).
- [JEP 502: Stable Values (Preview)](https://openjdk.org/jeps/502) (JDK 25), [JEP 526: Lazy Constants (Second Preview)](https://openjdk.org/jeps/526) (JDK 26), [JEP 531: Lazy Constants (Third Preview)](https://openjdk.org/jeps/531) (JDK 27).
- [Spring Framework: singleton scope](https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html#beans-factory-scopes-singleton): "per-container and per-bean", khác singleton GoF "một mỗi ClassLoader".
- [`Integer.valueOf`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Integer.html#valueOf(int)): luôn cache -128 tới 127.
- [PostgreSQL: sequence functions](https://www.postgresql.org/docs/current/functions-sequence.html): `nextval` không bao giờ trả lại số đã cấp, kể cả khi transaction rollback, nên sequence có lỗ.
- [JLS 25 §12.4.2](https://docs.oracle.com/javase/specs/jls/se25/html/jls-12.html#jls-12.4.2): khởi tạo class có khoá, chạy đúng một lần (nền của holder idiom).
::::

## 5. Làm việc với AI

**Ý chính:** AI viết builder và singleton đúng khuôn sách; thứ nó hay sót là bản sao phòng thủ, ràng buộc giữa field và phạm vi của "chỉ một".

**Giao cho AI:** sinh builder và test cho mọi ràng buộc, chuyển constructor nhiều tham số sang record hoặc builder, tìm mọi `getInstance()`, field `static` có trạng thái và `finalize()` trong repo.

**Tự kiểm trong code AI viết:**

- [ ] `build()` copy mọi collection (`List.copyOf`); dùng lại builder không làm đổi object đã tạo.
- [ ] Ràng buộc giữa field nằm trong `build()` hoặc compact constructor, không chỉ trong `@Builder` của Lombok.
- [ ] Không có singleton tự viết khi đã có Spring; bean singleton không giữ trạng thái đổi theo request.
- [ ] Thứ phải duy nhất trên cả cụm (mã đơn, số hoá đơn) đến từ database hoặc khoá phân tán, không từ bộ đếm trong RAM.
- [ ] Không tạo `ObjectMapper`, `Pattern` mỗi request; không tự viết object pool cho object nhẹ.
- [ ] Không có `finalize()` hay `clone()` mới; tài nguyên đóng bằng try-with-resources.

**Prompt mẫu:**

```text
Đây là class FlightSearch và builder của nó; service chạy 3 pod.
1. Liệt kê mọi field có thể bị sửa sau khi build() trả về.
2. Liệt kê ràng buộc giữa các field và chỗ đang kiểm tra từng cái.
3. Có object nào "chỉ một" không? Nêu phạm vi thật của nó (ClassLoader, container, JVM, cụm).
4. Viết test JUnit dùng lại một builder cho hai lần build, test phải đỏ nếu có field dùng chung.
Chưa sửa code cho tới khi tôi duyệt danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt builder AI viết, chọn chỗ đặt "duy nhất", đọc một sự cố leak.

### Bài 1: Duyệt builder AI viết

AI mô tả: "`FlightSearch` bất biến, builder dùng lại được cho nhiều lần tìm". Tìm lỗi, viết test chứng minh, sửa.

```java
private FlightSearch(Builder b) {
    this.from = b.from; this.to = b.to; this.adults = b.adults;
    this.airlines = b.airlines;                      // <- xem kỹ
}
public static final class Builder {
    private final List<String> airlines = new ArrayList<>();
    public Builder airline(String code) { airlines.add(code); return this; }
    public FlightSearch build() {
        if (adults < 1) throw new IllegalArgumentException("adults >= 1");
        return new FlightSearch(this);
    }
}
```

::::deep[Lời giải Bài 1]
Lỗi chính: object và builder dùng chung một `ArrayList`. Dùng lại builder thì object đã tạo bị sửa theo, nên `FlightSearch` không hề bất biến.

```java
var b = FlightSearch.builder("HAN", "SGN", d).airline("VN");
FlightSearch first = b.build();
b.airline("VJ");
assertEquals(List.of("VN"), first.airlines());   // đỏ: [VN, VJ]
```

Sửa: `this.airlines = List.copyOf(b.airlines)`. Lỗi thứ hai: `build()` chỉ kiểm `adults`, bỏ sót ràng buộc giữa field (`from == to`, ngày về trước ngày đi, quá 2 trẻ em mỗi người lớn). Bản đúng đầy đủ:

**Đề:** viết `FlightSearch` bất biến với builder: bắt buộc `from`, `to`, `departDate`; tuỳ chọn `returnDate`, `adults` (mặc định 1), `children` (mặc định 0), `cabin` (mặc định `ECONOMY`), danh sách hãng bay. `build()` phải từ chối: `from == to`, ngày về trước ngày đi, `adults < 1`, tổng hành khách ngoài 1..9, quá 2 trẻ em mỗi người lớn, và báo **tất cả** lỗi một lần.

**Đề gốc và lời giải**

```java
import java.time.LocalDate;
import java.util.*;

public final class FlightSearch {
    public enum Cabin { ECONOMY, BUSINESS }

    private final String from, to;
    private final LocalDate departDate, returnDate;   // returnDate null = một chiều
    private final int adults, children;
    private final Cabin cabin;
    private final List<String> airlines;

    private FlightSearch(Builder b) {
        this.from = b.from; this.to = b.to;
        this.departDate = b.departDate; this.returnDate = b.returnDate;
        this.adults = b.adults; this.children = b.children;
        this.cabin = b.cabin;
        this.airlines = List.copyOf(b.airlines);       // bản sao bất biến: builder sửa tiếp cũng không ảnh hưởng
    }

    public static Builder builder(String from, String to, LocalDate departDate) {   // tham số bắt buộc
        return new Builder(from, to, departDate);
    }

    public static final class Builder {
        private final String from, to;
        private final LocalDate departDate;
        private LocalDate returnDate;
        private int adults = 1, children = 0;
        private Cabin cabin = Cabin.ECONOMY;
        private final List<String> airlines = new ArrayList<>();

        private Builder(String from, String to, LocalDate departDate) {
            this.from = Objects.requireNonNull(from, "from");
            this.to = Objects.requireNonNull(to, "to");
            this.departDate = Objects.requireNonNull(departDate, "departDate");
        }
        public Builder returnOn(LocalDate d) { this.returnDate = d; return this; }
        public Builder adults(int n) { this.adults = n; return this; }
        public Builder children(int n) { this.children = n; return this; }
        public Builder cabin(Cabin c) { this.cabin = Objects.requireNonNull(c); return this; }
        public Builder airline(String code) { this.airlines.add(code); return this; }

        public FlightSearch build() {                   // ràng buộc giữa nhiều field kiểm tra ở một chỗ
            List<String> errors = new ArrayList<>();
            if (from.equals(to)) errors.add("from == to");
            if (returnDate != null && returnDate.isBefore(departDate)) errors.add("returnDate < departDate");
            if (adults < 1) errors.add("adults >= 1");
            if (children < 0 || adults + children > 9) errors.add("tổng hành khách 1..9");
            if (children > 2 * adults) errors.add("mỗi người lớn kèm tối đa 2 trẻ em");
            if (!errors.isEmpty()) throw new IllegalArgumentException(String.join("; ", errors));
            return new FlightSearch(this);
        }
    }

    @Override public String toString() {
        return from + "→" + to + " " + departDate + (returnDate == null ? " (một chiều)" : " ↩ " + returnDate)
                + ", " + adults + "NL " + children + "TE, " + cabin + (airlines.isEmpty() ? "" : ", " + airlines);
    }

    public static void main(String[] args) {
        LocalDate d = LocalDate.of(2026, 12, 20);
        System.out.println(FlightSearch.builder("HAN", "SGN", d).build());
        System.out.println(FlightSearch.builder("HAN", "DAD", d).returnOn(d.plusDays(4))
                .adults(2).children(1).cabin(Cabin.BUSINESS).airline("VN").airline("VJ").build());
        try {
            FlightSearch.builder("HAN", "HAN", d).returnOn(d.minusDays(1)).adults(1).children(3).build();
        } catch (IllegalArgumentException e) {
            System.out.println("lỗi: " + e.getMessage());
        }
    }
}
```

```text
HAN→SGN 2026-12-20 (một chiều), 1NL 0TE, ECONOMY
HAN→DAD 2026-12-20 ↩ 2026-12-24, 2NL 1TE, BUSINESS, [VN, VJ]
lỗi: from == to; returnDate < departDate; mỗi người lớn kèm tối đa 2 trẻ em
```

Ba quyết định đáng nói khi phỏng vấn:
- tham số bắt buộc nằm ở `builder(...)` nên không thể quên;
- `List.copyOf` để object không bị builder sửa sau khi tạo;
- gom mọi lỗi để client sửa một lần (giống validate DTO trả hết lỗi field).
::::

### Bài 2: Chọn chỗ sinh mã đơn hàng

Quay lại mục 1. AI đưa hai phương án: **(A)** giữ singleton, viết lại bằng holder idiom với `AtomicLong` nạp từ `max(order_no)`; **(B)** bean Spring gọi `nextval('order_no_seq')` của PostgreSQL. Chọn cho service 3 pod, giải thích; nêu khi nào A vẫn chấp nhận được.

::::deep[Lời giải Bài 2]
Chọn **B**. A sửa lỗi không có thật (khởi tạo đã thread-safe) mà bỏ qua lỗi thật: mỗi pod là một JVM với một `AtomicLong` riêng, cả ba cùng nạp một `max` rồi cùng tăng. Sequence của database là nguồn "duy nhất trên cả cụm"; bean chỉ bọc lời gọi nên inject và mock được.

A chấp nhận được khi chỉ có một process (job batch, CLI), hoặc khi mỗi node có định danh riêng ghép vào mã (kiểu Snowflake: thời gian + id node + bộ đếm). Cái giá của B là một round-trip tới database cho mỗi mã. Sequence cấp theo khối (`CACHE`, `INCREMENT BY`) giảm chi phí đó. Sequence không bảo đảm liên tục (rollback cũng làm mất số), nên đừng dùng khi luật bắt số hoá đơn không có lỗ.
::::

### Bài 3: Đọc một sự cố

Worker xử lý sự kiện tăng heap đều 200 MB mỗi giờ rồi `OutOfMemoryError`. Heap dump: 1,2 triệu `OrderEvent` được giữ bởi một `Object[]` bên trong `EventBuffer` tự viết, trong khi metric `buffer.size()` luôn dưới 50. Chẩn đoán, việc làm trong 15 phút, và sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** reference lỗi thời. `EventBuffer` tự quản lý mảng: khi lấy phần tử ra chỉ giảm `size` mà không gán `null` vào ô cũ, nên GC vẫn thấy mọi event đã xử lý là reachable. `size()` nhỏ không nói gì về số ô mảng còn giữ object.
- **15 phút:** giữ heap dump làm bằng chứng, restart worker (có thể tăng heap tạm) để cứu hàng đợi; xác nhận bằng đường "path to GC roots" trong heap dump.
- **Sửa gốc:** gán `items[size] = null` sau khi lấy ra, hoặc tốt hơn là thay bằng `ArrayDeque` của JDK (đã làm việc này). Thêm test đếm object còn reachable bằng `WeakReference` sau khi lấy hết phần tử. Cách đọc heap dump ở [garbage collector và OOM](/posts/garbage-collector-g1-zgc-va-oom).
::::

## Ghi nhớ

- [ ] Nêu được năm quyết định ẩn khi tạo object và chỗ nên đặt từng quyết định.
- [ ] Static factory: có tên, trả object cache, trả lớp con ẩn; đặt tên theo quy ước (`of`, `from`, `valueOf`).
- [ ] Builder khi nhiều tham số tuỳ chọn; ràng buộc kiểm tra trong `build()`; record vài field thì không cần.
- [ ] Utility class: constructor `private` ném `AssertionError`.
- [ ] Singleton trong Spring là bean; ngoài Spring dùng holder idiom hoặc enum; "duy nhất trên cụm" thuộc về database.
- [ ] Bốn cách phá singleton: reflection, serialization, clone, nhiều ClassLoader.
- [ ] Không `finalize`, không `clone`: dùng try-with-resources và copy constructor.
- [ ] Duyệt builder và singleton AI viết theo checklist mục 5: bản sao phòng thủ, ràng buộc, phạm vi.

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
