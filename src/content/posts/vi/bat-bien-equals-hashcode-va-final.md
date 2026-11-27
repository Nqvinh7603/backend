---
title: "Object bất biến, equals/hashCode và final: vì sao HashMap làm mất object"
description: "Vì sao HashMap trả null cho key vừa put và HashSet giữ hai bản giống hệt: hash table tìm theo hash rồi mới so equals. Value object bất biến và record, hợp đồng equals/hashCode, final khoá gì, hằng static final bị inline, và cách duyệt equals/hashCode do AI viết."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [immutability, record, equals-hashcode, final-keyword, defensive-copy]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · **2. Bất biến, equals/hashCode, final** · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

:::summary
```mermaid
flowchart LR
  P["put(key)"] --> B1["hash cũ: bucket 3"]
  S["sửa field của key"] --> B2["hash mới: bucket 7"]
  G["get(key)"] --> B2
  B2 --> N["null, dù size() = 1"]
```

- Hash table tìm theo `hashCode` trước, so `equals` sau; hai method lệch nhau là mất object.
- Hai object `equals` nhau phải cùng `hashCode`; quên `hashCode` thì `HashSet.contains` trả `false`.
- Key bị sửa sau khi `put` nằm sai bucket mãi: `get` trả `null`, entry thành rác không ai xoá.
- Value object (`Money`, `Email`) nên bất biến; `record` sinh sẵn `equals`/`hashCode` nhưng chỉ bất biến **nông**.
- `final` khoá tham chiếu, không khoá object; hằng `static final` nguyên thuỷ hoặc `String` bị chép vào class dùng nó.

**Đọc tiếp nếu:** bạn dùng object tự viết làm key `HashMap` hay phần tử `HashSet`, hoặc sắp duyệt `equals`/`hashCode` do AI hay Lombok sinh.
:::

::::sheet
### Object bất biến là gì
**Bất biến** (immutable) là tạo xong chỉ đọc, không sửa; "sửa" trả về object mới. Như hoá đơn đã in: dùng chung giữa các thread không cần khoá.

- Mọi field `private final`, không setter
- Class `final` để lớp con không thêm trạng thái
- **Copy phòng thủ** field sửa được (`List`, `Date`, mảng)
- "Sửa" bằng method `withX(...)` trả object mới

### Record: bất biến trong một dòng
Java 16+ `record` sinh constructor, accessor, `equals`, `hashCode`, `toString`. Nhưng chỉ bất biến **nông**: vẫn phải `List.copyOf`.

```java
record Customer(String name, List<String> tags) {
    Customer {  // compact constructor
        Objects.requireNonNull(name);
        tags = List.copyOf(tags);
    }
}
```

### equals đi cùng hashCode
Override `equals` thì **bắt buộc** override `hashCode`: hai object bằng nhau phải cùng hash, vì `HashMap` tìm **bucket** theo hash trước.

```mermaid
flowchart TD
  K["map.get(key)"] --> H["hashCode chọn bucket"]
  H --> E["equals so trong bucket"]
  E --> R["Trả giá trị"]
  H -.->|"hash khác dù equals"| M["Sai bucket: không tìm thấy"]
```

### final khoá gì
`final` khoá **tham chiếu**, không khoá object: `final List` vẫn `add` được. Ý nghĩa tuỳ chỗ đặt.

| Đặt ở | Ý nghĩa |
| --- | --- |
| Biến, field | Chỉ gán đúng một lần |
| Method | Lớp con không override được |
| Class | Không ai kế thừa được |
| `static final` | Hằng của class |

### Bẫy hằng static final
Hằng `static final` kiểu nguyên thuỷ hoặc `String` là **compile-time constant**: javac chép thẳng giá trị vào class dùng nó.

- Sửa `MAX = 20`, chỉ build lại `Config`: nơi dùng vẫn thấy 10
- Thư viện dùng chung: giá trị có thể đổi thì đừng làm hằng public
- Thay bằng method `static int max()` hoặc đọc từ config
- Hằng thật sự cố định (`Math.PI`) thì inline là tốt

### Ghi nhớ
- `static` và `final` là hai trục độc lập.
- `==` so identity; `equals` so nội dung nếu được override.
- Enum so bằng `==` được vì mỗi hằng là duy nhất.
- `toString` không in mật khẩu, token, số thẻ.
### Điểm phỏng vấn
- Vì sao override `equals` phải có `hashCode`? → HashMap tìm bucket theo hash trước `equals`.
- Record có bất biến hoàn toàn? → Không, chỉ nông; collection vẫn phải copy.
- `final List` thêm phần tử được không? → Được; `final` chỉ cấm gán lại.
### Lỗi thường gặp
- Quên `hashCode`: `HashSet.contains` trả `false` dù object đã có.
- So chuỗi bằng `==`: `"a" == new String("a")` là `false`.
- Record chứa `List` sửa được mà không `List.copyOf`.
::::

::::lab
**Nhiệm vụ:** Viết value object `Money` cho MiniWallet (Phase 0, `wallet-core`, Java thuần) và thấy nó hỏng trong `HashSet` khi thiếu `hashCode` hoặc lệch scale.

**Tự viết:** `Money`, `equals`, `hashCode`, `MoneyDemo` · **Được nhờ agent:** `pom.xml` có JUnit 5.

1. Tạo `Money(BigDecimal amount, String currency)`: class `final`, field `private final`, không setter; `plus`/`minus` trả object mới.
2. Viết `equals` so `amount` và `currency`; chưa viết `hashCode`.
3. Viết `MoneyDemo.main`: thêm `100.00 VND` vào `HashSet`, in `contains` của một `Money` y hệt, thêm `100.0 VND`, in `size`.
4. Chạy: `contains` là `false`, `size` là 2. Thêm `hashCode`, chạy lại: `true`, vẫn 2.
5. Chuẩn hoá scale về 2 trong constructor, chạy lại: `size` là 1.
6. Viết `MoneyTest` cho các trường hợp trên, chạy `mvn test`.

### Kết quả phải thấy
```text
a.equals(same)        : true
set.contains(same)    : true
set size after 100.0  : 1
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0
```

### Thử phá
Bỏ `final` ở `amount`, thêm `setAmount`, rồi sửa một `Money` đang làm key `HashMap` từ 100 thành 200: `map.get(key)` trả `null` dù `size()` vẫn là 1, vì entry nằm ở bucket của hash cũ.

### Agent hỏi lại bạn
- Nếu `equals` so bằng `compareTo` thì `hashCode` phải viết thế nào?
- Viết `Money` bằng `record` thì còn phải tự làm gì?
- Vì sao `Account` không nên làm key của `HashMap`?
::::

## 1. Vấn đề thật

Cache phiên đăng nhập là `Map<UserKey, Session>`, `UserKey` gồm `userId` và `email` có setter. Người dùng đổi email thì `get` trả `null` và hệ thống tạo phiên mới. Sau một tuần map giữ 380.000 phiên mồ côi, heap đầy; không có exception nào.

## 2. Vì sao xảy ra

**Ý chính:** hash table không so từng phần tử; nó tính hash để chọn ngăn (bucket), rồi chỉ so `equals` trong ngăn đó. Hash và `equals` lệch nhau là tìm sai ngăn.

```mermaid
flowchart TD
  K["map.get(key)"] --> H["hashCode chọn bucket"]
  H --> E["equals so trong bucket"]
  E --> R["Trả giá trị"]
  H -.->|"hash khác dù equals"| M["Sai bucket: không tìm thấy"]
```

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Override `equals`, quên `hashCode` | `contains` trả `false`, set có hai bản "giống hệt" | hai object bằng nhau rơi vào hai bucket |
| Sửa key sau khi `put` | `get` trả `null` dù `size()` vẫn là 1 | entry nằm ở bucket của hash cũ |
| `equals` so thứ không nên so | `100.00 VND` và `100.0 VND` là hai phần tử | `BigDecimal.equals` so cả scale |

Lỗi này không riêng Java. Python đặt `__hash__` thành `None` khi bạn viết `__eq__` mà không viết `__hash__`. `Map` của JavaScript so object theo identity, nên hai object cùng nội dung là hai key. Go không cho struct chứa slice làm key map.

## 3. Mô hình tư duy

**Ý chính:** trước khi viết `equals`, hỏi object được nhận ra bằng **giá trị** hay bằng **định danh**; chỉ thứ không đổi mới được làm key.

- **Value object** (`Money`, `Email`, `DateRange`): hai cái cùng giá trị là một. Làm bất biến, `equals`/`hashCode` theo mọi field.
- **Entity** (`Account`, `Order`): có id, trạng thái đổi theo thời gian. Không so theo field hay đổi; cần thì so theo id.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Value object bất biến (`record`) | tiền, email, khoảng ngày, key của map hay cache | object có vòng đời, đổi trạng thái |
| `equals` theo id | entity phải nằm trong `Set` | id chỉ có sau khi lưu mà bạn chưa xử lý `null` |
| Giữ `equals` mặc định (identity) | service, connection: không ai so nội dung | object đi qua API, cache, so trong test |
| Field `final` | mặc định cho mọi field | framework bắt buộc setter |
| Hằng `static final` public | giá trị không bao giờ đổi (`Math.PI`) | giá trị có thể đổi giữa hai bản thư viện |

Bất biến còn cho thêm hai thứ miễn phí: dùng chung giữa các thread không cần khoá, và cache được mà không sợ ai sửa.

## 4. Trong Java

**Ý chính:** `record` cho value object; chuẩn hoá trong compact constructor để `equals` ổn định; copy phòng thủ mọi collection.

```java
public record Money(BigDecimal amount, String currency) {
    public Money {                                       // compact constructor
        Objects.requireNonNull(currency);
        if (amount.signum() < 0) throw new IllegalArgumentException("amount < 0");
        amount = amount.setScale(2, RoundingMode.UNNECESSARY);   // 100.0 và 100.00 thành một
    }
    public Money plus(Money other) {                     // "sửa" là trả object mới
        return new Money(amount.add(other.amount), currency);
    }
}

public record Customer(String name, List<String> tags) {
    public Customer {
        tags = List.copyOf(tags);                        // record chỉ bất biến nông
    }
}
```

Ngôn ngữ khác: Kotlin có `data class`, C# có `record`, Python có `@dataclass(frozen=True)`; cả ba sinh `equals`/`hashCode` theo field. Code trong bài đã chạy thử trên JDK 21.

::::deep[Class bất biến viết tay: bốn quy tắc, ví dụ Customer và Circle]
**Bất biến** (immutable): tạo xong chỉ đọc, "sửa" là trả object mới, nên dùng chung giữa các thread không cần khoá.

1. Mọi field là `private final`.
2. Không có setter hay method nào đổi trạng thái.
3. Class là `final` (hoặc constructor private), để lớp con không thêm được trạng thái có thể sửa.
4. **Defensive copy** (copy phòng thủ): field là object sửa được (`List`, `Date`, mảng) thì copy khi nhận vào và không trả thẳng tham chiếu ra ngoài.

```java
public final class Customer {
    private final String name;
    private final List<String> tags;

    public Customer(String name, List<String> tags) {
        this.name = Objects.requireNonNull(name);
        this.tags = List.copyOf(tags);            // copy và không sửa được
    }

    public String name() { return name; }
    public List<String> tags() { return tags; }   // an toàn vì đã là list bất biến

    public Customer withName(String newName) {    // "sửa" = tạo object mới
        return new Customer(newName, tags);
    }
}
```

Lợi ích: **thread-safe** không cần khoá, làm key `HashMap` an toàn vì hash không đổi, dễ suy luận và cache.

Java 16+ có `record`: một dòng là có constructor, accessor, `equals`, `hashCode`, `toString`. Validation đặt trong **compact constructor** (không lặp lại tham số). Record làm DTO, ghép với sealed interface, vì sao không làm JPA entity: [bài Java 17, 21 và 25](/posts/java-17-21-record-sealed-pattern-matching).

:::pitfall[Record chỉ bất biến nông]{level=mid}
Field không gán lại được, nhưng object bên trong vẫn sửa được. Record chứa `List` thì vẫn phải `List.copyOf` trong compact constructor.
:::

Một ví dụ `Circle` hay gặp có `private double radius` và chỉ có getter. Không có setter là chưa đủ. Muốn bất biến hoàn toàn thì thêm `final` cho field (để chính class cũng không gán lại) và cho class (để lớp con không thêm trạng thái hay method sửa đổi).
::::

::::deep[toString, equals, hashCode: bản mặc định, hợp đồng và ví dụ Point]
Mọi class kế thừa ba method này từ `java.lang.Object`; bản mặc định gần như vô dụng với value object; `equals` và `hashCode` luôn override cùng nhau.

| Method | Mặc định | Nên override để |
| --- | --- | --- |
| `toString()` | `Animal@1b6d3586` (tên class + hash hệ 16) | log và debug dễ, nhưng **không in dữ liệu nhạy cảm** (mật khẩu, token, số thẻ) |
| `equals()` | so địa chỉ, giống `==` | so theo nội dung với **value object** (`Money`, `Fraction`, `Email`) |
| `hashCode()` | hash theo identity | khớp với `equals`: bằng nhau thì cùng hash |

Hợp đồng của `equals`: phản xạ (`x.equals(x)`), đối xứng, bắc cầu, nhất quán, và `x.equals(null) == false`. `toString()` tự được gọi khi in object hoặc nối chuỗi. `==` so identity, đúng cho kiểu nguyên thuỷ và enum (mỗi hằng enum là duy nhất); so chuỗi bằng `==` thì `"a" == new String("a")` là `false`.

:::pitfall[Override `equals` mà không override `hashCode` làm hỏng `HashMap` và `HashSet`]{level=junior}
Hai object `equals` nhau phải cùng `hashCode` (câu phỏng vấn kinh điển). Vi phạm thì object đã vào `HashSet` mà `contains` vẫn trả `false`.

```java
public final class Point {
    private final int x, y;
    public Point(int x, int y) { this.x = x; this.y = y; }

    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Point p)) return false;   // pattern matching; tự xử lý luôn null
        return x == p.x && y == p.y;
    }
    @Override public int hashCode() { return Objects.hash(x, y); }
    @Override public String toString() { return "Point(" + x + ", " + y + ")"; }
}
```

`HashMap` dùng `hashCode` tìm **bucket** trước, rồi mới `equals` trong bucket đó. Hash khác thì hai object nằm hai bucket, không bao giờ được so. `record` sinh sẵn cả ba method đúng chuẩn.
:::

`BigDecimal.equals` coi `2.0` và `2.00` là khác nhau (khác scale), và Javadoc nói hai số bằng giá trị nhưng khác scale thường có `hashCode` khác nhau. Muốn so theo giá trị thì chuẩn hoá scale trong constructor, đừng trộn `compareTo` trong `equals` với `hashCode` mặc định.

JPA entity có vấn đề riêng (id chỉ có sau khi lưu, proxy của Hibernate): xem [ORM và JPA](/posts/orm-va-jpa).
::::

::::deep[final đầy đủ: năm chỗ đặt, effectively final, Java Memory Model]
`final` khoá gì tuỳ chỗ đặt, và chỉ khoá tham chiếu, không khoá object.

| Đặt ở | Ý nghĩa | Ví dụ |
| --- | --- | --- |
| Biến cục bộ, tham số | Chỉ gán đúng một lần | `final int max = 10;` |
| Field của instance | Phải được gán đúng một lần, trước khi constructor kết thúc | `private final String id;` |
| Field `static` | Gán một lần khi khởi tạo class; `static final` là cách khai báo hằng | `static final int MAX_RETRY = 3;` |
| Method | Lớp con không override được | `public final String payslip()` |
| Class | Không ai kế thừa được | `final class String` |

`static` = "thuộc class hay object" (tiết kiệm bộ nhớ chỉ là hệ quả), `final` = "gán lại được không". Hai trục độc lập; `static final` là tổ hợp hay gặp nhất: hằng của class.

- Biến cục bộ dùng trong lambda hoặc anonymous class phải là `final` hoặc **effectively final** (không bị gán lại sau khi khởi tạo), dù không ghi chữ `final`.
- **Java Memory Model** (bộ quy tắc về việc thread này thấy gì từ thread khác) đảm bảo cho field `final`. Thread khác thấy object đã tạo xong thì cũng thấy giá trị đúng của các field `final`, miễn là `this` không bị lộ ra ngoài trong constructor. Đây là lý do object bất biến an toàn khi chia sẻ giữa các thread.
- `final` trên tham số method chủ yếu để đọc code rõ hơn; nó không ảnh hưởng gì tới người gọi, vì Java luôn truyền tham trị.
- Reflection sâu (`setAccessible(true)`) từng sửa được field `final` thường. Từ JDK 26 (JEP 500), JVM in cảnh báo khi việc đó xảy ra, để chuẩn bị cho một bản sau cấm mặc định; field của record thì vốn đã không sửa được bằng reflection.

:::pitfall[`final` trên biến tham chiếu không làm object bất biến]{level=junior}
```java
private final List<String> tags = new ArrayList<>();

tags.add("vip");               // OK: object ArrayList vẫn sửa được
// tags = new ArrayList<>();   // lỗi biên dịch: không gán lại được tham chiếu
```

Muốn nội dung không đổi: `List.copyOf(...)`, `List.of(...)` (gọi `add` ném `UnsupportedOperationException`), hoặc record có copy phòng thủ.
:::
::::

::::deep[Hằng static final bị inline sang class khác]
:::til[Hằng `static final` kiểu nguyên thuỷ/String được inline sang class khác]{level=senior}
`static final int MAX = 10;` (nguyên thuỷ hoặc `String`, khởi tạo bằng biểu thức hằng) là **compile-time constant**: compiler chép thẳng `10` vào bytecode của mọi class dùng `Config.MAX`.

Sửa `MAX = 20` mà chỉ build lại `Config` thì class khác **vẫn thấy 10**. Trong thư viện dùng chung, giá trị có thể đổi thì dùng method (`static int max()`) hoặc kiểu không phải hằng (`Integer`, đọc từ config) để đọc lúc chạy.
:::

JLS §13.1 quy định tham chiếu tới một *constant variable* phải được thay bằng giá trị lúc biên dịch, và class dùng nó không giữ tham chiếu nào tới field. Hằng thật sự cố định (`Math.PI`) thì inline là tốt. Kiểm bằng `javap -c -constants`: class dùng hằng chứa thẳng giá trị, không có lệnh `getstatic`.
::::

::::deep[Value class của Valhalla (JEP 401): trạng thái tháng 11/2026]
JEP 401 "Value Objects (Preview)" cho phép khai báo class không có định danh: `==` so theo giá trị field và JVM được lưu chúng gọn hơn. JEP dự định chuyển một số class JDK như `Integer`, `LocalDate` sang dạng này. Theo trang JEP trên openjdk.org (kiểm 27/11/2026), JEP ở trạng thái *Integrated* với Release 28, tức mới ở bản early-access và vẫn là tính năng preview.

Hai điều không đổi kể cả khi nó ra: JEP nói rõ không nhằm thay `equals` bằng `==`, lời khuyên so object bằng `equals` vẫn giữ; và value object vẫn phải bất biến. Code bất biến viết đúng hôm nay là code dễ chuyển nhất.
::::

::::deep[Ví dụ đầy đủ: class Fraction bất biến]
Yêu cầu: tử số và mẫu số là `private`; có constructor và method rút gọn (chia cho ƯCLN). Có method trả về dạng chuỗi `"a/b"`, và bốn phép cộng, trừ, nhân, chia trả về phân số mới; viết `main` để thử. Code đã chạy thử trên JDK 21.

```java
public final class Fraction {
    private final long numerator;
    private final long denominator;

    public Fraction(long numerator, long denominator) {
        if (denominator == 0) throw new ArithmeticException("Mẫu số phải khác 0");
        if (denominator < 0) {                 // chuẩn hoá: dấu luôn nằm ở tử số
            numerator = -numerator;
            denominator = -denominator;
        }
        this.numerator = numerator;
        this.denominator = denominator;
    }

    public Fraction reduce() {
        long g = gcd(Math.abs(numerator), denominator);
        return g <= 1 ? this : new Fraction(numerator / g, denominator / g);
    }

    public Fraction add(Fraction o) {
        return new Fraction(numerator * o.denominator + o.numerator * denominator,
                            denominator * o.denominator).reduce();
    }

    public Fraction subtract(Fraction o) { return add(new Fraction(-o.numerator, o.denominator)); }

    public Fraction multiply(Fraction o) {
        return new Fraction(numerator * o.numerator, denominator * o.denominator).reduce();
    }

    public Fraction divide(Fraction o) {
        if (o.numerator == 0) throw new ArithmeticException("Không chia được cho phân số 0");
        return new Fraction(numerator * o.denominator, denominator * o.numerator).reduce();
    }

    private static long gcd(long a, long b) {
        while (b != 0) { long t = a % b; a = b; b = t; }
        return a;
    }

    @Override public String toString() {
        return denominator == 1 ? String.valueOf(numerator) : numerator + "/" + denominator;
    }

    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Fraction other)) return false;
        Fraction a = reduce(), b = other.reduce();
        return a.numerator == b.numerator && a.denominator == b.denominator;
    }

    @Override public int hashCode() {
        Fraction r = reduce();
        return Objects.hash(r.numerator, r.denominator);
    }

    public static void main(String[] args) {
        Fraction a = new Fraction(1, 2), b = new Fraction(3, 4);
        System.out.println(a.add(b));       // 5/4
        System.out.println(a.subtract(b));  // -1/4
        System.out.println(a.multiply(b));  // 3/8
        System.out.println(a.divide(b));    // 2/3
        System.out.println(new Fraction(6, -8).reduce());   // -3/4
        System.out.println(new Fraction(2, 4).equals(new Fraction(1, 2)));   // true
    }
}
```

Các quyết định thiết kế:

- Bất biến: mọi phép toán trả về object mới, giống `BigDecimal`.
- Không cho mẫu số bằng 0: invariant (điều luôn phải đúng) được giữ trong constructor.
- Chuẩn hoá dấu: dấu luôn nằm ở tử số.
- `equals` và `hashCode` so trên dạng đã rút gọn, để `2/4` bằng `1/2`.
- Tử và mẫu rất lớn thì phép nhân có thể tràn `long`; khi đó dùng `Math.multiplyExact` hoặc chuyển sang `BigInteger`.
::::

::::deep[Tham khảo]
Kiểm ngày 27/11/2026:

- [JEP 395: Records](https://openjdk.org/jeps/395) (JDK 16), [JEP 394: Pattern Matching for instanceof](https://openjdk.org/jeps/394) (JDK 16).
- [JEP 500: Prepare to Make Final Mean Final](https://openjdk.org/jeps/500) (JDK 26): cảnh báo khi reflection sâu sửa field `final`.
- [JEP 401: Value Objects (Preview)](https://openjdk.org/jeps/401): Integrated, Release 28.
- [JLS 25 §13.1](https://docs.oracle.com/javase/specs/jls/se25/html/jls-13.html#jls-13.1): tham chiếu tới constant variable được thay bằng giá trị lúc biên dịch.
- [JLS 25 §17.5](https://docs.oracle.com/javase/specs/jls/se25/html/jls-17.html#jls-17.5): ngữ nghĩa field `final` trong Java Memory Model.
- [`BigDecimal.equals` và `hashCode`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/math/BigDecimal.html#equals(java.lang.Object)), [`Object.hashCode`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Object.html#hashCode()).
- [Python data model: `__hash__`](https://docs.python.org/3/reference/datamodel.html#object.__hash__), [MDN: `Map` key equality](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map#key_equality), [Go spec: map types](https://go.dev/ref/spec#Map_types).
::::

## 5. Làm việc với AI

**Ý chính:** AI và Lombok sinh `equals`/`hashCode` trong vài giây; thứ chúng không biết là field nào định nghĩa "cùng một thứ" và field nào sẽ đổi.

**Giao cho AI:** chuyển class giá trị sang `record`, sinh test hợp đồng `equals`/`hashCode` (phản xạ, đối xứng, bắc cầu, bằng nhau thì cùng hash). Nhờ nó tìm mọi chỗ object tự viết làm key `HashMap`, phần tử `HashSet` hay key cache.

**Tự kiểm trong code AI viết:**

- [ ] Mọi field trong `equals` cũng có trong `hashCode`, và ngược lại.
- [ ] Field tham gia `equals` là `final`, không có setter.
- [ ] `BigDecimal` được chuẩn hoá scale trước khi so; không trộn `compareTo` trong `equals` với `hashCode` mặc định.
- [ ] Entity JPA không mang Lombok `@Data` hay `@EqualsAndHashCode` trên mọi field.
- [ ] Collection trong record được `List.copyOf`; getter không trả mảng nội bộ.
- [ ] `toString` không in mật khẩu, token, số thẻ.
- [ ] Hằng public của thư viện dùng chung không đổi giá trị; giá trị sẽ đổi thì là method hoặc config.

**Prompt mẫu:**

```text
Class Money dưới đây được dùng làm key HashMap và phần tử HashSet.
1. Liệt kê field nào tham gia equals, field nào tham gia hashCode; chỉ ra mọi chỗ lệch.
2. Tìm input làm a.equals(b) == true nhưng a.hashCode() != b.hashCode().
3. Viết test JUnit cho hợp đồng equals/hashCode, có trường hợp 100.0 và 100.00.
4. Đề xuất bản record bất biến, giải thích cách chuẩn hoá scale.
Chưa sửa code cho tới khi tôi đồng ý với danh sách ở bước 1 và 2.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt `equals` AI viết, chọn cách so entity, đọc sự cố hằng số.

### Bài 1: Duyệt `Money` AI viết

AI sinh class dưới đây kèm mô tả "so theo giá trị, `100.0` bằng `100.00`". Tìm lỗi, viết test chứng minh, sửa.

```java
public final class Money {
    private final BigDecimal amount;
    private final String currency;
    public Money(BigDecimal amount, String currency) { this.amount = amount; this.currency = currency; }

    @Override public boolean equals(Object o) {
        return o instanceof Money m && amount.compareTo(m.amount) == 0 && currency.equals(m.currency);
    }
    @Override public int hashCode() { return Objects.hash(amount, currency); }
}
```

::::deep[Lời giải Bài 1]
`equals` dùng `compareTo` nên bỏ qua scale, còn `hashCode` dùng `BigDecimal.hashCode` vốn tính cả scale. Kết quả: `100.0` và `100.00` bằng nhau nhưng thường khác hash, vi phạm hợp đồng.

Test đỏ:

```java
Set<Money> set = new HashSet<>();
set.add(new Money(new BigDecimal("100.0"), "VND"));
assertTrue(set.contains(new Money(new BigDecimal("100.00"), "VND")));   // thường false
```

Sửa ở gốc: chuẩn hoá scale trong constructor (`setScale` theo số chữ số của tiền tệ, hoặc `stripTrailingZeros()`), rồi để `equals` và `hashCode` cùng dùng `BigDecimal.equals`/`hashCode` (hoặc chuyển sang `record` như mục 4). Đó cũng là câu "Agent hỏi lại bạn" trong lab: `equals` so bằng `compareTo` thì `hashCode` phải tính trên giá trị đã chuẩn hoá.
::::

### Bài 2: Chọn cách viết `equals` cho entity

`Customer` giữ `Set<Order>`; `Order` là JPA entity, trạng thái đổi từ `NEW` sang `PAID`. AI đưa hai phương án: **(A)** Lombok `@Data` (equals/hashCode trên mọi field); **(B)** `equals` theo `id` (id `null` thì chỉ bằng chính nó), `hashCode` trả hằng theo class. Chọn một, giải thích; nêu khi nào nên dùng cách thứ ba.

::::deep[Lời giải Bài 2]
Chọn **B**. Với A, đổi `status` là đổi hash: order đang nằm trong `Set` thành "mất" đúng như mục 2, và `@Data` còn đụng vào quan hệ lazy khi tính hash. B giữ hash cố định suốt vòng đời, kể cả trước và sau khi lưu (lúc id còn `null`). Cái giá: mọi order cùng một bucket, `contains` là O(n); chấp nhận được vì set của một khách thường nhỏ.

Cách thứ ba, tốt hơn khi có: **business key bất biến** sinh trước khi lưu (mã đơn, ISBN, UUID tạo ở constructor). Khi đó `equals`/`hashCode` theo key đó, không cần hash hằng. Chi tiết proxy và id của Hibernate ở [ORM và JPA](/posts/orm-va-jpa).
::::

### Bài 3: Đọc một sự cố

Thư viện nội bộ `common-config` bản 2.3 đổi `public static final int MAX_RETRY = 3` thành `5`. Team billing chỉ thay file jar trong thư mục lib của image, không build lại service. Dashboard: mỗi request lỗi vẫn thử đúng 3 lần; team order build lại từ đầu thì thấy 5. Chẩn đoán, việc làm trong 15 phút, và sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** `MAX_RETRY` là compile-time constant, nên giá trị `3` đã nằm sẵn trong bytecode class của billing. Thay jar không đổi được nó.
- **15 phút:** `javap -c -constants` trên class gọi `MAX_RETRY` của billing để thấy hằng `3` nằm thẳng trong bytecode (không có `getstatic`); build lại billing với 2.3 và deploy.
- **Sửa gốc:** giá trị có thể đổi thì không để là hằng public. Đổi thành `static int maxRetry()` hoặc đọc từ config, và ghi vào quy ước thư viện. Thêm vào CI một bước build lại mọi service khi nâng bản thư viện dùng chung.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao `HashMap` trả `null` cho key vừa `put`: hash đổi hoặc lệch với `equals`.
- [ ] Phân biệt value object với entity, và chọn được `equals` theo giá trị, theo id hay identity.
- [ ] Bất biến: `private final`, không setter, class `final`, copy phòng thủ; record vẫn cần `List.copyOf`.
- [ ] `==` so identity, đúng cho kiểu nguyên thuỷ và enum; `equals` so nội dung.
- [ ] `final List` vẫn `add` được: `final` chỉ cấm gán lại.
- [ ] Hằng `static final` bị inline: đổi trong thư viện thì nơi dùng phải build lại.
- [ ] Duyệt `equals`/`hashCode` AI hay Lombok sinh theo checklist mục 5, đòi test hợp đồng làm bằng chứng.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| immutable | /ɪˈmjuːtəbl/ | bất biến | "Immutable objects are inherently thread-safe." |
| defensive copy | /dɪˈfensɪv ˈkɑːpi/ | bản sao phòng thủ | "I make a defensive copy of the list in the constructor." |
| contract | /ˈkɑːntrækt/ | hợp đồng (API) | "Equal objects must have equal hash codes; that is part of the contract." |
| value object | /ˈvæljuː ˈɑːbdʒekt/ | object so sánh theo giá trị | "Money is a value object, so two instances with the same amount are equal." |
| shallow immutability | /ˈʃæloʊ ɪˌmjuːtəˈbɪləti/ | bất biến nông | "Records give shallow immutability, so I copy lists in the compact constructor." |
| hash bucket | /hæʃ ˈbʌkɪt/ | ngăn chứa theo hash | "HashMap picks the bucket by hashCode, then compares keys with equals." |
| compile-time constant | /kəmˈpaɪl taɪm ˈkɑːnstənt/ | hằng được inline lúc biên dịch | "Compile-time constants are inlined, so callers have to be recompiled." |
| identity | /aɪˈdentəti/ | định danh của object | "`==` compares identity, while `equals` compares state." |
| business key | /ˈbɪznəs kiː/ | khoá nghiệp vụ không đổi | "I base equals on an immutable business key, not on the generated id." |
