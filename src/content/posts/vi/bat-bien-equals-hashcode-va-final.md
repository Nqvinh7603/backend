---
title: "Lập trình hướng đối tượng: object bất biến, equals/hashCode và final"
description: "Cách viết class bất biến và record, defensive copy, hợp đồng toString/equals/hashCode, final ở biến, field, method, class, và vì sao hằng static final bị inline sang class khác, kèm bài tập class phân số."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [immutability, record, equals-hashcode, final-keyword, defensive-copy]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · **2. Bất biến, equals/hashCode, final** · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. UML, quan hệ giữa class](/posts/lap-trinh-huong-doi-tuong-phan-2) · [6. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

Một object có bị sửa được sau khi tạo hay không, hai object khi nào là "bằng nhau", và `final` thật sự khoá cái gì: ba câu hỏi này quyết định code có an toàn khi nhiều thread dùng chung, object có dùng được làm key của `HashMap` hay không, và vì sao một bug chỉ xuất hiện sau khi đổi một hằng số.

Phần này nói về object bất biến (kể cả `record`), các method `toString`/`equals`/`hashCode` mà mọi class thừa hưởng từ `Object`, và `final` ở mọi vị trí. Nên đọc [phần 1](/posts/lap-trinh-huong-doi-tuong) trước (class, constructor, `static`).

## 1. Class và object bất biến (immutable)

Object bất biến chỉ có thể tạo ra và đọc, không sửa được sau khi tạo. Công thức đầy đủ, chi tiết hơn slide:

1. Mọi field là `private final`.
2. Không có setter hay method nào thay đổi trạng thái. Thao tác "sửa" thì trả về object mới.
3. Class là `final` (hoặc constructor private), để lớp con không thể thêm trạng thái thay đổi được.
4. **Defensive copy**: field là object có thể thay đổi (`List`, `Date`, mảng) thì phải copy khi nhận vào và không trả thẳng tham chiếu ra ngoài.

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

Ví dụ `Circle` trong slide có `private double radius` và chỉ có getter. Nếu muốn bất biến hoàn toàn thì nên thêm `final` cho field và cho class.

Lợi ích: **thread-safe mà không cần khoá**, dùng làm key của `HashMap` an toàn (hash không bị đổi), dễ suy luận, cache thoải mái. Java 16+ có `record`, viết một dòng là có class bất biến kèm sẵn constructor, accessor, `equals`, `hashCode`, `toString`:

```java
public record Money(BigDecimal amount, String currency) {
    public Money {                                // compact constructor để kiểm tra dữ liệu
        if (amount.signum() < 0) throw new IllegalArgumentException("amount < 0");
    }
}
```

:::pitfall[Record chỉ bất biến nông]{level=mid}
Lưu ý: record chỉ là bất biến *nông*. Một record chứa `List` có thể thay đổi thì vẫn phải `List.copyOf` trong compact constructor.

:::

## 2. Các method của `Object`: `toString`, `equals`, `hashCode`

Mọi class đều kế thừa `java.lang.Object`, nên đều có sẵn các method này.

**`toString()`** được gọi tự động khi in object hoặc nối với chuỗi. Bản mặc định trả về dạng `Animal@1b6d3586` (tên class + hash ở hệ 16), không có ích gì. Nên override để log và debug dễ hơn, nhưng **đừng in dữ liệu nhạy cảm** (mật khẩu, token, số thẻ).

**`equals()`** mặc định so sánh địa chỉ (giống `==`). Với value object (`Money`, `Fraction`, `Email`), cần override để so sánh theo nội dung. Hợp đồng của `equals`: phản xạ, đối xứng, bắc cầu, nhất quán, và `x.equals(null) == false`.

:::pitfall[Override `equals` mà không override `hashCode` làm hỏng `HashMap` và `HashSet`]{level=junior}
**Override `equals` thì bắt buộc override `hashCode`.** Slide không nhắc tới điều này, nhưng đây là câu phỏng vấn kinh điển. Quy tắc: hai object `equals` nhau thì phải có cùng `hashCode`. Nếu vi phạm, `HashMap` và `HashSet` sẽ hoạt động sai: cho object vào rồi mà `contains` lại trả về `false`.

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

Vì sao? `HashMap` dùng `hashCode` để tìm bucket trước, rồi mới dùng `equals` để so trong bucket. Hai object bằng nhau mà hash khác nhau thì nằm ở hai bucket khác nhau và không bao giờ được so với nhau. Với JPA entity, `equals`/`hashCode` còn có thêm vấn đề riêng (id chỉ có sau khi lưu, proxy của Hibernate), sẽ nói trong bài [ORM và JPA](/posts/orm-va-jpa). Dùng `record` thì được sinh sẵn cả ba method đúng chuẩn.

:::

## 3. `final` đầy đủ

`final` nghĩa là "không thay đổi được nữa", nhưng cái gì không đổi thì tuỳ vào chỗ đặt:

| Đặt ở | Ý nghĩa | Ví dụ |
| --- | --- | --- |
| Biến cục bộ, tham số | Chỉ gán đúng một lần | `final int max = 10;` |
| Field của instance | Phải được gán đúng một lần, trước khi constructor kết thúc | `private final String id;` |
| Field `static` | Gán một lần khi khởi tạo class; `static final` là cách khai báo hằng | `static final int MAX_RETRY = 3;` |
| Method | Lớp con không override được | `public final String payslip()` |
| Class | Không ai kế thừa được | `final class String` |

`final` và `static` **không đối lập nhau** mà là hai trục độc lập: `static` trả lời "thuộc về class hay object", `final` trả lời "có gán lại được không". `static final` là tổ hợp thường gặp nhất. Việc `static` tiết kiệm bộ nhớ chỉ là hệ quả, mục đích của nó là diễn đạt "thứ này thuộc về class".

Thêm vài điểm hay bị hỏi:

- Biến cục bộ dùng trong lambda hoặc anonymous class phải là `final` hoặc **effectively final** (không bị gán lại sau khi khởi tạo), dù không ghi chữ `final`.
- Field `final` được Java Memory Model đảm bảo: thread khác thấy object đã tạo xong thì cũng thấy giá trị đúng của các field `final` (nếu `this` không bị lộ ra ngoài trong constructor). Đây là lý do object bất biến an toàn khi chia sẻ giữa các thread.
- `final` trên tham số method chủ yếu để đọc code rõ hơn; nó không ảnh hưởng gì tới người gọi, vì Java luôn truyền tham trị.

:::pitfall[`final` trên biến tham chiếu không làm object bất biến]{level=junior}
`final` chỉ khoá **tham chiếu**, không khoá **object** mà nó trỏ tới.

```java
private final List<String> tags = new ArrayList<>();

tags.add("vip");               // OK: object ArrayList vẫn sửa được
// tags = new ArrayList<>();   // lỗi biên dịch: không gán lại được tham chiếu
```

Muốn nội dung cũng không đổi thì phải dùng object bất biến: `List.copyOf(...)`, `List.of(...)` (gọi `add` sẽ ném `UnsupportedOperationException`), hoặc record có copy phòng thủ.
:::

:::til[Hằng `static final` kiểu nguyên thuỷ/String được inline sang class khác]{level=senior}
Một field `static final` kiểu nguyên thuỷ hoặc `String`, khởi tạo bằng biểu thức hằng (`static final int MAX = 10;`), là **compile-time constant**. Compiler chép thẳng giá trị `10` vào bytecode của mọi class dùng `Config.MAX`.

Hệ quả: sửa `MAX = 20` rồi chỉ build lại `Config` thì class khác **vẫn thấy 10** cho tới khi được biên dịch lại. Với thư viện dùng chung, đừng để giá trị có thể đổi ở dạng hằng public; dùng method (`static int max()`) hoặc kiểu không phải hằng (`Integer`, giá trị đọc từ config) thì giá trị được đọc lúc chạy.
:::

## Bài tập

Đề đã viết lại ngắn gọn. Code đã chạy thử trên JDK 21.

### 1. Class phân số `Fraction`

Yêu cầu: tử số và mẫu số là `private`; có constructor, method rút gọn (chia cho ƯCLN), method trả về dạng chuỗi `"a/b"`, và bốn phép cộng, trừ, nhân, chia trả về phân số mới; viết `main` để thử.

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

Các quyết định thiết kế: bất biến (mọi phép toán trả về object mới, giống `BigDecimal`); không cho mẫu số bằng 0 (invariant được giữ trong constructor); chuẩn hoá dấu; `equals` và `hashCode` so sánh trên dạng đã rút gọn, để `2/4` bằng `1/2`. Nếu tử và mẫu có thể rất lớn thì phép nhân có thể tràn `long`; khi đó dùng `Math.multiplyExact` hoặc chuyển sang `BigInteger`.

## Câu hỏi phỏng vấn

### Junior

:::interview[Field `final List<String> items` có còn thêm phần tử được không?]{level=junior}
Được. `final` chỉ cấm gán lại tham chiếu (`items = new ArrayList<>()` lỗi biên dịch), còn object `ArrayList` bên dưới vẫn sửa được. Muốn nội dung không đổi thì gán một list bất biến (`List.copyOf`, `List.of`) và không lộ list có thể sửa ra ngoài.
:::

:::interview[`==` và `equals` khác nhau thế nào?]{level=junior}
Với kiểu nguyên thuỷ, `==` so giá trị; với tham chiếu, `==` so **identity** (có phải cùng một object không). `equals` so theo nội dung nếu class override nó (`String`, `Integer`, record); bản mặc định của `Object` cũng chỉ là `==`. Vì vậy so chuỗi phải dùng `equals` (`"a" == new String("a")` là `false`), còn enum so bằng `==` được vì mỗi hằng là duy nhất. Viết `"ACTIVE".equals(status)` hoặc `Objects.equals(a, b)` để không bị NPE khi giá trị có thể là `null`.
:::

### Mid

:::interview[Vì sao override `equals` thì phải override `hashCode`?]{level=mid}
Hợp đồng yêu cầu hai object `equals` nhau thì có cùng hash. `HashMap`/`HashSet` tìm bucket theo hash trước rồi mới gọi `equals`. Hash khác nhau thì object được đặt ở bucket khác, và `contains`/`get` trả về sai dù hai object "bằng nhau".
:::

:::interview[Làm sao tạo một class bất biến? Vì sao object bất biến hữu ích?]{level=mid}
Field `private final`, không có setter, class là `final`, copy phòng thủ (defensive copy) các field có thể thay đổi khi nhận vào và khi trả ra; hoặc dùng `record` (vẫn phải copy các collection). Lợi ích: thread-safe mà không cần khoá, dùng làm key của map an toàn, dễ suy luận, cache được, chia sẻ thoải mái.
:::

:::interview[Record khác một class bất biến tự viết ở đâu? Record có bất biến hoàn toàn không?]{level=mid}
Record (Java 16) tự sinh field `private final`, constructor đầy đủ, accessor, `equals`/`hashCode`/`toString` theo mọi component; class ngầm là `final` và không khai báo thêm field instance được. Validation đặt trong compact constructor. Nhưng record chỉ bất biến nông: component là một `List` có thể sửa thì vẫn sửa được, nên phải `List.copyOf` trong compact constructor. Record không hợp làm JPA entity (cần constructor không tham số, proxy, field thay đổi được), nhưng rất hợp cho DTO, value object và key của map.
:::

### Senior

:::interview[Bạn đổi giá trị một hằng `public static final int` trong thư viện dùng chung và deploy lại thư viện, nhưng service khác vẫn dùng giá trị cũ. Vì sao?]{level=senior}
Hằng kiểu nguyên thuỷ hoặc `String` khởi tạo bằng biểu thức hằng là compile-time constant: javac chép thẳng giá trị vào bytecode của class dùng nó, không còn tham chiếu tới field. Thay jar thư viện mà không biên dịch lại service thì service vẫn mang giá trị cũ. Cách tránh: giá trị có thể đổi thì đừng để ở dạng hằng public; dùng method `static int maxRetry()`, đọc từ config, hoặc kiểu không phải hằng (`Integer.valueOf(3)`). Với hằng thật sự không bao giờ đổi (`Math.PI`, mã HTTP) thì inline là tốt.
:::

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

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
