---
title: "Lập trình hướng đối tượng: kế thừa, đóng gói và đa hình"
description: "Kế thừa với extends và super, vì sao ưu tiên composition, đóng gói thật sự, overloading và overriding, dynamic dispatch, upcast/downcast và pattern matching instanceof, kèm Lab 05 Person → Employee → Manager."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [inheritance, encapsulation, polymorphism, dynamic-dispatch, method-overloading, downcasting]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · **3. Kế thừa, đóng gói, đa hình** · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

Kế thừa giúp tái dùng code, đa hình giúp thêm loại mới mà không sửa code cũ, đóng gói giữ object luôn hợp lệ; dùng sai thì cây kế thừa sâu dễ vỡ và logic nghiệp vụ rơi vãi khắp nơi. Đọc xong, bạn giải thích được `extends`/`super`/`@Override`, cách JVM chọn method lúc chạy và các bẫy phỏng vấn hay gặp. Nên đọc [phần 1](/posts/lap-trinh-huong-doi-tuong) trước (class, constructor, access modifier); trừu tượng và thứ tự khởi tạo object nằm ở [phần 4](/posts/abstract-class-va-interface).

:::summary
- Kế thừa là quan hệ "is-a" và là liên kết chặt nhất giữa hai class. Mặc định ưu tiên composition.
- Lớp con phải thay được lớp cha mà không sai hành vi (Liskov). `Square extends Rectangle` có setter là phản ví dụ kinh điển.
- Đóng gói = giữ invariant bằng hành vi (`withdraw`), không phải getter/setter cho mọi field.
- Overload chọn lúc biên dịch theo kiểu **khai báo** của đối số; override chọn lúc chạy theo kiểu **thật** của object.
- Kiểu khai báo quyết định gọi được gì, kiểu thật quyết định bản nào chạy. Field và method static không có đa hình (chỉ bị che).
- Bẫy số 1: `list.remove(1)` trên `List<Integer>` xoá theo vị trí, không theo giá trị.

**Hình dung:** lời gọi `shape.area()` giống bấm nút "phát" trên điều khiển: cùng một nút, nhưng TV, loa hay máy chiếu tự biết mình phải làm gì.
:::

::::sheet
### Bốn tính chất của OOP
OOP có bốn tính chất. Bài này nói **đóng gói**, **kế thừa** và **đa hình**; trừu tượng (abstract class, interface) để sang phần 4.

```mermaid
flowchart TD
  O(("OOP")) --> E["Đóng gói: giấu trạng thái, lộ hành vi"]
  O --> I["Kế thừa: tái dùng, quan hệ is-a"]
  O --> P["Đa hình: một lời gọi, nhiều cách chạy"]
  O --> A["Trừu tượng: chỉ lộ cái cần"]
```

### Kế thừa với extends và super
Lớp con mở rộng lớp cha theo quan hệ **"is-a"**: `Dog` là một `Animal`. Đây là liên kết **chặt nhất** giữa hai class.

| Quy tắc | Ý nghĩa |
| --- | --- |
| `super(...)` | Gọi constructor lớp cha, lệnh đầu tiên |
| Field `private` của cha | Vẫn có trong object, con không truy cập trực tiếp |
| Đơn kế thừa | Một `extends`, nhiều `implements` |
| Constructor | Không được kế thừa |

### Ưu tiên composition
Kế thừa class cụ thể làm lớp con phụ thuộc **chi tiết cài đặt** của cha. Chỉ kế thừa khi đúng is-a và lớp con thay được cha (**Liskov**).

- `InstrumentedSet extends HashSet`: `addAll` gọi `add`, đếm đôi
- `Stack extends Vector` lộ `add(index, e)`, phá LIFO
- `Square extends Rectangle` có setter: `area()` ra 16, không 20
- Sửa: hình bất biến, hoặc cùng implement `sealed interface Shape`

### Đóng gói thật sự
Đóng gói là giữ **invariant** (ràng buộc luôn đúng) bằng hành vi, không phải getter/setter cho mọi field. Bảo object làm, đừng hỏi dữ liệu rồi tự làm.

```java
class Account {
  private BigDecimal balance = BigDecimal.ZERO;
  void withdraw(BigDecimal amount) {
    if (balance.compareTo(amount) < 0)
      throw new IllegalStateException("insufficient");
    balance = balance.subtract(amount);
  }
}
```

### Overload và override
**Overload** chọn lúc biên dịch theo kiểu khai báo của đối số; **override** chọn lúc chạy theo kiểu thật của object (dynamic dispatch).

| | Overload | Override |
| --- | --- | --- |
| Signature | Khác danh sách tham số | Cùng tên, cùng tham số |
| Chọn theo | Kiểu khai báo của đối số | Kiểu thật của object |
| `static`, `private`, `final` | Overload được | Không override được |

### Kiểu khai báo và kiểu thật
**Kiểu khai báo** quyết định gọi được method nào, **kiểu thật** quyết định bản nào chạy. Upcast luôn an toàn, downcast sai ném `ClassCastException`.

```java
Animal a = new Dog();  // upcast
a.sound();             // "Gâu": kiểu thật quyết định
// a.wagTail();        // lỗi biên dịch
if (a instanceof Dog dog) {  // Java 16
  dog.wagTail();
}
Dog x = (Dog) new Cat(); // ClassCastException
```

### Ghi nhớ
- Mặc định ưu tiên composition, kế thừa chỉ khi đúng is-a.
- Luôn ghi `@Override` để compiler bắt gõ sai.
- Field và method `static` không có đa hình, chỉ bị che.
- Chuỗi `instanceof` rải rác là dấu hiệu thiếu đa hình.
### Điểm phỏng vấn
- Overload khác override? → Overload lúc biên dịch, override lúc chạy theo kiểu thật.
- Method static override được không? → Không, chỉ bị che theo kiểu khai báo.
- `Square extends Rectangle` sai ở đâu? → Setter phá Liskov; bất biến thì an toàn.
### Lỗi thường gặp
- `list.remove(1)` trên `List<Integer>` xoá vị trí 1, không xoá giá trị 1.
- Coi getter/setter cho mọi field là đóng gói: chẳng khác public field.
- Vẽ mũi tên kế thừa UML từ cha xuống con; đúng là con lên cha.
::::

::::lab
**Nhiệm vụ:** Thêm phí chuyển theo hạng khách cho MiniWallet (Phase 0, package `miniwallet.core.fee`): chọn phí bằng đa hình, không `if`/`else`, rồi phá đóng gói sổ cái.

**Tự viết:** `FeePolicy`, `Tier`, `Account`, `FeeTransferService`, `FeeDemo` · **Được nhờ agent:** khung test.

1. Tạo interface `FeePolicy` (`Money feeFor(Money amount)`) và ba record: `FlatFee` 1.100 VND, `PercentFee` 0,5% HALF_UP, `NoFee`.
2. Tạo enum `Tier` (`STANDARD`, `PREMIUM`, `VIP`), mỗi hằng mang một `FeePolicy`; không `switch` trên hạng.
3. Viết `Account` giữ `List<LedgerEntry>` riêng, bất biến `balance == tổng entries`; `entries()` trả `List.copyOf`.
4. Viết `transfer(fromId, toId, amount)`: người gửi trả tiền cộng phí, phí vào tài khoản `FEE`.
5. Viết `FeeDemo` chuyển 200.000 VND từ mỗi hạng, rồi gọi `entries().add(...)` từ ngoài, in số dư cạnh tổng sổ cái.
6. Viết test từng policy và ca đủ gốc nhưng thiếu phí; chạy `mvn test`.

### Kết quả phải thấy
```text
STANDARD -> B 200000.00 VND, fee 1100.00 VND, balance 798900.00 VND
PREMIUM  -> B 200000.00 VND, fee 1000.00 VND, balance 799000.00 VND
VIP      -> B 200000.00 VND, fee 0.00 VND, balance 800000.00 VND
FEE account: 2100.00 VND
caller add -> UnsupportedOperationException
balance 798900.00 VND | ledger sum 798900.00 VND | equal: true
[INFO] Tests run: 6, Failures: 0, Errors: 0, Skipped: 0
```

### Thử phá
Cho `entries()` trả thẳng field `entries`: demo in `balance 798900.00 VND | ledger sum 1298900.00 VND | equal: false`, test `callerCannotChangeLedger` đỏ. Field vẫn `private` nhưng getter đã lộ list.

### Agent hỏi lại bạn
- Thêm hạng `CORPORATE`: sửa file nào, theo nguyên tắc gì?
- `List.copyOf` khác `Collections.unmodifiableList` ra sao?
- `VipAccount` override `debit` cho phép âm tiền: có phá Liskov?
::::

## 1. Bốn tính chất của OOP

**Ý chính:** OOP có bốn tính chất: đóng gói, kế thừa, đa hình và trừu tượng. Bài này nói ba cái đầu; trừu tượng (abstract class, interface) ở [phần 4](/posts/abstract-class-va-interface).

```mermaid
flowchart LR
  OOP((OOP)) --> E[Đóng gói<br/>giấu trạng thái, lộ hành vi]
  OOP --> I[Kế thừa<br/>tái sử dụng, quan hệ is-a]
  OOP --> P[Đa hình<br/>một lời gọi, nhiều cách thực thi]
  OOP --> A[Trừu tượng<br/>chỉ lộ cái cần thiết]
```

## 2. Kế thừa (inheritance)

**Ý chính:** subclass (lớp con) tạo ra bằng cách mở rộng một superclass (lớp cha) có sẵn, theo quan hệ **"is-a"**: `Dog` là một `Animal`. Java chỉ cho kế thừa một class, và kế thừa nên dùng dè dặt.

```java
class Animal {
    private final String name;
    protected Animal(String name) { this.name = name; }
    public String name() { return name; }
    public String sound() { return "..."; }
}

class Dog extends Animal {
    private final String breed;

    Dog(String name, String breed) {
        super(name);                 // phải là lệnh đầu tiên của constructor
        this.breed = breed;
    }

    @Override
    public String sound() { return "Gâu"; }

    public String describe() {
        return name() + " (" + breed + ") kêu " + sound() + ", lớp cha thì kêu " + super.sound();
    }
}
```

| Quy tắc | Chi tiết |
| --- | --- |
| `super(...)` / `super.method()` | Gọi constructor / phiên bản method của lớp cha. Không viết thì compiler chèn `super()` không tham số; lớp cha không có constructor đó thì lỗi biên dịch. |
| `this` | Trỏ tới object hiện tại. |
| Field `private` của lớp cha | Vẫn *tồn tại* trong object lớp con, nhưng lớp con không truy cập trực tiếp được; phải qua method `public`/`protected`. |
| Đơn kế thừa | Một class chỉ `extends` một class (tránh "vấn đề kim cương"), nhưng `implements` được nhiều interface. Mọi class ngầm kế thừa `java.lang.Object`. |
| Constructor | **Không được kế thừa**: lớp con tự khai báo và gọi `super(...)` phù hợp. |
| Thành viên `static` | Được kế thừa (gọi qua tên lớp con) nhưng không có đa hình. |
| `final` | `final class` (ví dụ `String`) không ai kế thừa được; `final` method không override được. |

Từ Java 25 (JEP 513), được đặt một số lệnh *trước* `super(...)`, ví dụ kiểm tra tham số, miễn là không đụng tới `this`.

Slide khuyên "đừng kế thừa tuỳ tiện" là đúng. Lý do:

:::pitfall[Kế thừa class cụ thể khiến lớp con phụ thuộc vào chi tiết cài đặt của lớp cha]{level=mid}
Đây là vấn đề *fragile base class* (lớp cha "mong manh": sửa nội bộ lớp cha là lớp con vỡ).

- `class InstrumentedSet extends HashSet` đếm phần tử bằng cách override cả `add` lẫn `addAll`. Nhưng `addAll` của `HashSet` gọi `add` bên trong, nên mỗi phần tử bị đếm hai lần.
- `Stack extends Vector` trong JDK là thiết kế tồi: `Stack` lộ ra cả `add(index, e)`, phá vỡ LIFO.
:::

:::tradeoff[Composition hay inheritance]{level=mid}
**Ưu tiên composition** (bọc một object và uỷ quyền cho nó). Chỉ kế thừa khi thật sự là "is-a" và tuân thủ **Liskov Substitution Principle**: mọi chỗ dùng lớp cha đều thay được bằng lớp con mà không sai hành vi. Phản ví dụ nổi tiếng: `Square extends Rectangle` (xem ngay dưới).
:::

### Ví dụ: cây tứ giác và giới hạn của "is-a"

**Ý chính:** cây hình học đúng về toán, nhưng "is-a" trong toán chưa đủ cho một cây class an toàn. Toán nói về **tính chất** của hình; class còn mang **hành vi**, nhất là hành vi thay đổi trạng thái.

Slide vẽ: tứ giác là gốc; hình bình hành là tứ giác; hình chữ nhật và hình thoi là hình bình hành; hình vuông là hình chữ nhật. Vẽ lại bằng UML class diagram:

```mermaid
classDiagram
  direction BT
  class Quadrilateral
  class Parallelogram
  class Rectangle
  class Rhombus
  class Square
  Quadrilateral <|-- Parallelogram
  Parallelogram <|-- Rectangle
  Parallelogram <|-- Rhombus
  Rectangle <|-- Square
```

Mũi tên đi **từ lớp con lên lớp cha**, tam giác rỗng chạm lớp cha: lớp con biết lớp cha, lớp cha không biết lớp con.

:::pitfall[Mũi tên kế thừa trong UML chỉ từ lớp con lên lớp cha]{level=junior}
Slide vẽ mũi tên từ cha xuống con (Tứ giác → Hình bình hành), giống sơ đồ phân loại hơn là UML. Trong UML, generalization (quan hệ kế thừa) là đường liền với **tam giác rỗng ở phía lớp cha**, đi từ `Square` tới `Rectangle`. Lý do: `extends` nằm trong code lớp con, nên lớp con phụ thuộc lớp cha chứ không ngược lại.
:::

:::pitfall[`Square extends Rectangle` vi phạm Liskov khi hình có setter]{level=mid}
Nếu `Rectangle` có `setWidth`/`setHeight` độc lập, `Square` buộc phải đổi cả hai cạnh cùng lúc. Code viết đúng cho `Rectangle` sẽ sai khi nhận `Square`:

```java
static void stretch(Rectangle r) {
    r.setWidth(5);
    r.setHeight(4);
    assert r.area() == 20;   // với Square: setHeight(4) đổi luôn chiều rộng, area() = 16
}
```

Cách sửa: làm hình **bất biến** (record, không setter, "đổi kích thước" trả về object mới), hoặc cho các hình cùng implement một `sealed interface Shape` thay vì kế thừa nhau. Không còn thao tác thay đổi trạng thái thì "hình vuông là hình chữ nhật" lại an toàn.
:::

::::deep[Phiên bản an toàn: sealed interface và record (đã chạy trên JDK 21)]
```java
sealed interface Shape permits Rect, Sq { double area(); }

record Rect(double width, double height) implements Shape {
    public double area() { return width * height; }
    Rect withWidth(double w) { return new Rect(w, height); }   // trả về object mới
}

record Sq(double side) implements Shape {
    public double area() { return side * side; }
    Rect asRect() { return new Rect(side, side); }             // cần "kéo dãn" thì chuyển sang Rect
}

Sq sq = new Sq(3);
Rect wider = sq.asRect().withWidth(5);
System.out.println(sq.area() + " " + wider.area());          // 9.0 15.0, sq không bị đổi
```
::::

## 3. Đóng gói (encapsulation)

**Ý chính:** đóng gói là **giấu trạng thái bên trong**, chỉ cho bên ngoài tác động qua method có kiểm soát. Nhờ vậy object luôn giữ được *invariant* (các ràng buộc luôn đúng, ví dụ "số dư không âm").

:::pitfall[Getter/setter cho mọi field không phải là đóng gói]{level=mid}
Slide nói "dữ liệu nên private, truy cập qua getter/setter": đúng nhưng chưa đủ. Field `private` mà có setter cho mọi field thì **không khác gì public field**. Đóng gói thật là đưa *hành vi* vào object (*tell, don't ask*: bảo object làm, đừng hỏi dữ liệu rồi tự làm hộ):

```java
// Không đóng gói: logic nghiệp vụ nằm bên ngoài, ai cũng có thể làm số dư thành âm
account.setBalance(account.getBalance() - amount);

// Có đóng gói: invariant "số dư không âm" được bảo vệ ở một chỗ duy nhất
public class Account {
    private BigDecimal balance = BigDecimal.ZERO;

    public void withdraw(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("amount must be > 0");
        if (balance.compareTo(amount) < 0) throw new IllegalStateException("insufficient funds");
        balance = balance.subtract(amount);
    }

    public BigDecimal balance() { return balance; }
}
```
:::

Ví dụ trong slide: mỗi hình tính diện tích một kiểu, nên logic đó phải **thuộc về chính class của hình**, không nằm trong chuỗi `if (shape is Circle) ... else if (shape is Square) ...` bên ngoài. Điều này dẫn thẳng sang đa hình.

## 4. Đa hình (polymorphism)

**Ý chính:** cùng một lời gọi method, hành vi khác nhau tuỳ đối tượng, nên một đoạn code dùng chung được cho nhiều loại object. Có hai dạng: overloading (chọn lúc biên dịch) và overriding (chọn lúc chạy).

| | Overloading (nạp chồng) | Overriding (ghi đè) |
| --- | --- | --- |
| Loại đa hình | Lúc biên dịch (static) | Lúc chạy (dynamic dispatch) |
| Vị trí | Cùng class, hoặc lớp con thêm phiên bản mới | Lớp con định nghĩa lại method của lớp cha hoặc interface |
| Signature | Cùng tên, **khác danh sách tham số** | **Cùng tên và cùng tham số**; kiểu trả về giống hoặc là kiểu con (covariant) |
| Chọn phiên bản dựa vào | Kiểu *khai báo* của các đối số | Kiểu *thực tế* của object lúc chạy |
| `static`/`private`/`final` | Overload được | Không override được |

*Compile-time* là lúc `javac` (và IDE khi gạch đỏ) kiểm tra kiểu; *runtime* là lúc JVM chạy bytecode. Chọn overload, gọi method không tồn tại hay gán sai kiểu bị chặn khi biên dịch; downcast sai hay `null` chỉ lộ ra lúc chạy (xem ba loại lỗi ở [Java cơ bản](/posts/hello-world-va-ba-loai-loi-java)).

```java
abstract class Shape {
    abstract double area();
}
class Circle extends Shape {
    private final double r;
    Circle(double r) { this.r = r; }
    @Override double area() { return Math.PI * r * r; }
}
class Rect extends Shape {
    private final double w, h;
    Rect(double w, double h) { this.w = w; this.h = h; }
    @Override double area() { return w * h; }
}

List<Shape> shapes = List.of(new Circle(1), new Rect(2, 3));
double total = 0;
for (Shape s : shapes) total += s.area();   // JVM chọn đúng area() theo kiểu thật của từng object
```

Thêm `Triangle` thì vòng lặp **không cần sửa**. Đó là **Open/Closed Principle**: mở để mở rộng, đóng với việc sửa đổi.

Quy tắc override cần nhớ (có chỗ slide nói chưa chuẩn):

- Signature theo đặc tả Java chỉ gồm **tên và danh sách kiểu tham số**. Kiểu trả về không thuộc signature, nhưng khi override phải giống hoặc là kiểu con (covariant return).
- Không được thu hẹp access (cha `public` thì con không được `protected`), không được ném thêm checked exception rộng hơn.
- Luôn ghi `@Override`: gõ sai tên hay tham số thì compiler báo lỗi, thay vì âm thầm tạo một overload.
- Method `private` không override được, vì lớp con không nhìn thấy nó.

:::pitfall[Method static bị che (hiding) chứ không bị override]{level=mid}
Method `static` cùng signature ở lớp con chỉ **che** (hiding) bản của lớp cha. Bản nào được gọi phụ thuộc kiểu *khai báo*, không phụ thuộc kiểu thật.

```java
class Parent { static String who() { return "Parent"; } }
class Child extends Parent { static String who() { return "Child"; } }
Parent p = new Child();
p.who();   // "Parent": static được chọn theo kiểu khai báo, không có dynamic dispatch
```
:::

:::pitfall[`list.remove(1)` trên `List<Integer>` xoá theo vị trí]{level=junior}
`list.remove(1)` với `List<Integer>` xoá phần tử **ở vị trí 1**, vì `remove(int index)` khớp chính xác hơn `remove(Object o)`. Muốn xoá giá trị 1 thì viết `list.remove(Integer.valueOf(1))`.
:::

::::deep[Quy tắc chọn overload và bên dưới dynamic dispatch]
:::pitfall[Overload được chọn theo ba bước: widening, rồi boxing, rồi varargs]{level=mid}
Khi nhiều overload cùng khớp, compiler tìm theo thứ tự: (1) khớp chính xác hoặc nới rộng kiểu nguyên thuỷ (`int` → `long`), (2) boxing/unboxing, (3) varargs. Trong cùng một bước, chọn bản **cụ thể nhất**.

```java
static void m(long x)    { }   // m(5) chọn bản này: widening thắng boxing
static void m(Integer x) { }
static void k(Integer x) { }   // k(5) chọn bản này: boxing thắng varargs
static void k(int... x)  { }
static void n(Object o)  { }
static void n(String s)  { }   // n(null) chọn String: cụ thể nhất
// Có cả p(String) và p(Integer) thì p(null) là lỗi: reference to p is ambiguous
```

Không overload được chỉ bằng kiểu trả về (`int add(int, int)` và `double add(int, int)` là lỗi trùng method), vì từ `add(1, 2)` compiler không biết cần bản nào. Thêm overload vào API public có thể âm thầm đổi bản được gọi ở code cũ khi code đó được biên dịch lại.
:::

:::til[JIT khiến lời gọi ảo đơn hình gần như không tốn chi phí]{level=senior}
Lời gọi method instance được biên dịch thành `invokevirtual`. Mỗi class có một **vtable** (bảng method ảo); lúc chạy, JVM tra bảng theo class thật của object. JIT tối ưu tiếp: chỗ gọi chỉ từng gặp một class (monomorphic call site) thì inline luôn method, nên đa hình gần như miễn phí.
:::
::::

### Upcasting, downcasting và `instanceof`

**Ý chính:** **kiểu khai báo** (bên trái dấu `=`) quyết định bạn *được gọi* method nào; **kiểu thật** (class của object trên heap) quyết định *phiên bản* nào chạy. Upcast luôn an toàn; downcast sai thì ném `ClassCastException` lúc chạy.

```java
class Animal {
    String sound() { return "..."; }
}
class Dog extends Animal {
    @Override String sound() { return "Gâu"; }
    void wagTail() { System.out.println("vẫy đuôi"); }
}
class Cat extends Animal { }

Animal a = new Dog();     // upcast: luôn an toàn, không cần ép kiểu
a.sound();                // "Gâu": kiểu thật quyết định phiên bản
// a.wagTail();           // lỗi biên dịch: kiểu khai báo Animal không có wagTail

Dog d = (Dog) a;          // downcast: phải ép tường minh, compiler tin bạn
d.wagTail();              // OK vì object thật sự là Dog

Animal c = new Cat();
Dog x = (Dog) c;          // biên dịch được, nhưng lúc chạy ném ClassCastException
```

- **Upcast** (con → cha) luôn hợp lệ, nhờ đó `List<Shape>` chứa được mọi hình.
- **Downcast** (cha → con) chỉ đúng khi object thật sự là lớp con đó. Ép `null` sang kiểu nào cũng không lỗi, kết quả vẫn là `null`.
- Ép giữa hai class khác nhánh (`(String) dog`) thì compiler chặn ngay.
- `x instanceof T` trả về `false` khi `x` là `null`, không cần kiểm tra null riêng.

Từ **Java 16** (JEP 394), `instanceof` có pattern matching: kiểm tra và ép kiểu trong một bước, biến chỉ tồn tại nơi điều kiện chắc chắn đúng.

```java
if (a instanceof Dog dog) {           // không cần dòng Dog dog = (Dog) a;
    dog.wagTail();
}
if (!(o instanceof String s)) return; // phủ định: từ đây trở xuống s đã dùng được
if (o instanceof String s && s.length() > 3) { ... }   // dùng được ngay trong điều kiện &&
```

:::tradeoff[Downcast nhiều nơi là dấu hiệu thiếu đa hình]{level=senior}
Chuỗi `if (x instanceof A) ... else if (x instanceof B) ...` rải khắp code nghĩa là hành vi nằm **ngoài** type. Thêm lớp con mới phải đi sửa từng chuỗi, quên một chỗ là sai âm thầm.

- **Đẩy hành vi vào type** (method abstract như `shape.area()`): hợp khi tập lớp con mở và hành vi thuộc về object.
- **Sealed hierarchy + `switch` pattern matching** (Java 21): hợp khi tập trường hợp đóng (`Success | Failure`) và logic thuộc nơi xử lý (map sang HTTP response, DTO). Compiler kiểm tra đủ trường hợp, thêm lớp con thì `switch` thiếu sẽ lỗi biên dịch.
- `instanceof` vẫn hợp lý ở biên hệ thống: `equals(Object o)`, `Object` nhận từ thư viện, phân loại exception.
:::

::::deep[Field không có đa hình: ví dụ che field]
:::pitfall[Field không có đa hình: truy cập field theo kiểu khai báo]{level=mid}
Chỉ method instance được chọn theo kiểu thật; **field** được chọn theo kiểu **khai báo**. Lớp con khai báo field trùng tên chỉ **che** field của cha, object lúc đó có hai field riêng.

```java
class Parent { String name = "parent"; String name() { return name; } }
class Child extends Parent {
    String name = "child";                       // che field của Parent
    @Override String name() { return name; }
}

Parent p = new Child();
p.name;            // "parent": field theo kiểu khai báo Parent
p.name();          // "child":  method theo kiểu thật Child
((Child) p).name;  // "child"
```

Cách tránh: để field `private`, truy cập qua method, đừng đặt field trùng tên giữa cha và con.
:::
::::

## Bài tập

Đề đã viết lại ngắn gọn. Code đã chạy thử trên JDK 21.

### 1. Lab 05: `Person` → `Employee` → `Manager`

**Đề (diễn giải):** ba lớp xếp tầng.

- `Person`: tên, tuổi, constructor, getter/setter, method tự giới thiệu.
- `Employee` kế thừa `Person`: thêm mã nhân viên và lương; constructor gọi `super(name, age)`; override phần giới thiệu để in thêm mã và lương; hai phiên bản tính lương: không tham số trả về lương, có tham số thưởng trả về lương cộng thưởng.
- `Manager` kế thừa `Employee`: thêm phòng ban, override phần giới thiệu nhưng tái dùng bản của lớp cha.
- `main`: tạo quản lý 25 tuổi, mã M001, lương 2000, phòng Sales; gọi phần giới thiệu và cả hai phiên bản tính lương (thưởng 500).

::::deep[Lời giải Lab 05 và nhận xét của senior]
```java
import java.math.BigDecimal;
import java.util.Objects;

public class Lab05 {
    static class Person {
        private final String name;
        private int age;

        Person(String name, int age) {
            this.name = Objects.requireNonNull(name, "name");
            setAge(age);
        }

        public String getName() { return name; }
        public int getAge() { return age; }
        public void setAge(int age) {
            if (age < 0) throw new IllegalArgumentException("age must be >= 0");
            this.age = age;
        }

        public void introduce() {
            System.out.println("Name: " + name);
            System.out.println("Age: " + age);
        }
    }

    static class Employee extends Person {
        private final String employeeId;
        private final BigDecimal salary;

        Employee(String name, int age, String employeeId, BigDecimal salary) {
            super(name, age);                                  // phải là lệnh đầu tiên
            this.employeeId = Objects.requireNonNull(employeeId, "employeeId");
            if (salary.signum() < 0) throw new IllegalArgumentException("salary must be >= 0");
            this.salary = salary;
        }

        public String getEmployeeId() { return employeeId; }

        @Override
        public void introduce() {
            super.introduce();                                 // tái dùng phần in của Person
            System.out.println("Employee ID: " + employeeId);
            System.out.println("Salary: " + salary);
        }

        public BigDecimal calculateSalary() {                  // overload 1
            return salary;
        }

        public BigDecimal calculateSalary(BigDecimal bonus) {  // overload 2: khác danh sách tham số
            if (bonus.signum() < 0) throw new IllegalArgumentException("bonus must be >= 0");
            return calculateSalary().add(bonus);               // gọi bản không tham số: lớp con override thì vẫn đúng
        }
    }

    static class Manager extends Employee {
        private final String department;

        Manager(String name, int age, String employeeId, BigDecimal salary, String department) {
            super(name, age, employeeId, salary);
            this.department = department;
        }

        @Override
        public void introduce() {
            super.introduce();                                 // Employee.introduce -> Person.introduce
            System.out.println("Department: " + department);
        }
    }

    public static void main(String[] args) {
        Manager m = new Manager("Lan", 25, "M001", new BigDecimal("2000"), "Sales");
        m.introduce();
        System.out.println("Base salary: " + m.calculateSalary());
        System.out.println("Salary with bonus: " + m.calculateSalary(new BigDecimal("500")));

        Person p = m;                                          // upcast
        p.introduce();                                         // vẫn chạy bản của Manager
    }
}
```

```text
Name: Lan
Age: 25
Employee ID: M001
Salary: 2000
Department: Sales
Base salary: 2000
Salary with bonus: 2500
(p.introduce() in lại đúng năm dòng đầu)
```

Những điểm cần thấy:

- `super(name, age)` phải là lệnh đầu tiên. `Person` không có constructor không tham số, nên thiếu dòng này là lỗi biên dịch (compiler chỉ chèn ngầm `super()` không tham số).
- `super.introduce()` tạo chuỗi `Manager` → `Employee` → `Person`: mỗi tầng chỉ in phần của mình, không chép code.
- Hai `calculateSalary` là **overload** (khác tham số, chọn lúc biên dịch). `introduce` là **override** (chọn lúc chạy), nên `Person p = m; p.introduce()` vẫn in phòng ban.
- `calculateSalary(bonus)` gọi `calculateSalary()` thay vì đọc thẳng field `salary`. Nếu lớp con override lương cơ bản (ví dụ quản lý nhận 110% như một bài tập override khác trong tài liệu), bản có thưởng tự đúng theo.

Góp ý của senior:

- `Person → Employee → Manager` là ví dụ kinh điển nhưng hay sai ngoài đời. "Quản lý" là **vai trò** có thể đổi (thăng chức), không phải kiểu cố định. Java không đổi được class của object đang sống, nên thăng chức nghĩa là tạo object mới và mất identity.
- Thiết kế bền hơn: `Employee` giữ một field `Position` hoặc `Role` (composition).
- `introduce()` in thẳng ra console là trộn logic với trình bày; trả về `String` hoặc override `toString()` thì mới test được.
- Lương dùng `BigDecimal`, thưởng âm bị chặn.
::::

## Ghi nhớ

- Giải thích được vì sao nên ưu tiên composition, kèm ví dụ `InstrumentedSet` và `Stack extends Vector`.
- Giải thích được vì sao `Square extends Rectangle` vi phạm Liskov, và khi nào nó lại chấp nhận được.
- Phân biệt được overload và override: chọn lúc nào, dựa vào kiểu nào; và vì sao static, field chỉ bị che.
- Biết kiểu khai báo và kiểu thật mỗi cái quyết định gì, khi nào downcast an toàn.
- Biết thứ tự compiler chọn overload (widening → boxing → varargs) và bẫy `list.remove(1)`.

## Câu hỏi phỏng vấn

### Junior

:::interview[Bốn tính chất của OOP là gì? Mỗi tính chất cho một ví dụ.]{level=junior}
**Đóng gói, kế thừa, đa hình và trừu tượng.**

- Đóng gói: `Account.withdraw()` tự kiểm tra số dư.
- Kế thừa: `Dog extends Animal`.
- Đa hình: `shape.area()` chạy đúng phiên bản theo kiểu thật của object.
- Trừu tượng: code phụ thuộc interface `PaymentGateway` mà không cần biết bên dưới là Stripe hay VNPay.
:::

:::interview[Java có đa kế thừa không? `super` dùng để làm gì?]{level=junior}
**Không với class: một class chỉ `extends` một class, nhưng `implements` được nhiều interface. `super` gọi constructor hoặc method của lớp cha.**

Đơn kế thừa tránh "vấn đề kim cương" khi hai lớp cha có trạng thái hoặc cài đặt trùng nhau. `super(...)` phải là lệnh đầu tiên trong constructor; không viết thì compiler chèn `super()` không tham số. `super.method()` gọi bản của lớp cha từ trong bản override. Constructor không được kế thừa, nên lớp con luôn tự khai báo constructor.
:::

### Mid

:::interview[Overloading và overriding khác nhau thế nào? Method static có override được không?]{level=mid}
**Overload chọn lúc biên dịch theo kiểu khai báo của đối số; override chọn lúc chạy theo kiểu thật của object. Static không override được, chỉ bị che.**

Overloading là cùng tên khác tham số. Overriding là lớp con định nghĩa lại method cùng signature. Với static (hiding), bản nào được gọi phụ thuộc kiểu khai báo của biến.
:::

:::interview[`Animal a = new Dog();` thì `a` gọi được những method nào? Downcast khi nào an toàn?]{level=mid}
**Kiểu khai báo `Animal` quyết định gọi được gì, kiểu thật `Dog` quyết định bản nào chạy. Downcast chỉ an toàn khi object thật sự là kiểu đích.**

`a` không gọi được `wagTail()` riêng của `Dog`, nhưng `a.sound()` chạy bản của `Dog`. Field không đa hình: `a.name` đọc field khai báo trong `Animal`. Downcast sai thì `ClassCastException`; kiểm tra bằng `instanceof`, từ Java 16 viết gọn `if (a instanceof Dog d)`. `instanceof` với `null` trả về `false`.
:::

:::interview[Khi nhiều overload cùng khớp với một lời gọi, compiler chọn bản nào?]{level=mid}
**Ba bước: khớp chính xác hoặc widening, rồi boxing/unboxing, cuối cùng varargs; trong một bước chọn bản cụ thể nhất.**

- `m(long)` và `m(Integer)`: `m(5)` gọi `m(long)`.
- `n(Object)` và `n(String)`: `n(null)` gọi `n(String)`.
- `p(String)` và `p(Integer)`: `p(null)` là lỗi ambiguous.

Tất cả dựa trên kiểu khai báo của đối số, không phải kiểu thật lúc chạy, và không overload được chỉ bằng kiểu trả về.
:::

:::interview[Override phải theo những luật nào? Method `private`, `final`, `static` có override được không?]{level=mid}
**Cùng tên và danh sách tham số; access modifier không được hẹp hơn; không ném thêm checked exception mới hoặc rộng hơn; kiểu trả về giống hoặc là lớp con (covariant return).**

```java
class Repo { protected Number find() throws IOException { return 0; } }
class CachedRepo extends Repo {
    @Override public Integer find() { return 1; }  // OK: public rộng hơn, Integer là Number, bớt exception
}
```

Lý do chung là Liskov: code gọi qua kiểu cha không được bất ngờ. `private` không được kế thừa nên method cùng tên ở lớp con là method mới; `final` thì compiler báo lỗi; `static` chỉ bị che (hiding), chọn theo kiểu khai báo. Unchecked exception thì thêm thoải mái. Luôn ghi `@Override` để compiler bắt lỗi gõ sai signature.
:::

### Senior

:::interview["Favor composition over inheritance" nghĩa là gì? Cho ví dụ kế thừa gây hại.]{level=senior}
**Kế thừa buộc lớp con phụ thuộc chi tiết cài đặt của lớp cha (fragile base class); composition chỉ phụ thuộc API public nên linh hoạt hơn.**

- Class đếm phần tử kế thừa `HashSet` bị đếm trùng, vì `addAll` gọi `add` bên trong.
- `Stack extends Vector` lộ ra method phá vỡ LIFO.

Composition (bọc object bên trong và uỷ quyền) còn đổi được lúc chạy. Chỉ kế thừa khi thật sự là is-a và tuân thủ Liskov Substitution Principle.
:::

:::interview[Dynamic dispatch hoạt động thế nào trong JVM? Có tốn chi phí không?]{level=senior}
**JVM tra vtable/itable theo class thật của object; JIT inline các chỗ gọi ít kiểu, nên chi phí hiếm khi là nút thắt.**

Lời gọi instance dùng `invokevirtual`/`invokeinterface`. JIT theo dõi từng chỗ gọi: chỉ gặp một kiểu (monomorphic) hoặc hai kiểu (bimorphic) thì inline kèm một bước kiểm tra kiểu nhỏ. Chỗ gặp nhiều kiểu (megamorphic) mới phải tra bảng thật sự.
:::

:::interview[Hình vuông là hình chữ nhật trong toán. Vậy `Square extends Rectangle` sai ở đâu, và khi nào nó lại chấp nhận được?]{level=senior}
**Sai vì LSP đòi lớp con giữ mọi hợp đồng hành vi của lớp cha, mà `Square` không giữ được hợp đồng "đổi rộng, cao độc lập". Chấp nhận được khi hình bất biến.**

Đổi chiều cao của `Square` thì chiều rộng cũng đổi, nên code dùng `Rectangle` cho kết quả sai. Nếu hình bất biến (không setter, thay đổi trả về object mới), hợp đồng chỉ còn các phép đọc như `area()`, và hình vuông thoả hết. Thực tế mình thường chọn `sealed interface Shape` với các record ngang hàng: đơn giản hơn và `switch` kiểm tra được đủ trường hợp.
:::

:::interview[`super.method()` có phá đa hình không? JVM gọi nó thế nào?]{level=senior}
**Không; `super.method()` chỉ chọn cố định phiên bản của lớp cha cho đúng một lời gọi đó (lệnh `invokespecial`), còn `this` vẫn là object lớp con, nên mọi lời gọi khác bên trong method cha vẫn đi theo đa hình.**

```java
static class Room {
    String type() { return "Standard"; }
    String describe() { return "Phòng " + type(); }
}
static class Suite extends Room {
    @Override String type() { return "Suite"; }
    @Override String describe() { return super.describe() + " có bồn tắm"; }
}
// new Suite().describe() → "Phòng Suite có bồn tắm"
```

`javap -c` cho thấy `super.describe()` biên dịch thành `invokespecial Sup$Room.describe`, còn lời gọi `type()` bên trong `Room.describe` là `invokevirtual` nên chạy bản của `Suite`. Hệ quả thiết kế: method của lớp cha gọi method có thể bị override là một "điểm móc" (hook) mà lớp con có thể làm thay đổi ngầm; đó là nền của Template Method và cũng là nguồn của lỗi fragile base class. Bảng năm lệnh `invoke*` ở [JVM bên trong](/posts/jvm-vung-nho-va-classloader).
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| encapsulation | /ɪnˌkæpsjuˈleɪʃn/ | đóng gói | "Encapsulation is about protecting invariants, not just adding getters and setters." |
| inheritance | /ɪnˈherɪtəns/ | kế thừa | "I use inheritance only for true is-a relationships." |
| polymorphism | /ˌpɑːliˈmɔːrfɪzəm/ | đa hình | "Polymorphism lets me add a new shape without touching the calling code." |
| override / overload | /ˌoʊvərˈraɪd/ /ˌoʊvərˈloʊd/ | ghi đè / nạp chồng | "Overloading is resolved at compile time; overriding at runtime." |
| dynamic dispatch | /daɪˈnæmɪk dɪˈspætʃ/ | chọn method lúc chạy | "Dynamic dispatch picks the implementation based on the runtime type." |
| method hiding | | che method static | "Static methods are hidden, not overridden." |
| fragile base class | /ˈfrædʒl/ | lớp cha "mong manh" | "Deep hierarchies suffer from the fragile base class problem." |
| Liskov substitution | /ˈlɪskɒf/ | nguyên tắc thay thế Liskov | "Square extending Rectangle violates Liskov substitution." |
| generalization | /ˌdʒenrələˈzeɪʃn/ | tổng quát hoá (mũi tên kế thừa trong UML) | "The generalization arrow points from the subclass to the superclass." |
| upcast / downcast | /ˈʌpkæst/ /ˈdaʊnkæst/ | ép kiểu lên / ép kiểu xuống | "An upcast is always safe; a downcast can throw ClassCastException." |
| field hiding | | field lớp con che field lớp cha | "Fields aren't polymorphic; a field with the same name just hides the parent's." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
