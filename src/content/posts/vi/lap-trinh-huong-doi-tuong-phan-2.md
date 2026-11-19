---
title: "Lập trình hướng đối tượng: UML class diagram và 6 quan hệ giữa các class"
description: "Đọc và vẽ UML class diagram, 6 quan hệ giữa các class (kế thừa, triển khai, composition, aggregation, association, dependency) và cách viết chúng bằng code."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [uml-class-diagram, composition, aggregation, dependency, generalization]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · **5. UML, quan hệ giữa class** · [6. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

Biết cú pháp [class và object](/posts/lap-trinh-huong-doi-tuong), [bất biến và `equals`/`hashCode`](/posts/bat-bien-equals-hashcode-va-final), [kế thừa](/posts/ke-thua-dong-goi-va-da-hinh) hay [interface](/posts/abstract-class-va-interface) chưa đủ: khi có vài chục class, câu hỏi khó là **các class quan hệ với nhau thế nào** (ai giữ ai, ai tạo ai, xoá cái này cái kia có mất theo không). Bài này giúp bạn đọc và vẽ UML class diagram, nhận ra 6 quan hệ giữa class và viết chúng bằng code. Các class "nền" (wrapper, `BigInteger`/`BigDecimal`, `String`, `StringBuilder`) nằm ở [phần 6](/posts/wrapper-bigdecimal-va-string).

:::summary
- Class diagram: hộp 3 ngăn (tên, thuộc tính, method); `+` public, `-` private, `#` protected, `~` package-private, gạch chân = static.
- 6 quan hệ, từ gắn chặt tới lỏng: kế thừa ≈ triển khai > composition > aggregation > association > dependency.
- Composition (thoi đặc): tổng thể **tự tạo** phần, phần chết theo. Aggregation (thoi rỗng): phần tạo ở ngoài rồi truyền vào, sống độc lập.
- Phân biệt bằng câu hỏi **ai gọi `new` và ai chịu trách nhiệm vòng đời**; câu trả lời quyết định cascade delete ở database.
- Association = giữ tham chiếu lâu dài (field). Dependency = dùng tạm (tham số, biến cục bộ, gọi static).
- Bẫy số 1: class có setter public nhận phần từ ngoài là aggregation, không phải composition.

**Hình dung:** composition như phòng trong một ngôi nhà (phá nhà thì mất phòng); aggregation như đồ nội thất (dọn nhà thì mang đi được).
:::

::::sheet
### Đọc một class diagram
Mỗi class là một **hộp 3 ngăn**: tên, thuộc tính, method. Sơ đồ dùng để **giao tiếp** thiết kế, chỉ vẽ class quan trọng cho điều cần nói.

| Ký hiệu | Ý nghĩa |
| --- | --- |
| `+` / `-` | public / private |
| `#` / `~` | protected / package-private |
| Gạch chân | Thành viên `static` |
| `/` | Thuộc tính dẫn xuất, không lưu |

### Sáu quan hệ, chặt tới lỏng
Mỗi quan hệ nhận ra bằng **một câu hỏi** và có một dạng code riêng. Càng xuống dưới, hai class càng ít ràng buộc nhau.

```mermaid
flowchart TD
  A["Kế thừa: A là một B, extends"] --> B["Triển khai: implements interface"]
  B --> C["Composition: thoi đặc, sống chết cùng"]
  C --> D["Aggregation: thoi rỗng, sống độc lập"]
  D --> E["Association: field, biết nhau lâu dài"]
  E --> F["Dependency: dùng tạm, nét đứt"]
```

### Composition: sống cùng, chết cùng
Tổng thể **tự tạo** phần và không chia sẻ nó. Xoá `Order` thì các `OrderLine` mất theo; một dòng không nằm ở hai đơn.

```java
public class Order {
  private final List<OrderLine> lines =
      new ArrayList<>();
  public void addItem(String sku, int qty,
      BigDecimal price) {
    lines.add(new OrderLine(sku, qty, price));
  }
  public List<OrderLine> lines() {
    return List.copyOf(lines); }
}
```

### Composition hay aggregation
Hỏi: **ai gọi `new` và ai chịu vòng đời?** Câu trả lời quyết định cascade delete ở database.

- Composition: tổng thể tự `new`, không lộ setter
- Aggregation: phần tạo ở ngoài rồi truyền vào (`Team`, `Player`)
- Có `setHead(Head)` public là aggregation
- JPA: composition là `cascade = ALL, orphanRemoval = true`

### Association và dependency
**Association** là giữ tham chiếu lâu dài (field). **Dependency** là dùng tạm: tham số, biến cục bộ, gọi static. A phụ thuộc B khi B đổi có thể buộc A đổi.

```java
class Driver {
  private Car car;            // association
}
class ReportService {
  byte[] export(Report r,
      PdfRenderer renderer) { // dependency
    return renderer.render(r);
  }
}
```

### Composition hơn inheritance
Bọc một object và uỷ quyền cho nó thay vì kế thừa class cụ thể. Đây là nền của **Decorator, Strategy, Adapter**.

| | Kế thừa | Composition |
| --- | --- | --- |
| Phụ thuộc vào | Chi tiết cài đặt lớp cha | API public của interface |
| Đổi hành vi lúc chạy | Không | Truyền object khác |
| Lộ method lớp cha | Có | Không |

### Ghi nhớ
- Mũi tên kế thừa: nét liền, tam giác rỗng chỉ vào cha.
- Triển khai: nét đứt, tam giác rỗng chỉ vào interface.
- Association hai chiều chỉ khi thật cần.
- Dùng association lúc phân tích, làm rõ lúc thiết kế.
### Điểm phỏng vấn
- Composition khác aggregation? → Composition tự tạo phần, phần chết theo; aggregation nhận từ ngoài.
- `Car` có `setEngine` public? → Aggregation, vì phần tạo ở ngoài, tráo được.
- Association khác dependency? → Association là field; dependency là tham số, biến cục bộ.
### Lỗi thường gặp
- Nói composition "khởi tạo trong class thành phần"; đúng là trong class tổng thể.
- Association hai chiều không cần thiết: vòng lặp JSON, N+1 query.
- Vẽ sơ đồ 60 class, không ai đọc nổi.
::::

## 1. UML class diagram

**Ý chính:** UML class diagram vẽ mỗi class thành một hộp 3 ngăn (tên, thuộc tính, method) cùng ký hiệu phạm vi truy cập. Nó dùng để **giao tiếp** thiết kế, không phải để sinh code.

**UML** (Unified Modeling Language) là ngôn ngữ mô hình hoá chuẩn để cả team nhìn chung một bản thiết kế trước khi code. Class diagram là loại sơ đồ UML dân backend dùng nhiều nhất: trong design doc và trong vòng phỏng vấn thiết kế hướng đối tượng (low-level design).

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
| `/` | thuộc tính **dẫn xuất**: tính từ giá trị khác, không lưu (ví dụ `availableBalance = balance − số tiền đang bị giữ`) |
| `«interface»`, `«abstract»`, `«enum»` | stereotype (nhãn loại), ghi trên tên |

- Cú pháp: `visibility name : Type` cho thuộc tính, `visibility name(param : Type) : ReturnType` cho method. Mermaid viết kiểu trước tên (giống Java); cả hai cách đều được hiểu.
- Chỉ vẽ class và quan hệ quan trọng cho điều đang muốn nói. Sơ đồ 60 class không ai đọc nổi.

## 2. Sáu quan hệ giữa các class

**Ý chính:** có 6 quan hệ, xếp từ gắn chặt tới lỏng: kế thừa ≈ triển khai > composition > aggregation > association > dependency. Mỗi quan hệ nhận ra bằng một câu hỏi và có một dạng code riêng.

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

| Quan hệ | Ký hiệu UML | Câu hỏi để nhận ra | Trong code |
| --- | --- | --- | --- |
| Kế thừa (generalization) | nét liền, tam giác rỗng chỉ vào lớp cha | "A **là một** B?" | `class A extends B` |
| Triển khai (realization) | nét đứt, tam giác rỗng chỉ vào interface | "A **cam kết làm được** những gì B mô tả?" | `class A implements B` |
| Thành phần (composition) | thoi **đặc** ở phía tổng thể | "Phần **không thể sống** khi tổng thể mất?" | Tổng thể tự tạo và sở hữu phần |
| Tập hợp (aggregation) | thoi **rỗng** ở phía tổng thể | "Có chứa nhưng phần **sống độc lập**?" | Phần tạo ở ngoài rồi truyền vào |
| Liên kết (association) | nét liền (có thể có mũi tên chỉ chiều) | "A **biết tới** B lâu dài, chưa rõ sở hữu?" | Field tham chiếu |
| Phụ thuộc (dependency) | mũi tên nét đứt | "A chỉ **dùng tạm** B?" | Tham số, biến cục bộ, gọi static |

### 2.1. Kế thừa

`Dog` là một `Animal`, `SavingsAccount` là một `BankAccount`: lớp con nhận thuộc tính và method của lớp cha (xem [phần 3](/posts/ke-thua-dong-goi-va-da-hinh)).

```java
abstract class BankAccount {
    protected BigDecimal balance = BigDecimal.ZERO;
    abstract BigDecimal monthlyFee();
}

class SavingsAccount extends BankAccount {
    @Override BigDecimal monthlyFee() { return BigDecimal.ZERO; }
}
```

::::deep[Vẽ nhiều lớp con: separate target và shared target]
Khi nhiều lớp con cùng kế thừa một lớp cha (ví dụ `Shape` có `Polygon`, `Ellipse`, `Spline`), UML cho hai cách vẽ:

- *Separate target*: mỗi lớp con một mũi tên, mỗi mũi tên có tam giác riêng chạm vào lớp cha.
- *Shared target*: gộp các đường thành một cây, chỉ dùng **một** tam giác chung ở lớp cha.

Hai cách cùng ý nghĩa; cách gộp gọn hơn khi có nhiều lớp con.
::::

### 2.2. Triển khai (realization)

Quan hệ giữa interface và class cài đặt nó.

```java
interface Notifier { void send(String to, String message); }

class EmailNotifier implements Notifier {
    @Override public void send(String to, String message) { /* gọi SMTP */ }
}
```

Slide (ví dụ `Vehicle` có `Car`, `Ship` cài đặt) ghi thuộc tính là `+ $name`, kiểu viết biến của PHP. UML cho Java viết `+name: String`.

### 2.3. Thành phần (composition): "sống cùng, chết cùng"

Tổng thể **sở hữu** phần: phần được tạo bên trong tổng thể, không chia sẻ cho object khác, và vô nghĩa khi tổng thể mất. Ví dụ `Order` và `OrderLine`: xoá đơn thì các dòng mất theo, một dòng không thể nằm ở hai đơn.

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
**Slide ghi nhầm:** "các thuộc tính đó phải được khởi tạo bên trong class *thành phần*". Đúng là bên trong class **tổng thể**: tổng thể tạo phần (`lines.add(new OrderLine(...))` nằm trong `Order`) và kiểm soát vòng đời của nó.
:::

Trong JPA, composition tương ứng `@OneToMany(cascade = ALL, orphanRemoval = true)` hoặc `@Embedded`. Trong Domain-Driven Design (DDD), đây là **aggregate**: `Order` là aggregate root (cửa duy nhất để sửa), mọi thay đổi `OrderLine` phải đi qua `Order` để giữ invariant (quy tắc luôn đúng, ví dụ tổng tiền không vượt hạn mức).

::::deep[Ví dụ Human/Head/Body của slide: có setter là aggregation]
:::pitfall[Class có setter nhận phần từ bên ngoài là aggregation, không phải composition]{level=mid}
Slide lấy ví dụ composition là `Human` gồm `Head` và `Body`, nhưng `Human` có `setHead(Head)` và `setBody(Body)` public. Phần được tạo **ở ngoài** rồi gắn vào, có thể bị chia sẻ hay tráo đổi: đó là aggregation. Composition đúng thì tổng thể tự tạo phần và không lộ setter:

```java
public final class Human {
    private final Head head;
    private final Body body;

    public Human(String name) {
        this.head = new Head(name);   // phần sinh ra cùng tổng thể
        this.body = new Body();
    }
    // không có setHead/setBody; nếu cần đọc thì trả về bản sao hoặc giá trị bất biến
}
```
:::
::::

### 2.4. Tập hợp (aggregation): "có nhau nhưng không phụ thuộc"

Tổng thể chứa phần nhưng **không sở hữu vòng đời** của nó: phần được tạo ở ngoài, truyền vào, và có thể thuộc nhiều tổng thể. Ví dụ `Team` và `Player`: đội giải thể thì cầu thủ vẫn còn và chuyển được sang đội khác.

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
Aggregation: tổng thể chứa phần nhưng phần sống độc lập. Association: hai class chỉ biết nhau lâu dài. Ranh giới khá mờ, nhiều người vẽ hai cái giống nhau. Điều quan trọng không phải ký hiệu mà là **ai chịu trách nhiệm tạo và huỷ object**: câu đó quyết định cascade delete ở database và cách viết code.
:::

### 2.5. Liên kết (association)

Hai class **biết nhau** lâu dài (thường qua field) nhưng chưa nói rõ có sở hữu không. Ví dụ `Driver` giữ tham chiếu tới `Car` đang lái, `Student` liên kết với `Course`. Association có **chiều** (một hay hai chiều) và **bội số** (multiplicity, mỗi bên có bao nhiêu object): `1`, `0..1`, `*`, `1..*`.

```mermaid
classDiagram
  Student "*" -- "*" Course : đăng ký
  Customer "1" --> "0..*" Order : đặt
```

Slide khuyên (và đúng): dùng association ở **giai đoạn phân tích**, khi chưa rõ bản chất quan hệ; sang thiết kế thì làm rõ nó là composition, aggregation hay chỉ là dependency.

:::pitfall[Association hai chiều gây lệch đồng bộ, vòng lặp JSON và N+1 query]{level=mid}
Association hai chiều (`Customer.orders` và `Order.customer`) tốn công giữ hai phía đồng bộ, dễ gây vòng lặp vô hạn khi serialize JSON và N+1 query với JPA. Không thật cần thì để một chiều.
:::

### 2.6. Phụ thuộc (dependency)

A **dùng** B tạm thời: B là tham số, biến cục bộ, kiểu trả về, hoặc A gọi method static của B. A không giữ B lâu dài.

```java
public class ReportService {
    public byte[] export(Report report, PdfRenderer renderer) {   // PdfRenderer chỉ là tham số
        return renderer.render(report);
    }
}
```

:::pitfall[A phụ thuộc B khi thay đổi ở B có thể buộc A thay đổi]{level=mid}
Slide nhầm hai chỗ: đặt tiêu đề "mối quan hệ *liên kết* (dependencies)" trong khi đây là *phụ thuộc*; và viết "thay đổi class A ảnh hưởng tới class B thì A phụ thuộc B", tức là ngược chiều. Đúng là: **A phụ thuộc B khi thay đổi ở B có thể buộc A thay đổi theo.** Mũi tên nét đứt đi từ A (bên dùng) tới B (bên được dùng).
:::

Spring constructor injection biến dependency thành field (về hình thức là association), nhưng kiểu field là **interface**: đó là Dependency Inversion Principle, hai bên cùng phụ thuộc abstraction (xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection)). Áp ở tầng cả codebase (repository interface trong domain, implementation JPA ở rìa) chính là kiến trúc hexagonal và clean, xem [Kiến trúc codebase](/posts/kien-truc-layered-hexagonal-clean).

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

Composition cho đổi hành vi lúc chạy (truyền `List` khác), dễ test, và không lộ method không mong muốn của lớp cha. Đây là nền của Decorator, Strategy, Adapter.
:::

Ví dụ lớn hơn trên code nghiệp vụ: bài [Template Method hay composition](/posts/template-method-va-composition) refactor luồng đặt phòng từ v0 lên v2 bằng Template Method (kế thừa), rồi viết lại bằng composition (danh sách rule và listener ghép theo loại). Kế thừa vỡ khi các biến thể cần **kết hợp** ("căn hộ + khách doanh nghiệp + đặt dài ngày"), vì mỗi lớp con chỉ có một lớp cha; kèm bẫy override quên gọi `super` hay gọi method override được trong constructor.

## Bài tập

Code đã chạy thử trên JDK 21.

### 1. Vẽ UML class diagram cho class phân số ở buổi trước

Class `Fraction` (lời giải đầy đủ ở [phần 2](/posts/bat-bien-equals-hashcode-va-final)) có tử số và mẫu số `private`, constructor, method rút gọn, method chuyển sang chuỗi, và 4 phép toán trả về phân số mới.

::::deep[Lời giải Bài 1: sơ đồ Fraction và cách đọc]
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

- Hai field là `-` (private) để bảo vệ invariant mẫu số khác 0.
- `gcd` là `private static` (dấu `$`, gạch chân trong UML chuẩn) vì không phụ thuộc trạng thái object.
- Các phép toán nhận và trả về `Fraction` vì class bất biến.
- `toString`, `equals`, `hashCode` override method của `Object`.
- `Fraction` phụ thuộc `ArithmeticException` (nét đứt), vì chỉ dùng tạm khi ném lỗi.
::::

### 2. Viết code minh hoạ các quan hệ trong class diagram

Viết một ví dụ thương mại điện tử nhỏ gom đủ 6 quan hệ.

::::deep[Lời giải Bài 2: ví dụ thương mại điện tử đủ 6 quan hệ]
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
::::

## Ghi nhớ

- Đọc được một hộp class: ký hiệu `+ - # ~`, gạch chân, in nghiêng, `/`.
- Kể được 6 quan hệ theo thứ tự gắn kết, ký hiệu UML và dạng code của mỗi cái.
- Giải thích được composition khác aggregation ở đâu trong code (ai gọi `new`) và ở database (cascade, orphan removal).
- Biết vì sao có setter nhận phần từ ngoài thì không còn là composition.
- Nói đúng chiều dependency: A phụ thuộc B khi B đổi có thể buộc A đổi.

## Câu hỏi phỏng vấn

### Junior

:::interview[Các ký hiệu +, -, #, ~ trong UML class diagram nghĩa là gì?]{level=junior}
**Lần lượt là public, private, protected, package-private.**

Thành viên static được gạch chân, method abstract viết nghiêng, `/` đánh dấu thuộc tính dẫn xuất (tính từ dữ liệu khác).
:::

:::interview[Trong UML, kế thừa và triển khai interface được vẽ khác nhau thế nào?]{level=junior}
**Cả hai dùng tam giác rỗng; kế thừa là nét liền, triển khai là nét đứt.**

Kế thừa (generalization) đi từ lớp con tới lớp cha; triển khai (realization) đi từ class tới interface. Nhiều lớp con có thể vẽ mỗi lớp một mũi tên, hoặc gộp chung một tam giác ở lớp cha; hai cách cùng ý nghĩa.
:::

### Mid

:::interview[Composition và aggregation khác nhau thế nào? Biểu hiện trong code ra sao?]{level=mid}
**Composition: tổng thể tạo và sở hữu phần, phần mất theo. Aggregation: phần tạo ở ngoài, truyền vào, sống độc lập.**

Ví dụ `Order` và `OrderLine` (composition), `Team` và `Player` (aggregation, có thể chia sẻ). Trong code, khác nhau ở chỗ ai gọi `new` và ai chịu trách nhiệm vòng đời. Ở database, nó thể hiện qua cascade delete và orphan removal.
:::

:::interview[Association và dependency khác nhau thế nào khi nhìn vào code?]{level=mid}
**Association giữ tham chiếu lâu dài (field); dependency chỉ dùng tạm (tham số, biến cục bộ, kiểu trả về, gọi static).**

Ví dụ `Driver` có field `Car`; `ReportService.export(report, renderer)` chỉ nhận renderer qua tham số. Chiều của dependency: A phụ thuộc B khi thay đổi ở B có thể buộc A thay đổi theo, mũi tên nét đứt đi từ A tới B.
:::

:::interview[`Car` có `setEngine(Engine)` public. Quan hệ `Car`–`Engine` có phải composition không?]{level=mid}
**Không hẳn: engine tạo ở ngoài rồi gắn vào, tráo đổi hay dùng chung được, thì `Car` không quyết định vòng đời của nó, đó là aggregation.**

Muốn là composition, `Car` phải tự tạo `Engine` (trong constructor hoặc factory của chính nó), không lộ setter nhận engine từ ngoài, và engine mất theo khi car mất. Ở tầng persistence, điều đó tương ứng cascade và orphan removal.
:::

### Senior

:::interview[Bạn quyết định một quan hệ là composition hay aggregation dựa trên tiêu chí gì, và nó ảnh hưởng gì tới thiết kế persistence?]{level=senior}
**Dựa vào vòng đời và ranh giới nhất quán (consistency boundary): phần chỉ có nghĩa trong tổng thể thì là composition (aggregate trong DDD); phần sống độc lập thì tham chiếu bằng ID.**

- Composition: invariant được kiểm tra cùng nhau; lưu và xoá cùng nhau, cascade, chỉ sửa qua aggregate root, trong một transaction.
- Phần sống độc lập, nhiều nơi tham chiếu: giữ ID thay vì object, không cascade, để aggregate không phình và không khoá quá nhiều bản ghi.
:::

:::interview[Ngoài phỏng vấn, khi nào bạn vẽ UML class diagram và vẽ chi tiết tới mức nào?]{level=senior}
**Khi thiết kế module mới có nhiều class tương tác hoặc review thay đổi lớn, và chỉ vẽ phần quan trọng cho quyết định đang bàn.**

- Ví dụ module: domain model, aggregate, các strategy. Bỏ getter/setter và field phụ.
- Viết sơ đồ dạng code (Mermaid, PlantUML) trong repo để review cùng code; sơ đồ lệch khỏi code còn tệ hơn không có.
- Ở mức hệ thống (service, database, queue) dùng sơ đồ kiến trúc như C4 thay vì class diagram.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| class diagram | /ˈdaɪəɡræm/ | sơ đồ lớp | "I sketched a class diagram before writing the payment module." |
| visibility | /ˌvɪzəˈbɪləti/ | phạm vi truy cập (trong UML) | "The minus sign marks private visibility." |
| derived attribute | /dɪˈraɪvd/ | thuộc tính dẫn xuất | "Total price is a derived attribute, so we don't store it." |
| generalization | /ˌdʒenrələˈzeɪʃn/ | tổng quát hoá (kế thừa) | "Generalization is drawn with a hollow triangle." |
| composition | /ˌkɑːmpəˈzɪʃn/ | quan hệ thành phần | "Order lines are in a composition with the order; they share its lifecycle." |
| aggregation | /ˌæɡrɪˈɡeɪʃn/ | quan hệ tập hợp | "A team aggregates players, but players can exist on their own." |
| association | /əˌsoʊsiˈeɪʃn/ | quan hệ liên kết | "Customer has a one-to-many association with Order." |
| dependency | /dɪˈpendənsi/ | quan hệ phụ thuộc | "The service has a dependency on the renderer only through a method parameter." |
| multiplicity | /ˌmʌltɪˈplɪsəti/ | bội số của quan hệ | "The multiplicity on that side is zero or more." |
| lifecycle | /ˈlaɪfsaɪkl/ | vòng đời | "Whoever creates the object owns its lifecycle." |
| aggregate root | /ˈæɡrɪɡət ruːt/ | gốc của aggregate (DDD) | "All changes to order lines go through the aggregate root." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình. Sách tham khảo của slide: Y. Daniel Liang, *Introduction to Java Programming and Data Structures* (bản 11), nhiều sơ đồ trong slide lấy từ sách này.
