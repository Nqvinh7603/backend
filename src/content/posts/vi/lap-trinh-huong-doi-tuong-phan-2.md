---
title: "Lập trình hướng đối tượng (phần 2): thiết kế class, UML, wrapper, BigDecimal và String"
description: "Đọc và vẽ UML class diagram, 6 quan hệ giữa các class và cách viết chúng bằng code, wrapper class, BigInteger/BigDecimal cho tiền, String và StringBuilder."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [uml-class-diagram, composition, wrapper-class, bigdecimal, stringbuilder]
---

[Phần 1](/posts/lap-trinh-huong-doi-tuong) đã nói về class, object và 4 tính chất OOP. Biết cú pháp chưa đủ: khi hệ thống có vài chục class, câu hỏi khó hơn là **các class nên quan hệ với nhau thế nào**. Ai giữ ai, ai tạo ra ai, xoá cái này thì cái kia có mất theo không. Phần này nói về cách vẽ và đọc thiết kế bằng UML, 6 kiểu quan hệ giữa class, và vài class "nền" mà backend Java dùng hằng ngày: wrapper, `BigDecimal`, `String`, `StringBuilder`.

## 1. UML class diagram

**UML** (Unified Modeling Language) là ngôn ngữ mô hình hoá chuẩn, giúp cả team nhìn chung một bản thiết kế trước khi code. Trong các loại sơ đồ UML, **class diagram** là loại dân backend dùng nhiều nhất. Nó hay xuất hiện trong design doc và trong vòng phỏng vấn thiết kế hướng đối tượng (low-level design).

Mỗi class được vẽ là một hình chữ nhật gồm 3 ngăn: tên class, các thuộc tính, các method (bao gồm cả constructor).

```mermaid
classDiagram
  class BankAccount {
    -String number
    -BigDecimal balance
    #String ownerName
    ~int branchCode
    +int MAX_DAILY_WITHDRAWALS$
    /BigDecimal availableBalance
    +BankAccount(String number, String ownerName)
    +deposit(BigDecimal amount) void
    +withdraw(BigDecimal amount) void
    +balance() BigDecimal
    +generateNumber()$ String
  }
```

| Ký hiệu | Ý nghĩa |
| --- | --- |
| `+` | public |
| `-` | private |
| `#` | protected |
| `~` | default (package-private) |
| gạch chân (Mermaid dùng `$`) | thành viên `static` |
| in nghiêng (Mermaid dùng `*`) | method abstract |
| `/` | thuộc tính **dẫn xuất**: được tính từ các giá trị khác, không lưu trực tiếp (ví dụ `availableBalance = balance − số tiền đang bị giữ`) |
| `«interface»`, `«abstract»`, `«enum»` | stereotype, ghi phía trên tên |

Cú pháp một dòng: `visibility name : Type` cho thuộc tính, `visibility name(param : Type) : ReturnType` cho method. Mermaid viết kiểu dữ liệu ở trước tên (giống Java), UML chuẩn thì viết sau dấu `:`. Cả hai cách đều được hiểu.

Lời khuyên khi dùng: sơ đồ là để **giao tiếp**, không phải để sinh code. Chỉ vẽ những class và quan hệ quan trọng cho điều đang muốn nói. Một sơ đồ 60 class không ai đọc nổi.

## 2. Sáu quan hệ giữa các class

```mermaid
classDiagram
  direction LR
  Animal <|-- Dog : kế thừa
  Comparable <|.. Money : triển khai
  Order *-- OrderLine : thành phần
  Team o-- Player : tập hợp
  Driver --> Car : liên kết
  ReportService ..> PdfRenderer : phụ thuộc
```

Xếp theo mức độ gắn kết từ mạnh nhất tới yếu nhất: kế thừa ≈ triển khai > composition > aggregation > association > dependency.

| Quan hệ | Ký hiệu UML | Câu hỏi để nhận ra | Trong code |
| --- | --- | --- | --- |
| Kế thừa (generalization) | mũi tên nét liền, đầu tam giác rỗng, chỉ vào lớp cha | "A **là một** B?" | `class A extends B` |
| Triển khai (realization) | mũi tên nét đứt, đầu tam giác rỗng, chỉ vào interface | "A **cam kết làm được** những gì B mô tả?" | `class A implements B` |
| Thành phần (composition) | hình thoi **đặc** ở phía tổng thể | "Phần **không thể sống** khi tổng thể mất?" | Tổng thể tự tạo và sở hữu phần |
| Tập hợp (aggregation) | hình thoi **rỗng** ở phía tổng thể | "Có quan hệ chứa nhưng phần **sống độc lập**?" | Phần được tạo ở ngoài rồi truyền vào |
| Liên kết (association) | đường nét liền (có thể có mũi tên chỉ chiều) | "A **biết tới** B lâu dài, nhưng chưa rõ sở hữu?" | Field tham chiếu |
| Phụ thuộc (dependency) | mũi tên nét đứt | "A chỉ **dùng tạm** B?" | Tham số, biến cục bộ, gọi static |

### 2.1. Kế thừa

`Dog` là một `Animal`, `SavingsAccount` là một `BankAccount`. Lớp con nhận lại thuộc tính và method của lớp cha (xem phần kế thừa ở [phần 1](/posts/lap-trinh-huong-doi-tuong)).

```java
abstract class BankAccount {
    protected BigDecimal balance = BigDecimal.ZERO;
    abstract BigDecimal monthlyFee();
}

class SavingsAccount extends BankAccount {
    @Override BigDecimal monthlyFee() { return BigDecimal.ZERO; }
}
```

### 2.2. Triển khai (realization)

Quan hệ giữa interface và class cài đặt nó.

```java
interface Notifier { void send(String to, String message); }

class EmailNotifier implements Notifier {
    @Override public void send(String to, String message) { /* gọi SMTP */ }
}
```

### 2.3. Thành phần (composition): "sống cùng, chết cùng"

Tổng thể **sở hữu** phần. Phần được tạo ra bên trong tổng thể, không bị chia sẻ cho object khác, và không có ý nghĩa khi tổng thể mất đi. Ví dụ: `Order` và `OrderLine`. Xoá đơn hàng thì các dòng của đơn cũng mất. Một dòng hàng không thể nằm ở hai đơn.

```java
public class Order {
    private final List<OrderLine> lines = new ArrayList<>();   // do Order tự tạo và quản lý

    public void addItem(String sku, int qty, BigDecimal unitPrice) {
        lines.add(new OrderLine(sku, qty, unitPrice));          // phần được tạo BÊN TRONG tổng thể
    }

    public List<OrderLine> lines() { return List.copyOf(lines); }   // không lộ list gốc ra ngoài

    public BigDecimal total() {
        return lines.stream().map(OrderLine::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}

record OrderLine(String sku, int qty, BigDecimal unitPrice) {
    BigDecimal subtotal() { return unitPrice.multiply(BigDecimal.valueOf(qty)); }
}
```

:::pitfall[Trong composition, tổng thể tạo ra phần, không phải class thành phần]{level=mid}
Với composition (ví dụ `Order` sở hữu các `OrderLine`), **slide ghi chỗ này bị nhầm:** "các thuộc tính đó phải được khởi tạo bên trong class *thành phần*". Đúng ra phải là bên trong class **tổng thể**: tổng thể tạo ra phần (`lines.add(new OrderLine(...))` nằm trong `Order`) và kiểm soát vòng đời của nó.
:::

Trong JPA, composition tương ứng với `@OneToMany(cascade = ALL, orphanRemoval = true)` hoặc `@Embedded`. Trong Domain-Driven Design, đây chính là **aggregate**: `Order` là aggregate root, mọi thay đổi đối với `OrderLine` đều phải đi qua `Order` để giữ invariant (ví dụ tổng tiền không vượt hạn mức).

### 2.4. Tập hợp (aggregation): "có nhau nhưng không phụ thuộc"

Tổng thể chứa phần nhưng **không sở hữu vòng đời** của nó. Phần được tạo ở bên ngoài rồi truyền vào, và có thể thuộc về nhiều tổng thể. Ví dụ: `Team` và `Player`. Đội giải thể thì cầu thủ vẫn còn, và có thể chuyển sang đội khác.

```java
public class Team {
    private final String name;
    private final List<Player> players = new ArrayList<>();

    public Team(String name) { this.name = name; }

    public void add(Player player) {                // phần được tạo BÊN NGOÀI rồi truyền vào
        players.add(Objects.requireNonNull(player));
    }
}

Player messi = new Player("Messi");
Team miami = new Team("Inter Miami");
miami.add(messi);   // messi vẫn tồn tại độc lập với miami
```

:::tradeoff[Aggregation hay association: quyết định theo ai sở hữu vòng đời]{level=mid}
Aggregation là tổng thể chứa phần nhưng phần sống độc lập (`Team` và các `Player`); association chỉ là hai class biết nhau lâu dài. Thực tế ranh giới giữa aggregation và association khá mờ, và nhiều người vẽ chúng giống nhau. Điều quan trọng không nằm ở ký hiệu mà ở câu hỏi **ai chịu trách nhiệm tạo và huỷ object**. Câu hỏi đó quyết định cascade delete ở database và cách viết code.
:::

### 2.5. Liên kết (association)

Hai class **biết nhau** một cách lâu dài (thường qua field), nhưng chưa nói rõ có sở hữu hay không. Ví dụ `Driver` có tham chiếu tới `Car` đang lái, `Student` liên kết với `Course`. Association có thể có **chiều** (một chiều hoặc hai chiều) và **bội số** (multiplicity): `1`, `0..1`, `*`, `1..*`.

```mermaid
classDiagram
  Student "*" -- "*" Course : đăng ký
  Customer "1" --> "0..*" Order : đặt
```

Slide khuyên: association là quan hệ dùng ở **giai đoạn phân tích**, khi chưa rõ bản chất quan hệ. Sang giai đoạn thiết kế thì phải làm rõ nó là composition, aggregation hay chỉ là dependency. Đây là lời khuyên đúng.

:::pitfall[Association hai chiều gây lệch đồng bộ, vòng lặp JSON và N+1 query]{level=mid}
Lưu ý cho backend về association: association hai chiều (`Customer.orders` và `Order.customer`) tốn công giữ hai phía đồng bộ, dễ gây vòng lặp vô hạn khi serialize JSON và N+1 query với JPA. Nếu không thật sự cần thì nên để một chiều.
:::

### 2.6. Phụ thuộc (dependency)

A **dùng** B một cách tạm thời: B là tham số của method, là biến cục bộ, là kiểu trả về, hoặc A gọi một method static của B. A không giữ B lâu dài.

```java
public class ReportService {
    public byte[] export(Report report, PdfRenderer renderer) {   // PdfRenderer chỉ là tham số
        return renderer.render(report);
    }
}
```

:::pitfall[A phụ thuộc B khi thay đổi ở B có thể buộc A thay đổi]{level=mid}
Quan hệ phụ thuộc (A chỉ dùng B tạm thời, qua tham số hay biến cục bộ) hay bị giải thích sai. Slide có hai chỗ nhầm: đặt tiêu đề là "mối quan hệ *liên kết* (dependencies)", trong khi đây là quan hệ *phụ thuộc*; và viết "thay đổi class A ảnh hưởng tới class B thì A phụ thuộc B", tức là bị ngược chiều. Đúng là: **A phụ thuộc B khi thay đổi ở B có thể buộc A phải thay đổi theo.** Mũi tên nét đứt đi từ A (bên dùng) tới B (bên được dùng).
:::

Liên hệ với thực tế: Spring constructor injection biến dependency thành một field (về hình thức là association), nhưng kiểu của field là **interface**. Đây là Dependency Inversion Principle: cả hai bên cùng phụ thuộc vào abstraction. Xem thêm ở bài [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

### Composition hơn inheritance: ví dụ cụ thể

:::tradeoff[Composition thay cho inheritance]{level=mid}
```java
// Kế thừa: InstrumentedList bị trói vào chi tiết cài đặt của ArrayList
class InstrumentedList<E> extends ArrayList<E> { ... }

// Composition: bọc một List bất kỳ, chỉ phụ thuộc vào API public của interface
final class CountingList<E> {
    private final List<E> delegate;
    private int added;
    CountingList(List<E> delegate) { this.delegate = delegate; }
    void add(E e) { delegate.add(e); added++; }
    int added() { return added; }
}
```

Composition cho phép thay đổi hành vi lúc chạy (truyền vào một `List` khác), test dễ hơn, và không bị lộ ra những method không mong muốn của lớp cha. Đây là nền của các pattern Decorator, Strategy, Adapter.
:::

## 3. Wrapper class

Kiểu nguyên thuỷ không phải object, nên không dùng được ở những chỗ cần object: generics (`List<int>` không hợp lệ), giá trị `null`, các method tiện ích. Mỗi kiểu nguyên thuỷ có một **wrapper class** tương ứng:

| Primitive | Wrapper | | Primitive | Wrapper |
| --- | --- | --- | --- | --- |
| `byte` | `Byte` | | `float` | `Float` |
| `short` | `Short` | | `double` | `Double` |
| `int` | `Integer` | | `char` | `Character` |
| `long` | `Long` | | `boolean` | `Boolean` |

- Wrapper là class **bất biến** và `final`.
- **Autoboxing / unboxing:** compiler tự chuyển đổi `int ↔ Integer`. `Integer c = a + b;` chạy được vì `a` và `b` được unbox thành `int`, cộng lại, rồi kết quả được box ngược thành `Integer`.

```java
Integer a = 1, b = 2;
Integer c = a + b;                       // unbox, cộng, rồi box: Integer.valueOf(a.intValue() + b.intValue())

int parsed = Integer.parseInt("42");     // String -> int
Integer boxed = Integer.valueOf("42");   // String -> Integer (có dùng cache)
String bin = Integer.toBinaryString(10); // "1010"
int max = Integer.MAX_VALUE;             // 2147483647
Character.isDigit('7');                  // true
Boolean.parseBoolean("TRUE");            // true (không phân biệt hoa thường)
Double.compare(0.1 + 0.2, 0.3);          // 1
```

Ba cái bẫy production:

:::pitfall[Wrapper: `==`, unbox `null` và chi phí boxing gây lỗi production]{level=mid}
1. **`==` trên wrapper (`Integer`, `Long`...):** `Integer.valueOf` cache các giá trị từ -128 tới 127. `Integer x = 127, y = 127; x == y` cho ra `true`, nhưng với 128 thì cho ra `false`. Luôn dùng `equals`.
2. **Unbox `null` sẽ ném `NullPointerException`:** `Integer count = map.get("x"); int c = count;` sẽ nổ nếu key không có trong map. Kiểu trả về `Integer` từ JPA hay JSON có thể là `null`.
3. **Chi phí:** `Long sum = 0L; for (...) sum += i;` tạo ra hàng triệu object `Long`. Trong vòng lặp nóng hãy dùng primitive, dùng `IntStream`, hoặc dùng thư viện collection cho primitive.
:::

:::pitfall[`list.remove(1)` trên `List<Integer>` xoá theo vị trí, không theo giá trị]{level=junior}
Bẫy overload khi có autoboxing: với `List<Integer>`, `list.remove(1)` xoá phần tử ở **vị trí** 1, còn `list.remove(Integer.valueOf(1))` xoá **giá trị** 1.
:::

## 4. BigInteger và BigDecimal

`long` chỉ tới khoảng 9,2 × 10¹⁸, còn `double` thì không chính xác. Khi cần số nguyên cực lớn hoặc số thập phân chính xác tuyệt đối, ta dùng:

- **`BigInteger`**: số nguyên có độ lớn tuỳ ý (về lý thuyết bị giới hạn bởi bộ nhớ). Dùng cho mật mã (RSA), giai thừa lớn, ID cực lớn.
- **`BigDecimal`**: số thập phân chính xác, gồm một `BigInteger` (unscaled value) và một `scale` (số chữ số sau dấu phẩy). Đây là **chuẩn để tính tiền**.

Cả hai đều bất biến, và phép tính dùng method (`add`, `subtract`, `multiply`, `divide`, `remainder`/`mod`, `pow`) thay vì toán tử.

```java
BigInteger big = BigInteger.TWO.pow(100);                 // 1267650600228229401496703205376
BigInteger r = new BigInteger("123456789123456789").mod(BigInteger.valueOf(97));

BigDecimal price = new BigDecimal("19.99");               // tạo từ String
BigDecimal qty = BigDecimal.valueOf(3);
BigDecimal total = price.multiply(qty);                    // 59.97
total = total.add(new BigDecimal("0.03"));                 // 60.00 (phải gán lại vì bất biến)
```

Những bẫy của `BigDecimal` mà phỏng vấn senior hay hỏi:

:::pitfall[`BigDecimal`: constructor `double`, `equals` và `compareTo`, chia không có scale]{level=senior}
```java
new BigDecimal(0.1);          // 0.1000000000000000055511151231257827021181583404541015625  (SAI)
new BigDecimal("0.1");        // 0.1  (đúng)
BigDecimal.valueOf(0.1);      // 0.1  (đúng: đi qua Double.toString)

new BigDecimal("2.0").equals(new BigDecimal("2.00"));          // false: equals so sánh cả scale
new BigDecimal("2.0").compareTo(new BigDecimal("2.00")) == 0;  // true: so sánh giá trị thì dùng compareTo

BigDecimal.ONE.divide(new BigDecimal("3"));                    // ArithmeticException: số thập phân vô hạn
BigDecimal.ONE.divide(new BigDecimal("3"), 4, RoundingMode.HALF_UP);   // 0.3333
```

- Luôn tạo từ `String` hoặc dùng `valueOf`, **không dùng constructor nhận `double`**.
- Phép chia luôn phải chỉ rõ scale và `RoundingMode` (hoặc một `MathContext`).
- So sánh giá trị bằng `compareTo`. Hệ quả: `BigDecimal` làm key của `HashMap`/`HashSet` có thể gây bất ngờ, vì `2.0` và `2.00` bị coi là hai key khác nhau. Có thể gọi `stripTrailingZeros()` trước.
:::

:::tradeoff[Tiền: `HALF_UP` hay `HALF_EVEN`, `BigDecimal` hay `long` theo đơn vị nhỏ nhất]{level=senior}
- Quy ước làm tròn tiền phải theo nghiệp vụ: `HALF_UP` là cách làm tròn thông thường, `HALF_EVEN` (làm tròn kiểu ngân hàng) giảm sai lệch tích luỹ khi tổng hợp nhiều số. Cột DB tương ứng là `NUMERIC(19, 4)` hoặc tương tự, **không dùng `FLOAT`**.
- Lưu tiền bằng `BigDecimal` thì chính xác nhưng chậm và dài dòng. Một cách khác là lưu tiền bằng `long` theo đơn vị nhỏ nhất (cent, đồng): nhanh hơn, nhưng phải tự quản lý chuyện làm tròn và đơn vị tiền tệ.
:::

## 5. String, StringBuilder (và StringBuffer)

**`String` bất biến.** Mọi method "sửa" chuỗi (`concat`, `replace`, `toUpperCase`, `substring`...) đều trả về **chuỗi mới**, chuỗi cũ giữ nguyên. Lý do thiết kế như vậy:

- **String pool:** các literal giống nhau dùng chung một object, nhờ vậy tiết kiệm bộ nhớ. Việc chia sẻ này chỉ an toàn khi chuỗi không bị sửa được.
- **Bảo mật:** đường dẫn file, URL, tên class được truyền đi rồi thì không ai sửa được nữa.
- **Thread-safe** và **cache được hash**, nên chuỗi là loại key rất tốt cho `HashMap`.

```java
String s1 = "hi";
String s2 = "hi";                 // cùng object trong pool với s1
String s3 = new String("hi");     // object mới trên heap
s1 == s2;          // true
s1 == s3;          // false
s1.equals(s3);     // true: luôn dùng equals để so sánh chuỗi
s1 == s3.intern(); // true: intern() trả về bản trong pool
```

**`StringBuilder`** là chuỗi **có thể thay đổi**: các method `append`, `insert`, `delete`, `reverse`, `setCharAt` sửa trực tiếp trên một mảng ký tự bên trong, và mảng này tự nới khi đầy.

```java
StringBuilder sb = new StringBuilder("abc");
sb.reverse().insert(0, '>').append(42);   // ">cba42": các method trả về chính sb nên gọi nối tiếp được
String result = sb.toString();
```

:::tradeoff[`String`, `StringBuilder` hay `StringBuffer`]{level=mid}
| | `String` | `StringBuilder` | `StringBuffer` |
| --- | --- | --- | --- |
| Thay đổi được | Không | Có | Có |
| Thread-safe | Có (vì bất biến) | Không | Có (các method `synchronized`) |
| Dùng khi | Hầu hết mọi trường hợp | Ghép chuỗi trong vòng lặp | Code cũ; hiếm khi cần tới |

**Khi nào cần `StringBuilder`?** Nối chuỗi bằng `+` trong một biểu thức đơn lẻ thì không sao: compiler đã tối ưu (từ Java 9 dùng `invokedynamic` với `StringConcatFactory`). Nhưng nối chuỗi trong **vòng lặp** thì mỗi vòng tạo ra một `String` mới và copy lại toàn bộ nội dung cũ, nên độ phức tạp là O(n²):

```java
String csv = "";
for (String id : ids) csv += id + ",";         // O(n²): tạo n chuỗi trung gian

StringBuilder sb = new StringBuilder(ids.size() * 8);
for (String id : ids) sb.append(id).append(','); // O(n)

String joined = String.join(",", ids);           // gọn nhất cho trường hợp này
```
:::

:::til[Compact strings (Java 9) và string pool nằm trên heap]{level=mid}
Một vài chi tiết bên trong của `String`: từ Java 9, *compact strings* lưu chuỗi chỉ gồm ký tự Latin-1 bằng 1 byte cho mỗi ký tự thay vì 2 byte, giúp giảm bộ nhớ heap đáng kể. String pool nằm trên heap (từ Java 7), nên được GC dọn như object bình thường. Các method nên biết: `isBlank`, `strip`, `repeat`, `lines` (Java 11), text block `"""` (Java 15), `formatted` (Java 15).
:::

## Bài tập

Code đã chạy thử trên JDK 21.

### 1. Vẽ UML class diagram cho class phân số ở buổi trước

Class `Fraction` (lời giải đầy đủ ở [phần 1](/posts/lap-trinh-huong-doi-tuong)) có tử số và mẫu số `private`, có constructor, method rút gọn, method chuyển sang chuỗi, và 4 phép toán trả về phân số mới.

```mermaid
classDiagram
  class Fraction {
    <<final>>
    -long numerator
    -long denominator
    +Fraction(long numerator, long denominator)
    +reduce() Fraction
    +add(Fraction other) Fraction
    +subtract(Fraction other) Fraction
    +multiply(Fraction other) Fraction
    +divide(Fraction other) Fraction
    +toString() String
    +equals(Object o) boolean
    +hashCode() int
    -gcd(long a, long b)$ long
  }
  class Object
  Object <|-- Fraction
  Fraction ..> ArithmeticException : ném khi mẫu số = 0
```

Cách đọc sơ đồ: hai field là `-` (private) để bảo vệ invariant mẫu số khác 0; `gcd` là `private static` (có dấu `$`, tương ứng gạch chân trong UML chuẩn) vì không phụ thuộc vào trạng thái của object; các phép toán nhận vào và trả về `Fraction` vì class bất biến; `toString`, `equals`, `hashCode` override lại method của `Object`; `Fraction` phụ thuộc vào `ArithmeticException` (nét đứt), vì chỉ dùng nó tạm thời khi ném lỗi.

### 2. Viết code minh hoạ các quan hệ trong class diagram

Một ví dụ nhỏ về thương mại điện tử gom đủ 6 quan hệ:

```java
// Triển khai
interface PaymentMethod { boolean pay(BigDecimal amount); }
class CardPayment implements PaymentMethod {
    @Override public boolean pay(BigDecimal amount) { return amount.signum() > 0; }
}

// Kế thừa
abstract class User {
    protected final String id;
    User(String id) { this.id = id; }
}
class Customer extends User {
    private final List<Order> orders = new ArrayList<>();          // Liên kết 1 - * với Order
    Customer(String id) { super(id); }
    Order placeOrder() { Order o = new Order(this); orders.add(o); return o; }
}

// Thành phần: Order tạo ra và sở hữu OrderLine
class Order {
    private final Customer customer;                                // Liên kết ngược về Customer
    private final List<OrderLine> lines = new ArrayList<>();
    Order(Customer customer) { this.customer = customer; }
    void addLine(Product product, int qty) { lines.add(new OrderLine(product, qty)); }
    BigDecimal total() {
        return lines.stream().map(OrderLine::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
    // Phụ thuộc: PaymentMethod chỉ là tham số
    boolean checkout(PaymentMethod method) { return method.pay(total()); }
}

record OrderLine(Product product, int qty) {
    BigDecimal subtotal() { return product.price().multiply(BigDecimal.valueOf(qty)); }
}

// Tập hợp: Product tồn tại độc lập, Category chỉ gom chúng lại
record Product(String sku, BigDecimal price) { }
class Category {
    private final List<Product> products = new ArrayList<>();
    void add(Product p) { products.add(p); }                        // Product được tạo ở bên ngoài
}

// Chạy thử
Product book = new Product("BOOK-1", new BigDecimal("120000"));
Category books = new Category();
books.add(book);
Customer c = new Customer("C1");
Order order = c.placeOrder();
order.addLine(book, 2);
System.out.println(order.total() + " " + order.checkout(new CardPayment()));   // 240000 true
```

Xoá `Order` thì các `OrderLine` mất theo (composition). Xoá `Category` thì `Product` vẫn còn (aggregation). `Order` chỉ dùng `PaymentMethod` trong lúc `checkout` (dependency).

### 3. Viết code dùng các method của wrapper, String, StringBuilder, BigInteger, BigDecimal

```java
// Wrapper
int n = Integer.parseInt("2024");
Integer cached1 = 100, cached2 = 100;
System.out.println(cached1 == cached2);                    // true (nằm trong cache)
System.out.println(Integer.valueOf(1000).equals(1000));    // true
System.out.println(Integer.toHexString(255) + " " + Long.MAX_VALUE + " " + Character.toUpperCase('a'));
System.out.println(Integer.compare(3, 7) + " " + Integer.sum(3, 7) + " " + Integer.bitCount(7));

// String
String s = "  Backend Java  ";
System.out.println(s.strip().toLowerCase().replace("java", "Spring"));   // "backend Spring"
System.out.println("a,b,,c".split(",").length);           // 4
System.out.println("ha".repeat(3) + " " + "abc".contains("b") + " " + "abc".indexOf('c'));
System.out.println(String.join("-", List.of("2026", "11", "17")));       // 2026-11-17
System.out.println("Xin chào %s, bạn %d tuổi".formatted("Vinh", 28));

// StringBuilder
StringBuilder sb = new StringBuilder();
for (int i = 1; i <= 5; i++) sb.append(i).append(i < 5 ? "," : "");
sb.insert(0, '[').append(']');
System.out.println(sb + " " + sb.length() + " " + sb.reverse());         // [1,2,3,4,5] 11 ]5,4,3,2,1[

// BigInteger: 30! vượt xa long
BigInteger fact = BigInteger.ONE;
for (int i = 2; i <= 30; i++) fact = fact.multiply(BigInteger.valueOf(i));
System.out.println(fact + " " + fact.bitLength() + " bits " + BigInteger.valueOf(97).isProbablePrime(20));

// BigDecimal: tính tiền
BigDecimal price = new BigDecimal("199000");
BigDecimal vat = price.multiply(new BigDecimal("0.08")).setScale(0, RoundingMode.HALF_UP);
BigDecimal perPerson = price.add(vat).divide(BigDecimal.valueOf(3), 0, RoundingMode.HALF_EVEN);
System.out.println(vat + " " + price.add(vat) + " " + perPerson);        // 15920 214920 71640
System.out.println(new BigDecimal("1.10").stripTrailingZeros().toPlainString());   // 1.1
```

## Câu hỏi phỏng vấn

### Junior

:::interview[Các ký hiệu +, -, #, ~ trong UML class diagram nghĩa là gì?]{level=junior}
Lần lượt là public, private, protected, package-private. Thành viên static được gạch chân, method abstract viết nghiêng, `/` đánh dấu thuộc tính dẫn xuất (tính từ dữ liệu khác).
:::

:::interview[Wrapper class là gì? Autoboxing là gì?]{level=junior}
Wrapper là class bọc một giá trị primitive (`Integer` bọc `int`...) để dùng được ở những chỗ cần object, như generics hay giá trị `null`. Autoboxing/unboxing là compiler tự chuyển đổi qua lại giữa primitive và wrapper, bên dưới là các lời gọi `valueOf()` và `intValue()`.
:::

:::interview[Vì sao String bất biến?]{level=junior}
Để dùng chung được trong string pool, để an toàn khi làm tham số nhạy cảm (đường dẫn, URL, tên class), để thread-safe, và để cache được hash, nhờ vậy chuỗi là key tốt cho `HashMap`.
:::

### Mid

:::interview[Composition và aggregation khác nhau thế nào? Biểu hiện trong code ra sao?]{level=mid}
Composition: tổng thể sở hữu và tạo ra phần, phần mất theo khi tổng thể mất (`Order` và `OrderLine`). Aggregation: phần được tạo ở ngoài rồi truyền vào, sống độc lập và có thể được chia sẻ (`Team` và `Player`). Trong code, điểm khác nằm ở chỗ ai gọi `new` và ai chịu trách nhiệm vòng đời. Ở database, điều này thể hiện qua cascade delete và orphan removal.
:::

:::interview[String, StringBuilder và StringBuffer khác nhau thế nào? Khi nào dùng cái nào?]{level=mid}
`String` bất biến. `StringBuilder` thay đổi được nhưng không thread-safe, nhanh. `StringBuffer` thay đổi được và thread-safe nhờ `synchronized`, nên chậm hơn và hiếm khi cần. Ghép chuỗi trong vòng lặp thì dùng `StringBuilder` (hoặc `String.join`, `Collectors.joining`). Nối trong một biểu thức đơn lẻ thì dùng `+` vì compiler đã tối ưu.
:::

:::interview[`Integer a = 1000, b = 1000; a == b` cho kết quả gì? Còn `int c = mapOfInteger.get("missing");` thì sao?]{level=mid}
Câu đầu cho `false`, vì 1000 nằm ngoài cache -128 tới 127 nên là hai object khác nhau. Câu sau ném `NullPointerException`, vì unbox giá trị `null`.
:::

:::interview[Vì sao không dùng `double` để tính tiền? Dùng `BigDecimal` thế nào cho đúng?]{level=mid}
`double` là số nhị phân, không biểu diễn chính xác được 0,1, nên sai số tích luỹ dần. Với `BigDecimal`: tạo từ `String` hoặc `valueOf`, phép chia phải chỉ rõ scale và `RoundingMode`, so sánh bằng `compareTo` (vì `equals` so cả scale), thống nhất quy tắc làm tròn với nghiệp vụ, và cột DB dùng kiểu `NUMERIC`/`DECIMAL`.
:::

### Senior

:::interview[Bạn quyết định một quan hệ là composition hay aggregation dựa trên tiêu chí gì, và nó ảnh hưởng gì tới thiết kế persistence?]{level=senior}
Tiêu chí: vòng đời và ranh giới nhất quán (consistency boundary). Nếu phần chỉ có nghĩa bên trong tổng thể và mọi invariant phải được kiểm tra cùng nhau, thì đó là composition, tương ứng với aggregate trong DDD: lưu và xoá cùng nhau, cascade, chỉ sửa được qua aggregate root, nằm trong một transaction. Nếu phần sống độc lập và được nhiều nơi tham chiếu, thì nên tham chiếu bằng ID thay vì giữ object, không cascade, để tránh aggregate phình to và tránh khoá trên quá nhiều bản ghi.
:::

:::interview[`BigDecimal` dùng làm key trong HashMap hoặc HashSet có vấn đề gì?]{level=senior}
`equals`/`hashCode` tính cả scale, nên `2.0` và `2.00` là hai key khác nhau, trong khi `compareTo` lại coi chúng bằng nhau. `TreeMap` dùng `compareTo` nên gộp chúng làm một; `HashMap` thì không. Cách xử lý: chuẩn hoá bằng `stripTrailingZeros()` hoặc `setScale` cố định trước khi dùng làm key, hoặc dùng `TreeMap`.
:::

:::interview[Bạn nối chuỗi để build một file CSV vài triệu dòng. Có những lưu ý gì về hiệu năng và bộ nhớ?]{level=senior}
Không dùng `+=` trong vòng lặp (O(n²)). Ngay cả `StringBuilder` cho cả file cũng có thể giữ hàng trăm MB trên heap. Tốt hơn là stream thẳng ra `BufferedWriter` hoặc thẳng vào response output stream, ghi từng dòng; đặt sẵn capacity hợp lý cho `StringBuilder` của từng dòng; chú ý escape ký tự đặc biệt của CSV và chỉ rõ UTF-8. Nếu export qua HTTP thì dùng streaming response để không chặn bộ nhớ và không bị timeout.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| class diagram | /ˈdaɪəɡræm/ | sơ đồ lớp | "I sketched a class diagram before writing the payment module." |
| visibility | /ˌvɪzəˈbɪləti/ | phạm vi truy cập (trong UML) | "The minus sign marks private visibility." |
| derived attribute | /dɪˈraɪvd/ | thuộc tính dẫn xuất | "Total price is a derived attribute, so we don't store it." |
| generalization | /ˌdʒenrələˈzeɪʃn/ | tổng quát hoá (kế thừa) | "Generalization is drawn with a hollow triangle." |
| realization | /ˌriːələˈzeɪʃn/ | triển khai interface | "EmailNotifier realizes the Notifier interface." |
| composition | /ˌkɑːmpəˈzɪʃn/ | quan hệ thành phần | "Order lines are in a composition with the order; they share its lifecycle." |
| aggregation | /ˌæɡrɪˈɡeɪʃn/ | quan hệ tập hợp | "A team aggregates players, but players can exist on their own." |
| association | /əˌsoʊsiˈeɪʃn/ | quan hệ liên kết | "Customer has a one-to-many association with Order." |
| dependency | /dɪˈpendənsi/ | quan hệ phụ thuộc | "The service has a dependency on the renderer only through a method parameter." |
| multiplicity | /ˌmʌltɪˈplɪsəti/ | bội số của quan hệ | "The multiplicity on that side is zero or more." |
| lifecycle | /ˈlaɪfsaɪkl/ | vòng đời | "Whoever creates the object owns its lifecycle." |
| aggregate root | /ˈæɡrɪɡət ruːt/ | gốc của aggregate (DDD) | "All changes to order lines go through the aggregate root." |
| boxing / unboxing | /ˈbɑːksɪŋ/ | đóng gói / mở gói primitive | "Unboxing a null Integer throws a NullPointerException." |
| arbitrary precision | /ˈɑːrbɪtreri prɪˈsɪʒn/ | độ chính xác tuỳ ý | "BigDecimal gives arbitrary precision for monetary values." |
| rounding mode | /ˈraʊndɪŋ moʊd/ | chế độ làm tròn | "We use HALF_EVEN as the rounding mode for aggregated reports." |
| string pool | /strɪŋ puːl/ | vùng chứa chuỗi dùng chung | "String literals are interned in the string pool." |
| mutable | /ˈmjuːtəbl/ | thay đổi được | "StringBuilder is mutable and not thread-safe." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
