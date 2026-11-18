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

Các phần trước đã nói về [class và object](/posts/lap-trinh-huong-doi-tuong), [object bất biến và `equals`/`hashCode`](/posts/bat-bien-equals-hashcode-va-final), [kế thừa và đa hình](/posts/ke-thua-dong-goi-va-da-hinh), [abstract class và interface](/posts/abstract-class-va-interface). Biết cú pháp chưa đủ: khi hệ thống có vài chục class, câu hỏi khó hơn là **các class nên quan hệ với nhau thế nào**. Ai giữ ai, ai tạo ra ai, xoá cái này thì cái kia có mất theo không. Phần này nói về cách vẽ và đọc thiết kế bằng UML class diagram và 6 kiểu quan hệ giữa class. Các class "nền" mà backend Java dùng hằng ngày (wrapper, `BigInteger`/`BigDecimal`, `String`, `StringBuilder`) nằm ở [phần 6](/posts/wrapper-bigdecimal-va-string).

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

`Dog` là một `Animal`, `SavingsAccount` là một `BankAccount`. Lớp con nhận lại thuộc tính và method của lớp cha (xem [phần 3](/posts/ke-thua-dong-goi-va-da-hinh)).

```java
abstract class BankAccount {
    protected BigDecimal balance = BigDecimal.ZERO;
    abstract BigDecimal monthlyFee();
}

class SavingsAccount extends BankAccount {
    @Override BigDecimal monthlyFee() { return BigDecimal.ZERO; }
}
```

Khi nhiều lớp con cùng kế thừa một lớp cha (ví dụ `Shape` có `Polygon`, `Ellipse`, `Spline`), UML cho hai cách vẽ: mỗi lớp con một mũi tên riêng, mỗi mũi tên có tam giác riêng chạm vào lớp cha (*separate target*); hoặc gộp các đường lại thành một cây, chỉ dùng **một** tam giác chung ở lớp cha (*shared target*). Hai cách có cùng ý nghĩa; cách gộp gọn hơn khi có nhiều lớp con.

### 2.2. Triển khai (realization)

Quan hệ giữa interface và class cài đặt nó.

```java
interface Notifier { void send(String to, String message); }

class EmailNotifier implements Notifier {
    @Override public void send(String to, String message) { /* gọi SMTP */ }
}
```

Ví dụ trong slide (`Vehicle` có `Car`, `Ship` cài đặt) ghi thuộc tính là `+ $name`, đây là kiểu viết biến của PHP. Theo UML cho Java thì viết `+name: String`.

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

:::pitfall[Class có setter nhận phần từ bên ngoài là aggregation, không phải composition]{level=mid}
Ví dụ composition trong slide là `Human` gồm `Head` và `Body`, nhưng `Human` lại có `setHead(Head)` và `setBody(Body)` public. Như vậy phần được tạo **ở bên ngoài** rồi gắn vào, có thể bị chia sẻ hoặc tráo đổi: đó là aggregation. Muốn đúng composition thì tổng thể tự tạo phần và không lộ setter:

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

Liên hệ với thực tế: Spring constructor injection biến dependency thành một field (về hình thức là association), nhưng kiểu của field là **interface**. Đây là Dependency Inversion Principle: cả hai bên cùng phụ thuộc vào abstraction. Xem thêm ở bài [IoC và Dependency Injection](/posts/ioc-va-dependency-injection). Áp nguyên tắc này ở tầng cả codebase (repository interface nằm trong domain, implementation JPA nằm ở rìa) chính là ý tưởng của kiến trúc hexagonal và clean, xem [Kiến trúc codebase](/posts/kien-truc-layered-hexagonal-clean).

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

Một ví dụ lớn hơn trên code nghiệp vụ thật: bài [Template Method hay composition](/posts/template-method-va-composition) refactor luồng đặt phòng từ v0 lên v2 bằng Template Method (kế thừa), rồi viết lại cùng hành vi bằng composition (danh sách rule và listener ghép theo loại). Bài đó chỉ ra lúc kế thừa bắt đầu vỡ: khi các biến thể cần **kết hợp** ("căn hộ + khách doanh nghiệp + đặt dài ngày") thì mỗi lớp con chỉ chọn được một lớp cha, kèm các bẫy như override mà quên gọi `super` hay gọi method có thể override trong constructor.

## Bài tập

Code đã chạy thử trên JDK 21.

### 1. Vẽ UML class diagram cho class phân số ở buổi trước

Class `Fraction` (lời giải đầy đủ ở [phần 2](/posts/bat-bien-equals-hashcode-va-final)) có tử số và mẫu số `private`, có constructor, method rút gọn, method chuyển sang chuỗi, và 4 phép toán trả về phân số mới.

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

## Câu hỏi phỏng vấn

### Junior

:::interview[Các ký hiệu +, -, #, ~ trong UML class diagram nghĩa là gì?]{level=junior}
Lần lượt là public, private, protected, package-private. Thành viên static được gạch chân, method abstract viết nghiêng, `/` đánh dấu thuộc tính dẫn xuất (tính từ dữ liệu khác).
:::

:::interview[Trong UML, kế thừa và triển khai interface được vẽ khác nhau thế nào?]{level=junior}
Kế thừa (generalization): đường **liền**, đầu tam giác rỗng, đi từ lớp con tới lớp cha. Triển khai (realization): đường **đứt**, đầu tam giác rỗng, đi từ class tới interface. Nhiều lớp con có thể vẽ mỗi lớp một mũi tên, hoặc gộp chung một tam giác ở lớp cha; hai cách có cùng ý nghĩa.
:::

### Mid

:::interview[Composition và aggregation khác nhau thế nào? Biểu hiện trong code ra sao?]{level=mid}
Composition: tổng thể sở hữu và tạo ra phần, phần mất theo khi tổng thể mất (`Order` và `OrderLine`). Aggregation: phần được tạo ở ngoài rồi truyền vào, sống độc lập và có thể được chia sẻ (`Team` và `Player`). Trong code, điểm khác nằm ở chỗ ai gọi `new` và ai chịu trách nhiệm vòng đời. Ở database, điều này thể hiện qua cascade delete và orphan removal.
:::

:::interview[Association và dependency khác nhau thế nào khi nhìn vào code?]{level=mid}
Association: A giữ tham chiếu tới B lâu dài, thường là một field (`Driver` có field `Car`). Dependency: A chỉ dùng B tạm thời, qua tham số, biến cục bộ, kiểu trả về hoặc lời gọi static (`ReportService.export(report, renderer)`). Chiều của dependency: A phụ thuộc B khi thay đổi ở B có thể buộc A thay đổi theo, mũi tên nét đứt đi từ A tới B.
:::

:::interview[`Car` có `setEngine(Engine)` public. Quan hệ `Car`–`Engine` có phải composition không?]{level=mid}
Không hẳn. Nếu engine được tạo ở ngoài rồi gắn vào và có thể tráo đổi hay dùng chung, thì vòng đời của nó không do `Car` quyết định: đó là aggregation. Muốn là composition, `Car` phải tự tạo `Engine` (trong constructor hoặc factory của chính nó), không lộ setter nhận engine từ ngoài, và engine mất theo khi car mất. Ở tầng persistence, điều đó tương ứng với cascade và orphan removal.
:::

### Senior

:::interview[Bạn quyết định một quan hệ là composition hay aggregation dựa trên tiêu chí gì, và nó ảnh hưởng gì tới thiết kế persistence?]{level=senior}
Tiêu chí: vòng đời và ranh giới nhất quán (consistency boundary). Nếu phần chỉ có nghĩa bên trong tổng thể và mọi invariant phải được kiểm tra cùng nhau, thì đó là composition, tương ứng với aggregate trong DDD: lưu và xoá cùng nhau, cascade, chỉ sửa được qua aggregate root, nằm trong một transaction. Nếu phần sống độc lập và được nhiều nơi tham chiếu, thì nên tham chiếu bằng ID thay vì giữ object, không cascade, để tránh aggregate phình to và tránh khoá trên quá nhiều bản ghi.
:::

:::interview[Ngoài phỏng vấn, khi nào bạn vẽ UML class diagram và vẽ chi tiết tới mức nào?]{level=senior}
Khi thiết kế một module mới có nhiều class tương tác (domain model, aggregate, các strategy), hoặc khi review một thay đổi lớn. Chỉ vẽ class và quan hệ quan trọng cho quyết định đang bàn, bỏ getter/setter và field phụ. Nên viết sơ đồ dạng code (Mermaid, PlantUML) nằm cùng repo để review chung với code và dễ cập nhật; sơ đồ lệch khỏi code còn tệ hơn không có. Ở mức hệ thống (service, database, queue) thì dùng sơ đồ kiến trúc như C4 thay vì class diagram.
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

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình. Sách tham khảo của slide: Y. Daniel Liang, *Introduction to Java Programming and Data Structures* (bản 11), nhiều sơ đồ trong slide lấy từ sách này.
