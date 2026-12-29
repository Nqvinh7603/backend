---
title: "Tạo object đúng cách: static factory, builder, singleton và vì sao \"chỉ một instance\" hay vỡ"
description: "Đảo hai tham số cùng kiểu mà code vẫn biên dịch, một singleton viết đúng mà vẫn sinh 37 cặp đơn trùng mã. Khi nào dùng constructor, builder, static factory hay bean Spring, và vì sao phải hỏi \"một trong phạm vi nào\"."
date: 2026-11-19
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [static-factory, builder-pattern, singleton, object-creation, effective-java]
---

:::summary
Constructor là đủ khi có vài tham số khác kiểu. Nhiều tham số tuỳ chọn thì dùng builder, cần đặt tên cho cách tạo hoặc trả lại object có sẵn thì dùng static factory. Còn khi nghe "chỉ được có một", hỏi lại là một trong phạm vi nào: một app hay cả cụm máy.
:::

::::sheet
### Static factory thay constructor
**Static factory** là method `static` trả về object. Nó có tên riêng, trả lại được object có sẵn hoặc lớp con, như `List.of`, `Integer.valueOf`, `Duration.ofSeconds`.

```java
public static Money of(BigDecimal a, String cur) {
  if (a.signum() == 0 && cur.equals("VND"))
    return ZERO_VND;          // object có sẵn
  return new Money(a, cur);
}
public static Money vnd(long a) { ... }
```

### Builder cho nhiều tham số tuỳ chọn
Dùng **builder** khi có từ bốn tham số và nhiều cái bỏ trống được. Tham số tuỳ chọn được gọi bằng tên, và `build()` kiểm tra rồi tạo object immutable.

| Cách | Nhược điểm |
| --- | --- |
| Nhiều constructor dài dần | Đọc `2, 1` không biết số nào là gì |
| JavaBeans + setter | Object dùng được khi chưa đủ dữ liệu |
| Builder | Thêm một class phải bảo trì |

### Chọn cách viết singleton
**Singleton** là một instance trong một phạm vi, ví dụ một JVM. Có Spring thì khai báo bean, không có thì dùng holder idiom hoặc enum.

```mermaid
flowchart TD
  Q{"Chỉ một instance"} -->|"Có Spring"| B["Bean scope singleton"]
  Q -->|"Không Spring, cần lazy"| H["Holder idiom, không lock"]
  Q -->|"Chống reflection, serialization"| E["Enum một hằng"]
  Q -->|"Đơn giản nhất"| F["public static final INSTANCE"]
```

### Bốn cách tạo ra instance thứ hai của singleton
Constructor `private` chỉ chặn được `new` từ bên ngoài. Enum một hằng chặn được ba cách đầu trong bảng.

| Cách tạo thêm | Cách chống |
| --- | --- |
| Reflection | Dùng enum, cờ trong constructor vẫn vượt được |
| Serialization | `readResolve()` trả `INSTANCE` |
| Clone | Đừng implement `Cloneable` |
| Nhiều ClassLoader | Đặt class ở ClassLoader cha dùng chung |

### Tránh tạo object thừa và rò bộ nhớ
Tạo object rất rẻ, chỉ đáng lo trong vòng lặp nóng. Giữ tham chiếu không cần nữa gây rò bộ nhớ. File và connection đóng bằng **try-with-resources**.

- Cộng 200 triệu lần, `Long` mất 302 ms, `long` 54 ms.
- `Pattern` và `ObjectMapper` chỉ dựng một lần.
- Stack tự viết phải gán `null` cho phần tử đã pop.
- Chép object bằng copy constructor, tránh `clone()`.

### Ghi nhớ
- Utility class có constructor `private` ném `AssertionError`.
- Record vài field thì không cần builder.
- Lombok `@Builder` không tự kiểm tra các luật.
- Object pool chỉ dành cho thứ đắt như connection, thread.
### Điểm phỏng vấn
- Static factory hơn constructor ở đâu? → Có tên, trả được object có sẵn hoặc lớp con.
- Viết singleton thread-safe thế nào? → Dùng bean Spring, ngoài Spring thì holder hoặc enum.
- Vì sao không dùng `finalize()`? → Nó sắp bị xoá, thay bằng try-with-resources hoặc `Cleaner`.
### Lỗi thường gặp
- Đánh dấu utility class là `abstract`, trong khi class đó vẫn kế thừa được.
- Tin rằng cờ trong constructor chặn được mọi kiểu reflection.
- Tự viết object pool cho object nhẹ.
::::

Trong pull request bạn đang duyệt có dòng này:

```java
new FlightSearch("HAN", "DAD", departure, returnDate, 2, 1);
```

Hai người lớn một trẻ em, hay một người lớn hai trẻ em? Phải mở class ra mới biết. Người viết đảo hai số cuối thì code vẫn biên dịch, test dùng 1 và 1 vẫn xanh, chỉ có khách là nhận giá vé sai. Compiler kiểm được kiểu của tham số, mà ở đây cả hai đều là `int`.

## Dùng builder để gọi tên từng tham số

Builder cho người đọc thấy số nào là gì:

```java
FlightSearch s = FlightSearch.builder("HAN", "DAD", LocalDate.of(2026, 12, 20))
        .returnOn(LocalDate.of(2026, 12, 24))
        .adults(2).children(1)
        .build();   // from == to hay ngày về trước ngày đi -> IllegalArgumentException
```

Thứ bắt buộc nằm trong `builder(...)`, thiếu là không gọi được. Thứ tuỳ chọn thì gọi bằng tên. Và vì mọi đường đều đi qua `build()`, đó là chỗ kiểm những luật dính tới nhiều field, như ngày về phải sau ngày đi. Viết bằng setter thì không có chỗ kiểm như vậy, và code khác có thể dùng object khi nó chưa đủ dữ liệu.

Đổi lại bạn có thêm một class phải bảo trì. Mình chỉ dùng builder khi có từ bốn tham số trở lên và nhiều cái bỏ trống được. Một record ba field nghĩa rõ ràng thì cứ `new`. Dùng `@Builder` của Lombok thì nhớ là nó chỉ sinh ra phần gọi tên, các luật bạn vẫn phải tự viết.

## Dùng static factory để đặt tên cho cách tạo object

Constructor luôn mang tên class và luôn tạo ra object mới. Một method `static` thì được đặt tên và được chọn trả về cái gì:

```java
public static Money of(BigDecimal amount, String currency) {
    if (amount.signum() == 0 && currency.equals("VND")) return ZERO_VND;
    return new Money(amount, currency);
}
```

Số tiền 0 đồng xuất hiện rất nhiều, nên method này trả lại một object có sẵn. Làm vậy an toàn vì `Money` không đổi được sau khi tạo. Bạn đã dùng kiểu này nhiều rồi: `List.of`, `Duration.ofSeconds`, `Integer.valueOf`. Tên gọi của nó là static factory, và nó còn trả về được class con: `List.of` đưa bạn một class nội bộ của JDK mà bạn không cần biết tên. Chỗ dở là nó nằm lẫn với các method static khác nên khó tìm hơn constructor, vì vậy cứ theo tên quen: `of`, `from`, `valueOf`.

Cũng đừng vì vậy mà dùng lại object khắp nơi. Tạo object trong Java rất rẻ, chỉ đáng lo trong vòng lặp nóng: cộng 200 triệu lần với `Long sum` mất 302 ms, đổi sang `long sum` còn 54 ms. Thứ nên dựng một lần rồi giữ lại là những cái đắt như `Pattern` hay `ObjectMapper`.

## Viết singleton bằng bean Spring hoặc holder idiom

Khi cả app chỉ cần một object và dự án có Spring thì khai báo bean là đủ. Mặc định mỗi container giữ một cái, inject được, test thay được bằng mock. Thấy `getInstance()` tự viết trong một dự án Spring thì nên hỏi vì sao không dùng bean. Nhiều request cùng dùng chung bean đó một lúc, nên đừng cất dữ liệu của một request vào field. Bean cũng sống tới khi tắt app, một `Map` làm cache trong đó mà không bao giờ xoá sẽ phình tới lúc hết bộ nhớ.

Không có Spring, ví dụ khi viết thư viện, thì dùng cách này, gọi là holder idiom:

```java
public final class Lazy {
    private Lazy() {}
    private static final class Holder { static final Lazy INSTANCE = new Lazy(); }
    public static Lazy get() { return Holder.INSTANCE; }  // tạo ở lần get() đầu tiên
}
```

JVM chỉ khởi tạo `Holder` khi có người gọi `get()`, và tự lo chuyện nhiều thread gọi cùng lúc, nên bạn không cần viết khoá.

Constructor `private` chỉ chặn được chữ `new`. Reflection, serialization, `clone()`, hay class bị nạp bởi hai ClassLoader vẫn tạo ra được object thứ hai. Phần lớn ứng dụng không gặp trường hợp này. Cần chặn thật thì viết enum một hằng: thử tạo thêm bằng reflection, JVM ném `Cannot reflectively create enum objects`. Riêng trường hợp hai ClassLoader thì enum cũng không chặn được.

## Singleton chạy trên nhiều pod sinh mã đơn trùng

`OrderNumberGenerator` là một singleton viết đúng cách. Lúc khởi động nó đọc `max(order_no)` từ database, rồi mỗi đơn mới tăng một `AtomicLong`. Chạy một pod thì không sao. Hôm service tăng từ 1 lên 3 pod, ngày đầu có 37 cặp đơn trùng mã. Code không đổi dòng nào, test vẫn xanh.

Mỗi pod là một JVM riêng, nên có ba singleton. Cả ba cùng đọc một số `max` rồi cùng đếm tiếp từ đó. Bean Spring cũng y như vậy, vì nó là một trong mỗi container.

Thứ phải duy nhất trên cả cụm thì để database giữ. Đổi sang một sequence, mỗi lần cần mã thì gọi `nextval('order_no_seq')`, và đặt unique constraint cho cột mã đơn để lỡ sai lần nữa thì câu INSERT báo lỗi ngay. Lần sau ai đó bảo cái này phải là singleton, hỏi thêm một câu: một trong một pod, hay một trong cả hệ thống.

## Bài tập

### Bài 1: Tìm lỗi trong builder của object immutable

AI viết builder cho `FlightSearch` và ghi: "immutable, builder dùng lại được cho nhiều lần tìm".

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
Object và builder đang dùng chung một `ArrayList`. Dùng lại builder thì object tạo trước đó bị đổi theo:

```java
var b = FlightSearch.builder("HAN", "SGN", d).airline("VN");
FlightSearch first = b.build();
b.airline("VJ");
assertEquals(List.of("VN"), first.airlines());   // đỏ: [VN, VJ]
```

Sửa bằng `this.airlines = List.copyOf(b.airlines)`. Lỗi thứ hai là `build()` bỏ sót các luật dính nhiều field: `from == to`, ngày về trước ngày đi, quá 2 trẻ em cho mỗi người lớn. Nên kiểm hết rồi báo mọi lỗi trong một lần.
::::

### Bài 2: Sửa mã đơn trùng bằng holder idiom hay sequence

Với vụ 37 cặp đơn trùng, AI đề nghị giữ `OrderNumberGenerator` nhưng viết lại bằng `Holder` như ở trên, "để thread-safe tuyệt đối". Cách đó có hết trùng không? Khi nào giữ bộ đếm trong bộ nhớ vẫn ổn? Và kế toán cần số hoá đơn liên tục không được nhảy số, dùng sequence có được không?

::::deep[Lời giải Bài 2]
Không hết. Việc khởi tạo vốn đã an toàn, `AtomicLong` cũng vậy. Trùng là do ba JVM có ba bộ đếm, viết lại kiểu gì thì vẫn là ba.

Bộ đếm trong bộ nhớ dùng được khi chỉ có một process, như job batch hay công cụ dòng lệnh, hoặc khi mỗi máy có một id riêng ghép vào mã, theo [kiểu Snowflake](https://steelreed.com/interview/system-design/distributed-id-generation-snowflake/).

Sequence có thể nhảy số, vì transaction rollback thì số đã lấy không được trả lại. Hoá đơn bắt buộc liên tục thì đừng dùng sequence; giữ số hiện tại trong một dòng của bảng, khoá dòng đó và tăng lên trong cùng transaction tạo hoá đơn. Chậm hơn, vì mọi hoá đơn phải xếp hàng.
::::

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
