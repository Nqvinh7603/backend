---
title: "Kế thừa, đóng gói và đa hình: thêm loại mới mà không sửa code cũ"
description: "Vì sao thêm một loại khách hàng lại phải sửa chín file: đặt hành vi vào đúng kiểu bằng đa hình, giữ invariant bằng đóng gói, chọn composition trước kế thừa, overload và override chọn method thế nào, và cách duyệt cây class do AI viết."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [inheritance, encapsulation, polymorphism, dynamic-dispatch, method-overloading, downcasting]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · **3. Kế thừa, đóng gói, đa hình** · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

:::summary
```mermaid
flowchart LR
  C["Người gọi:<br/>policy.feeFor(amount)"] --> I{{"FeePolicy"}}
  I --> F["FlatFee"]
  I --> P["PercentFee"]
  I --> N["NoFee"]
  I -.-> X["Loại mới:<br/>thêm class, không sửa người gọi"]
```

- Hành vi nằm ngoài kiểu (chuỗi `if` theo loại) thì mỗi loại mới phải sửa mọi chỗ rẽ nhánh.
- **Đa hình**: một lời gọi, mỗi kiểu tự chạy bản của mình; **đóng gói**: object tự giữ invariant.
- Kế thừa là liên kết chặt nhất; mặc định dùng interface và composition, chỉ `extends` khi lớp con thay được lớp cha (Liskov).
- Overload chọn lúc biên dịch theo kiểu **khai báo**; override chọn lúc chạy theo kiểu **thật**.
- Field và method `static` không đa hình, chỉ bị che; `list.remove(1)` trên `List<Integer>` xoá theo vị trí.

**Đọc tiếp nếu:** code của bạn có `if (type == ...)` lặp ở nhiều file, hoặc bạn sắp duyệt một cây `extends` do AI sinh.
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
| `super(...)` | Gọi constructor lớp cha; trước Java 25 phải là lệnh đầu tiên |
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

## 1. Vấn đề thật

Phí chuyển tiền tính bằng `if (tier == STANDARD) ... else if (tier == PREMIUM) ...` ở 9 file. Thêm hạng `CORPORATE`, AI sửa 8 file và báo xong. File thứ 9, phần xuất hoá đơn, rơi vào `else` trả phí 0: 1.200 giao dịch miễn phí trong một tuần.

## 2. Vì sao code cũ phải sửa

**Ý chính:** hành vi theo loại nằm **ngoài** kiểu thì mỗi loại mới phải sửa mọi chỗ rẽ nhánh; đặt nó **vào** kiểu thì thêm loại chỉ thêm một chỗ.

```mermaid
flowchart TB
  subgraph Ngoai["Hành vi ngoài kiểu"]
    T["Loại mới"] --> F1["FeeService: if/else"]
    T --> F2["Invoice: if/else"]
    T --> F3["Report: if/else"]
  end
  subgraph Trong["Hành vi trong kiểu"]
    T2["Loại mới"] --> K["class CorporateFee<br/>implements FeePolicy"]
    G["Mọi người gọi"] --> I["policy.feeFor()"]
  end
```

Ba ý tưởng của OOP giải đúng bài này, và đều không riêng Java:

| Ý tưởng | Làm gì | Ở ngôn ngữ khác |
| --- | --- | --- |
| **Đa hình** (polymorphism) | một lời gọi, mỗi kiểu chạy bản của mình | Go: interface ngầm; Rust: trait; TypeScript: interface theo cấu trúc |
| **Đóng gói** (encapsulation) | object tự giữ invariant, không để logic rơi ra ngoài | Go: field chữ thường; module ẩn chi tiết |
| **Kế thừa** (inheritance) | lớp con tái dùng code lớp cha, quan hệ "is-a" | Go và Rust **không có** kế thừa class, chỉ có interface và nhúng (composition) |

Kế thừa chỉ là một cách để có đa hình, và là cách gắn chặt nhất: lớp con phụ thuộc chi tiết cài đặt của lớp cha (*fragile base class*).

## 3. Mô hình tư duy

**Ý chính:** hỏi "hành vi này thay đổi theo loại nào, và ai sở hữu tập loại đó"; rồi chọn cách gắn lỏng nhất mà đủ.

Thứ tự chọn: interface + composition → `sealed` + `switch` đủ trường hợp → `extends` class trừu tượng → `extends` class cụ thể.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Interface + mỗi loại một class | hành vi thuộc về loại, tập loại mở (plugin, strategy) | chỉ có một cài đặt "để sau này mở rộng" |
| `sealed` + `switch` pattern | tập loại đóng, logic thuộc nơi xử lý (map sang HTTP, DTO) | người ngoài cần thêm loại |
| Composition (bọc và uỷ quyền) | tái dùng hành vi của class có sẵn | thật sự là "is-a" và cần đa hình |
| `extends` | đúng "is-a" **và** lớp con thay được cha ở mọi chỗ (Liskov) | chỉ để tái dùng vài method; lớp cha có setter mà con phải ràng buộc |
| Chuỗi `instanceof` | ở biên: `equals(Object)`, phân loại exception | logic nghiệp vụ rải nhiều nơi |

Hai câu cần thuộc khi đọc một lời gọi: **kiểu khai báo** (bên trái `=`) quyết định *được gọi* method nào và overload nào; **kiểu thật** của object quyết định bản override nào chạy.

## 4. Trong Java

**Ý chính:** interface cho đa hình, `record` cho từng loại, method nghiệp vụ giữ invariant; người gọi không biết loại cụ thể.

```java
interface FeePolicy { BigDecimal feeFor(BigDecimal amount); }

record FlatFee(BigDecimal fee) implements FeePolicy {
    public BigDecimal feeFor(BigDecimal amount) { return fee; }
}

record PercentFee(BigDecimal rate) implements FeePolicy {
    public BigDecimal feeFor(BigDecimal amount) {
        return amount.multiply(rate).setScale(2, RoundingMode.HALF_UP);
    }
}

class Account {                                       // đóng gói: invariant ở một chỗ
    private BigDecimal balance = BigDecimal.ZERO;

    void withdraw(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new IllegalStateException("insufficient");
        balance = balance.subtract(amount);
    }
}

// Người gọi: thêm loại phí mới không sửa dòng này
BigDecimal total = amount.add(policy.feeFor(amount));
```

Ngôn ngữ khác: Go dùng interface ngầm và nhúng struct; C# phải ghi `virtual`/`override` vì method mặc định không ảo; TypeScript không cần `implements`. Code trong bài đã chạy trên JDK 21.

::::deep[Bốn tính chất của OOP]
**Ý chính:** đóng gói, kế thừa, đa hình và trừu tượng; bài này nói ba cái đầu, trừu tượng ở [phần 4](/posts/abstract-class-va-interface).

```mermaid
flowchart LR
  OOP((OOP)) --> E[Đóng gói<br/>giấu trạng thái, lộ hành vi]
  OOP --> I[Kế thừa<br/>tái sử dụng, quan hệ is-a]
  OOP --> P[Đa hình<br/>một lời gọi, nhiều cách thực thi]
  OOP --> A[Trừu tượng<br/>chỉ lộ cái cần thiết]
```
::::

::::deep[Kế thừa (inheritance)]
**Ý chính:** lớp con mở rộng lớp cha theo quan hệ **"is-a"** (`Dog` là một `Animal`); Java chỉ cho kế thừa một class, và nên dùng dè dặt.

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
        super(name);                 // trước Java 25: phải là lệnh đầu tiên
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
| `super(...)` / `super.method()` | Gọi constructor / phiên bản method của lớp cha; không viết thì compiler chèn `super()` không tham số |
| Field `private` của cha | Vẫn *tồn tại* trong object con, nhưng con chỉ truy cập qua method `public`/`protected` |
| Đơn kế thừa | Một `extends`, nhiều `implements`; mọi class ngầm kế thừa `java.lang.Object` |

:::pitfall[Kế thừa class cụ thể khiến lớp con phụ thuộc vào chi tiết cài đặt của lớp cha]{level=mid}
Đây là *fragile base class*: sửa nội bộ lớp cha là lớp con vỡ.

- `class InstrumentedSet extends HashSet` override cả `add` lẫn `addAll` để đếm; `addAll` của `HashSet` gọi `add` bên trong, nên mỗi phần tử bị đếm hai lần.
- `Stack extends Vector` trong JDK: `Stack` lộ cả `add(index, e)`, phá LIFO.
:::

:::tradeoff[Composition hay inheritance]{level=mid}
**Ưu tiên composition** (bọc một object và uỷ quyền cho nó). Chỉ kế thừa khi thật sự "is-a" và tuân thủ **Liskov Substitution Principle**: mọi chỗ dùng lớp cha đều thay được bằng lớp con mà không sai hành vi.
:::
::::

::::deep[Chi tiết quy tắc kế thừa]
- Constructor **không được kế thừa**. `final class` (ví dụ `String`) không ai kế thừa được; `final` method không override được.
- `this` trỏ tới object hiện tại.
- Lớp cha không có constructor không tham số mà lớp con không gọi `super(...)` phù hợp thì lỗi biên dịch; lớp con tự khai báo constructor.
- Đơn kế thừa để tránh "vấn đề kim cương".
- Thành viên `static` được kế thừa (gọi qua tên lớp con) nhưng không có đa hình.
- Từ Java 25 (JEP 513), được đặt một số lệnh *trước* `super(...)`, ví dụ kiểm tra tham số. Các lệnh này không được dùng `this`, trừ việc gán giá trị cho field của chính class đó.
- Lời khuyên "đừng kế thừa tuỳ tiện" là đúng, vì hai ví dụ trên. Phản ví dụ nổi tiếng cho Liskov: `Square extends Rectangle` (ngay dưới).
::::
::::deep[Ví dụ: cây tứ giác và giới hạn của "is-a"]
**Ý chính:** "is-a" trong toán chưa đủ cho một cây class an toàn: toán nói về **tính chất**, class còn mang **hành vi** thay đổi trạng thái.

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

:::pitfall[Mũi tên kế thừa trong UML chỉ từ lớp con lên lớp cha]{level=junior}
Generalization là đường liền với **tam giác rỗng ở phía lớp cha**, đi từ `Square` tới `Rectangle`, vì `extends` nằm trong code lớp con. Vẽ từ cha xuống con là sơ đồ phân loại, không phải UML.
:::

:::pitfall[`Square extends Rectangle` vi phạm Liskov khi hình có setter]{level=mid}
`Rectangle` có `setWidth`/`setHeight` độc lập thì `Square` buộc phải đổi cả hai cạnh, nên code đúng cho `Rectangle` sai khi nhận `Square`:

```java
static void stretch(Rectangle r) {
    r.setWidth(5);
    r.setHeight(4);
    assert r.area() == 20;   // với Square: setHeight(4) đổi luôn chiều rộng, area() = 16
}
```

Sửa: làm hình **bất biến** (record, "đổi kích thước" trả về object mới), hoặc cùng implement `sealed interface Shape` thay vì kế thừa nhau.
:::
::::

::::deep[Phiên bản an toàn: sealed interface và record (đã chạy trên JDK 21)]
Cây trong hình: tứ giác là gốc; hình bình hành là tứ giác; hình chữ nhật và hình thoi là hình bình hành; hình vuông là hình chữ nhật. Mũi tên đi từ lớp con lên lớp cha: lớp con biết lớp cha, lớp cha không biết lớp con. Không còn thao tác thay đổi trạng thái thì "hình vuông là hình chữ nhật" lại an toàn.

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
::::deep[Đóng gói (encapsulation)]
**Ý chính:** giấu trạng thái, chỉ cho tác động qua method có kiểm soát, để object luôn giữ *invariant* (ví dụ "số dư không âm").

:::pitfall[Getter/setter cho mọi field không phải là đóng gói]{level=mid}
Field `private` mà có setter cho mọi field thì **không khác gì public field**. Đóng gói thật là đưa *hành vi* vào object (*tell, don't ask*):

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

Tương tự, cách tính diện tích phải **thuộc về class của hình**, không nằm trong chuỗi `if (shape is Circle) ... else if (shape is Square) ...` bên ngoài. Đó là đa hình.
::::

::::deep[Đa hình (polymorphism)]
**Ý chính:** cùng một lời gọi, hành vi khác nhau tuỳ object; overloading chọn lúc biên dịch, overriding chọn lúc chạy.

| | Overloading (nạp chồng) | Overriding (ghi đè) |
| --- | --- | --- |
| Loại đa hình | Lúc biên dịch (static) | Lúc chạy (dynamic dispatch) |
| Signature | Cùng tên, **khác danh sách tham số** | **Cùng tên và cùng tham số**; kiểu trả về giống hoặc là kiểu con (covariant) |
| Chọn theo | Kiểu *khai báo* của đối số | Kiểu *thực tế* của object lúc chạy |
| `static`/`private`/`final` | Overload được | Không override được |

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

Thêm `Triangle` thì vòng lặp **không cần sửa**: **Open/Closed Principle**, mở để mở rộng, đóng với việc sửa đổi.

| Quy tắc override | Chi tiết |
| --- | --- |
| Signature | Chỉ gồm **tên và danh sách kiểu tham số**; kiểu trả về phải giống hoặc là kiểu con |
| `@Override` | Luôn ghi: gõ sai thì compiler báo, thay vì âm thầm tạo overload |

:::pitfall[Method static bị che (hiding) chứ không bị override]{level=mid}
Method `static` cùng signature ở lớp con chỉ **che** bản của cha; bản nào chạy phụ thuộc kiểu *khai báo*.

```java
class Parent { static String who() { return "Parent"; } }
class Child extends Parent { static String who() { return "Child"; } }
Parent p = new Child();
p.who();   // "Parent": static được chọn theo kiểu khai báo, không có dynamic dispatch
```
:::

:::pitfall[`list.remove(1)` trên `List<Integer>` xoá theo vị trí]{level=junior}
`remove(int index)` khớp chính xác hơn `remove(Object o)`, nên xoá phần tử **ở vị trí 1**. Xoá giá trị 1: `list.remove(Integer.valueOf(1))`.
:::
::::

::::deep[Quy tắc chọn overload và bên dưới dynamic dispatch]
Override không được thu hẹp access (cha `public` thì con không được `protected`), không được ném checked exception rộng hơn; method `private` không override được vì lớp con không nhìn thấy nó.

Overload có thể ở cùng class hoặc lớp con thêm phiên bản mới; override là lớp con định nghĩa lại method của lớp cha hoặc interface.

*Compile-time* là lúc `javac` (và IDE khi gạch đỏ) kiểm tra kiểu; *runtime* là lúc JVM chạy bytecode. Chọn overload, gọi method không tồn tại hay gán sai kiểu bị chặn khi biên dịch. Downcast sai hay `null` chỉ lộ ra lúc chạy (xem ba loại lỗi ở [Java cơ bản](/posts/hello-world-va-ba-loai-loi-java)).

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
::::deep[Upcasting, downcasting và `instanceof`]
**Ý chính:** **kiểu khai báo** (bên trái `=`) quyết định *được gọi* method nào, **kiểu thật** quyết định *bản nào chạy*; downcast sai ném `ClassCastException`.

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

| Thao tác | Khi nào hợp lệ |
| --- | --- |
| **Upcast** (con → cha) | Luôn hợp lệ, nhờ đó `List<Shape>` chứa được mọi hình |
| **Downcast** (cha → con) | Chỉ khi object thật sự là lớp con đó |

Từ **Java 16** (JEP 394), `instanceof` có pattern matching: kiểm tra và ép kiểu trong một bước.

```java
if (a instanceof Dog dog) {           // không cần dòng Dog dog = (Dog) a;
    dog.wagTail();
}
if (!(o instanceof String s)) return; // phủ định: từ đây trở xuống s đã dùng được
if (o instanceof String s && s.length() > 3) { ... }   // dùng được ngay trong điều kiện &&
```

:::tradeoff[Downcast nhiều nơi là dấu hiệu thiếu đa hình]{level=senior}
Chuỗi `if (x instanceof A) ... else if (x instanceof B) ...` rải khắp nơi nghĩa là hành vi nằm **ngoài** type.

- Tập lớp con mở: **đẩy hành vi vào type** (`shape.area()`).
- Tập đóng (`Success | Failure`): **sealed hierarchy + `switch` pattern matching** (Java 21), compiler kiểm tra đủ trường hợp.
- Ở biên (`equals(Object o)`, `Object` từ thư viện, phân loại exception) thì `instanceof` vẫn hợp lý.
:::
::::

::::deep[Field không có đa hình: ví dụ che field]
- Ép giữa hai class khác nhánh (`(String) dog`) thì compiler chặn ngay.
- Ép `null` sang kiểu nào cũng không lỗi, kết quả vẫn là `null`. `x instanceof T` trả về `false` khi `x` là `null`, không cần kiểm tra null riêng.
- Biến pattern chỉ tồn tại nơi điều kiện chắc chắn đúng.
- Thêm lớp con là phải sửa từng chuỗi `instanceof`.
- Sealed + `switch` hợp khi logic thuộc nơi xử lý (map sang HTTP response, DTO); thêm lớp con thì `switch` thiếu sẽ lỗi biên dịch. Quên sửa một chuỗi `instanceof` là sai âm thầm.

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

## 5. Làm việc với AI

**Ý chính:** AI hay chọn `extends` và chuỗi `if` theo loại vì sửa được ngay; bạn kiểm xem loại mới có buộc sửa code cũ không.

**Giao cho AI:** tách chuỗi `if`/`switch` theo loại thành interface và các class, đổi kế thừa sang composition, sinh test cho từng loại, liệt kê mọi chỗ rẽ nhánh theo một enum (`grep`).

**Tự kiểm trong code AI viết:**

- [ ] Thêm một loại mới chỉ thêm file, không sửa người gọi; tìm `instanceof` và `switch` theo loại trên cả repo.
- [ ] Mỗi `extends` là đúng "is-a" và lớp con không thu hẹp điều lớp cha hứa (không ném lỗi mới, không chặn giá trị cha cho phép).
- [ ] Override method mà lớp cha gọi nội bộ thì có test cả hai đường (bẫy `addAll` gọi `add`).
- [ ] Mọi override có `@Override`.
- [ ] Không có setter cho trạng thái có quy tắc; getter không trả thẳng collection nội bộ (`List.copyOf`).
- [ ] Overload mới không đổi bản được gọi ở code cũ, nhất là với `null`, `int`/`Integer`, varargs.
- [ ] `switch` trên `sealed` không có `default`, để compiler báo khi thêm loại.

**Prompt mẫu:**

```text
Refactor phần tính phí bên dưới: thay chuỗi if/else theo Tier bằng interface FeePolicy
và mỗi hạng một record. Không dùng extends class cụ thể. Giữ nguyên kết quả: viết test
so sánh hàm cũ và mới cho mọi hạng với các mức tiền 0, 1, 199999, 200000, 10000000.
Sau đó liệt kê mọi file còn rẽ nhánh theo Tier (grep), kể cả template và báo cáo.
```

## 6. Bài tập thời AI

**Ý chính:** luyện nhận ra kế thừa phá hành vi, chỗ nên đặt hành vi vào kiểu, và overload nào thật sự chạy.

### Bài 1: Duyệt một class "chỉ thêm đếm"

AI viết class đếm số phần tử từng thêm vào set, mô tả PR: "Kế thừa `HashSet` để tái dùng code, chỉ thêm một bộ đếm". Tìm lỗi, nêu test chứng minh, sửa.

```java
class CountingSet<E> extends HashSet<E> {
    private int addCount = 0;

    @Override public boolean add(E e) { addCount++; return super.add(e); }

    @Override public boolean addAll(Collection<? extends E> c) {
        addCount += c.size();
        return super.addAll(c);
    }

    int addCount() { return addCount; }
}
```

::::deep[Lời giải Bài 1]
`HashSet.addAll` (kế thừa từ `AbstractCollection`) gọi `add` cho từng phần tử, mà `add` đã bị override để đếm. Test: `addAll(List.of("a", "b", "c"))` rồi kiểm `addCount() == 3`; thực tế ra **6**, `size()` vẫn là 3. Mình đã chạy trên JDK 21.

Đây là *fragile base class*: lớp con phụ thuộc chi tiết cài đặt "`addAll` gọi `add`" mà tài liệu không hứa giữ. Bỏ override `addAll` thì đúng hôm nay, nhưng hỏng nếu bản JDK sau đổi cài đặt.

Sửa bằng **composition**: class bọc một `Set<E>` (nhận từ constructor), implement `Set<E>` hoặc chỉ lộ đúng các method cần, và uỷ quyền mọi lời gọi; đếm ở lớp bọc. Lớp bọc không phụ thuộc việc `addAll` bên trong gọi gì.
::::

### Bài 2: Chọn giữa hai thiết kế

Thêm hạng `CORPORATE` vào phí chuyển tiền. AI đưa hai phương án. (A) Interface `FeePolicy`, mỗi hạng mang một policy, người gọi chỉ gọi `policy.feeFor(amount)`. (B) `sealed interface Tier` với các `record`, và `FeeService` dùng `switch` đủ trường hợp, không `default`. Chọn một, nêu lý do và điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Cả hai đều sửa được lỗi ở mục 1; khác nhau ở **trục nào hay thay đổi**.

- **Chọn A** khi phí là hành vi của chính hạng đó và tập hạng có thể mở rộng từ ngoài (cấu hình, plugin, team khác thêm). Thêm hạng không sửa code cũ. Nhược: thêm một *thao tác* mới (ví dụ hạn mức) phải sửa mọi policy.
- **Chọn B** khi tập hạng do bạn sở hữu và ít đổi, còn logic thuộc về nơi xử lý (tính phí, map sang hoá đơn, báo cáo đều là các `switch` riêng). Thêm hạng thì compiler chỉ ra mọi `switch` chưa xử lý, đúng chỗ file thứ 9 bị sót. Thêm thao tác mới chỉ là thêm một `switch`.
- Điều cần tránh là phương án thứ ba AI hay viết: `switch` có `default` hoặc chuỗi `if`/`else` không `sealed`. Thêm hạng mới vẫn biên dịch và rơi vào nhánh mặc định, im lặng.
::::

### Bài 3: Chọn trong ba đề xuất của AI

Cần xoá **giá trị** 1 khỏi `List<Integer> ids = new ArrayList<>(List.of(1, 5, 7, 1))`. AI đề xuất: (a) `ids.remove(1)`; (b) `ids.remove(Integer.valueOf(1))`; (c) `ids.removeIf(id -> id == 1)`. Mỗi cách cho ra list nào; chọn cách nào cho yêu cầu "xoá mọi id bị chặn"?

::::deep[Lời giải Bài 3]
Chạy trên JDK 21:

```text
(a) ids.remove(1)                    -> [1, 7, 1]   xoá phần tử ở VỊ TRÍ 1 (số 5)
(b) ids.remove(Integer.valueOf(1))   -> [5, 7, 1]   xoá lần xuất hiện ĐẦU TIÊN của giá trị 1
(c) ids.removeIf(id -> id == 1)      -> [5, 7]      xoá MỌI giá trị 1
```

(a) sai vì overload được chọn lúc biên dịch: `remove(int index)` khớp chính xác với đối số `int`, thắng `remove(Object o)` vốn cần boxing. "Xoá mọi id bị chặn" thì chọn (c); `id == 1` an toàn vì `id` được unbox thành `int` trước khi so sánh. Nếu so hai `Integer` với nhau thì phải dùng `equals`.
::::

::::deep[Lab 05: đề `Person` → `Employee` → `Manager`]
Code đã chạy thử trên JDK 21. Đề: ba lớp xếp tầng.

- `Person`: tên, tuổi, constructor, getter/setter, method tự giới thiệu.
- `Employee` kế thừa `Person`: thêm mã nhân viên và lương. Constructor gọi `super(name, age)`. Override phần giới thiệu để in thêm mã và lương. Hai phiên bản tính lương: không tham số trả về lương, có tham số thưởng trả về lương cộng thưởng.
- `Manager` kế thừa `Employee`: thêm phòng ban, override phần giới thiệu nhưng tái dùng bản của lớp cha.
- `main`: tạo quản lý 25 tuổi, mã M001, lương 2000, phòng Sales; gọi phần giới thiệu và cả hai phiên bản tính lương (thưởng 500).
::::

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
            super(name, age);                                  // JDK 21: phải là lệnh đầu tiên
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

- `super(name, age)` phải là lệnh đầu tiên (đến Java 24; từ Java 25 được đặt trước nó các lệnh không dùng `this`). `Person` không có constructor không tham số, nên thiếu dòng này là lỗi biên dịch (compiler chỉ chèn ngầm `super()` không tham số).
- `super.introduce()` tạo chuỗi `Manager` → `Employee` → `Person`: mỗi tầng chỉ in phần của mình, không chép code.
- Hai `calculateSalary` là **overload** (khác tham số, chọn lúc biên dịch). `introduce` là **override** (chọn lúc chạy), nên `Person p = m; p.introduce()` vẫn in phòng ban.
- `calculateSalary(bonus)` gọi `calculateSalary()` thay vì đọc thẳng field `salary`. Nếu lớp con override lương cơ bản (ví dụ quản lý nhận 110%), bản có thưởng tự đúng theo.

Góp ý của senior:

- `Person → Employee → Manager` là ví dụ kinh điển nhưng hay sai ngoài đời. "Quản lý" là **vai trò** có thể đổi (thăng chức), không phải kiểu cố định. Java không đổi được class của object đang sống, nên thăng chức nghĩa là tạo object mới và mất identity.
- Thiết kế bền hơn: `Employee` giữ một field `Position` hoặc `Role` (composition).
- `introduce()` in thẳng ra console là trộn logic với trình bày; trả về `String` hoặc override `toString()` thì mới test được.
- Lương dùng `BigDecimal`, thưởng âm bị chặn.
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026.

- [JEP 394: Pattern Matching for instanceof](https://openjdk.org/jeps/394) (JDK 16).
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441) (JDK 21).
- [JEP 513: Flexible Constructor Bodies](https://openjdk.org/jeps/513) (JDK 25): lệnh trước `super(...)` không được dùng `this`, trừ việc gán field của chính class.
- [JLS §15.12.2: chọn method lúc biên dịch](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.12.2) (ba pha: không boxing/varargs, có boxing, có varargs).
- [JLS §8.4.8: kế thừa, override và hiding](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html#jls-8.4.8).
::::

## Ghi nhớ

- [ ] Nhận ra hành vi nằm ngoài kiểu (chuỗi `if` theo loại lặp nhiều file) và chuyển nó vào kiểu bằng đa hình.
- [ ] Vì sao ưu tiên composition, kèm ví dụ `InstrumentedSet` và `Stack extends Vector`.
- [ ] Vì sao `Square extends Rectangle` vi phạm Liskov, và khi nào lại chấp nhận được.
- [ ] Overload và override: chọn lúc nào, dựa vào kiểu nào; thứ tự widening → boxing → varargs và bẫy `list.remove(1)`.
- [ ] Static và field chỉ bị che, không đa hình; khi nào downcast an toàn.
- [ ] Chọn giữa interface mở và `sealed` + `switch` theo trục hay thay đổi.
- [ ] Duyệt cây class AI viết: loại mới có buộc sửa code cũ không, lớp con có thay được lớp cha không.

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
