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

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · **3. Kế thừa, đóng gói, đa hình** · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. UML, quan hệ giữa class](/posts/lap-trinh-huong-doi-tuong-phan-2) · [6. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

Kế thừa giúp tái dùng code, đa hình giúp thêm một loại mới mà không sửa code cũ, đóng gói giữ cho object luôn ở trạng thái hợp lệ. Dùng sai thì ngược lại: cây kế thừa sâu khiến một thay đổi nhỏ ở lớp cha phá hỏng lớp con, còn setter cho mọi field làm logic nghiệp vụ rơi vãi khắp nơi.

Phần này nói về ba trong bốn tính chất OOP, từ cú pháp (`extends`, `super`, `@Override`) tới cách JVM chọn method lúc chạy và những bẫy hay gặp khi phỏng vấn. Nên đọc [phần 1](/posts/lap-trinh-huong-doi-tuong) trước (class, constructor, access modifier). Tính chất thứ tư, trừu tượng, cùng thứ tự khởi tạo object nằm ở [phần 4](/posts/abstract-class-va-interface).

## 1. Bốn tính chất của OOP

```mermaid
flowchart LR
  OOP((OOP)) --> E[Đóng gói<br/>giấu trạng thái, lộ hành vi]
  OOP --> I[Kế thừa<br/>tái sử dụng, quan hệ is-a]
  OOP --> P[Đa hình<br/>một lời gọi, nhiều cách thực thi]
  OOP --> A[Trừu tượng<br/>chỉ lộ cái cần thiết]
```

Bài này đi qua kế thừa, đóng gói và đa hình; trừu tượng (abstract class, interface) ở [phần 4](/posts/abstract-class-va-interface).

## 2. Kế thừa (inheritance)

Kế thừa cho phép tạo class mới (subclass) dựa trên và mở rộng một class có sẵn (superclass). Quan hệ giữa chúng là **"is-a"**: `Dog` là một `Animal`.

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

- `super(...)` gọi constructor của lớp cha; `super.method()` gọi phiên bản method của lớp cha. Nếu bạn không viết, compiler tự chèn `super()` không tham số. Khi lớp cha không có constructor không tham số thì sẽ lỗi biên dịch. Từ Java 25 (JEP 513), được phép đặt một số lệnh *trước* `super(...)`, ví dụ để kiểm tra tham số, miễn là không đụng tới `this`.
- `this` trỏ tới object hiện tại.
- Lớp con **không truy cập trực tiếp** được field `private` của lớp cha; phải đi qua method `public` hoặc `protected`. Field đó vẫn *tồn tại* bên trong object của lớp con.
- Java chỉ cho **đơn kế thừa class** (một class chỉ `extends` được một class), để tránh "vấn đề kim cương". Một class có thể `implements` nhiều interface.
- Mọi class đều ngầm kế thừa `java.lang.Object`.
- Constructor **không được kế thừa**: lớp con phải tự khai báo constructor và gọi `super(...)` phù hợp. Thành viên `static` thì được kế thừa (gọi được qua tên lớp con) nhưng không có đa hình.
- `final class` (ví dụ `String`) thì không ai kế thừa được. `final` method thì không override được.

**Đừng kế thừa tuỳ tiện.** Đây là lời khuyên đúng của slide, mình nói rõ lý do:

:::pitfall[Kế thừa class cụ thể khiến lớp con phụ thuộc vào chi tiết cài đặt của lớp cha]{level=mid}
- Kế thừa tạo **liên kết chặt nhất** giữa hai class: lớp con phụ thuộc vào chi tiết cài đặt của lớp cha (vấn đề *fragile base class*).
- Ví dụ kinh điển: `class InstrumentedSet extends HashSet` đếm số phần tử được thêm bằng cách override cả `add` lẫn `addAll`. Nhưng `addAll` của `HashSet` lại gọi `add` bên trong, nên mỗi phần tử bị đếm hai lần.
- `Stack extends Vector` trong JDK là một thiết kế tồi: `Stack` lộ ra cả `add(index, e)`, phá vỡ đặc tính LIFO.

:::

:::tradeoff[Composition hay inheritance]{level=mid}
- Nguyên tắc: **ưu tiên composition hơn inheritance** (xem [phần 5](/posts/lap-trinh-huong-doi-tuong-phan-2)). Chỉ kế thừa khi thực sự là "is-a" và tuân thủ **Liskov Substitution Principle**: mọi chỗ dùng lớp cha đều thay được bằng lớp con mà không sai hành vi. Ví dụ phản chứng nổi tiếng: `Square extends Rectangle`. `setWidth` của hình vuông phải đổi luôn chiều cao, nên code viết cho `Rectangle` bị sai khi nhận vào một `Square`.

:::

### Ví dụ: cây tứ giác và giới hạn của "is-a"

Slide minh hoạ kế thừa bằng một cây hình học quen thuộc: tứ giác là gốc; hình bình hành là một tứ giác; hình chữ nhật và hình thoi đều là hình bình hành; hình vuông là một hình chữ nhật. Vẽ lại bằng UML class diagram:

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

Mỗi mũi tên đi **từ lớp con lên lớp cha**, đầu là tam giác rỗng chạm vào lớp cha: "lớp con biết lớp cha, lớp cha không biết lớp con".

:::pitfall[Mũi tên kế thừa trong UML chỉ từ lớp con lên lớp cha]{level=junior}
Hình cây tứ giác trong slide vẽ mũi tên từ cha xuống con (Tứ giác → Hình bình hành), giống sơ đồ "phân loại" hơn là UML. Trong UML class diagram, quan hệ generalization là đường liền với **tam giác rỗng ở phía lớp cha**, và mũi tên đi từ lớp con (`Square`) tới lớp cha (`Rectangle`). Lý do: lớp con phụ thuộc vào lớp cha (`extends` nằm trong code của lớp con), còn lớp cha không biết gì về các lớp con.
:::

Cây này đúng về mặt toán học, nhưng "is-a" trong toán chưa đủ để thành một cây class an toàn. Toán học nói về **tính chất** của hình (một hình vuông *thoả* mọi điều kiện của hình chữ nhật). Class thì còn mang **hành vi**, đặc biệt là hành vi thay đổi trạng thái.

:::pitfall[`Square extends Rectangle` vi phạm Liskov khi hình có setter]{level=mid}
Hình vuông là hình chữ nhật trong toán học, nhưng nếu `Rectangle` có `setWidth`/`setHeight` độc lập thì `Square` buộc phải đổi cả hai cạnh cùng lúc, và code viết đúng cho `Rectangle` bị sai khi nhận `Square`:

```java
static void stretch(Rectangle r) {
    r.setWidth(5);
    r.setHeight(4);
    assert r.area() == 20;   // với Square: setHeight(4) đổi luôn chiều rộng, area() = 16
}
```

Cách sửa: làm hình **bất biến** (record, không setter, "đổi kích thước" thì trả về object mới), hoặc cho các hình cùng implement một `sealed interface Shape` thay vì kế thừa nhau. Khi không còn hành vi thay đổi trạng thái, "hình vuông là hình chữ nhật" lại an toàn, vì không còn thao tác nào làm hỏng điều kiện hai cạnh bằng nhau.
:::

Phiên bản an toàn (đã chạy trên JDK 21):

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

## 3. Đóng gói (encapsulation)

Đóng gói là **giấu trạng thái bên trong** và chỉ cho bên ngoài tác động qua các method có kiểm soát. Nhờ vậy object luôn giữ được *invariant* (các ràng buộc luôn đúng).

:::pitfall[Getter/setter cho mọi field không phải là đóng gói]{level=mid}
Slide nói "dữ liệu nên private, truy cập qua getter/setter". Ý đó đúng nhưng chưa đủ. Một class `private` hết các field nhưng có setter cho mọi field thì về bản chất **không khác gì public field**. Đóng gói thật sự là đưa *hành vi* vào object (*tell, don't ask*):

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

Ví dụ trong slide: mỗi hình tính diện tích một kiểu, nên logic tính diện tích phải **thuộc về chính class của hình đó**, không nằm trong một hàm `if (shape is Circle) ... else if (shape is Square) ...` ở bên ngoài. Điều này dẫn thẳng sang đa hình.

## 4. Đa hình (polymorphism)

Đa hình nghĩa là cùng một lời gọi method nhưng hành vi khác nhau tuỳ đối tượng. Nhờ đó ta viết được code dùng chung cho nhiều loại object. Có hai dạng:

| | Overloading (nạp chồng) | Overriding (ghi đè) |
| --- | --- | --- |
| Loại đa hình | Lúc biên dịch (static) | Lúc chạy (dynamic dispatch) |
| Vị trí | Cùng class, hoặc lớp con thêm phiên bản mới | Lớp con định nghĩa lại method của lớp cha hoặc interface |
| Signature | Cùng tên, **khác danh sách tham số** | **Cùng tên và cùng tham số**; kiểu trả về giống hoặc là kiểu con (covariant) |
| Chọn phiên bản dựa vào | Kiểu *khai báo* của các đối số | Kiểu *thực tế* của object lúc chạy |
| `static`/`private`/`final` | Overload được | Không override được |

*Compile-time* là lúc `javac` (và IDE khi gạch đỏ) kiểm tra kiểu; *runtime* là lúc JVM chạy bytecode. Vì vậy chọn overload, gọi method không tồn tại hay gán sai kiểu bị chặn ngay khi biên dịch, còn downcast sai hay `null` chỉ lộ ra lúc chạy (xem ba loại lỗi ở [Java cơ bản](/posts/hello-world-va-ba-loai-loi-java)).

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

Thêm `Triangle` thì vòng lặp kia **không cần sửa gì**. Đó là **Open/Closed Principle**: mở để mở rộng, đóng với việc sửa đổi.

Vài lưu ý chi tiết về override, có chỗ slide nói chưa chuẩn:

- Signature của method theo đặc tả Java chỉ gồm **tên và danh sách kiểu tham số**. Kiểu trả về không thuộc signature, nhưng khi override thì kiểu trả về phải giống hoặc là kiểu con của kiểu trả về gốc (covariant return).
- Method override không được thu hẹp access (lớp cha `public` thì lớp con không được để `protected`), và không được ném thêm checked exception rộng hơn.
- Luôn ghi `@Override`. Nếu gõ sai tên hoặc sai tham số, compiler sẽ báo lỗi thay vì âm thầm tạo ra một overload.
- Method `private` không override được, vì lớp con không nhìn thấy nó.

:::pitfall[Method static bị che (hiding) chứ không bị override]{level=mid}
- Method `static` được kế thừa nhưng **không override** được. Khai báo một method static cùng signature ở lớp con thì gọi là **hiding** (che): phiên bản nào được gọi phụ thuộc vào kiểu *khai báo*, không phụ thuộc kiểu thật của object.

```java
class Parent { static String who() { return "Parent"; } }
class Child extends Parent { static String who() { return "Child"; } }
Parent p = new Child();
p.who();   // "Parent": static được chọn theo kiểu khai báo, không có dynamic dispatch
```

:::

:::pitfall[`list.remove(1)` trên `List<Integer>` xoá theo vị trí]{level=junior}
Bẫy overload hay gặp: `list.remove(1)` với `List<Integer>` sẽ xoá phần tử **ở vị trí 1**, vì `remove(int index)` khớp chính xác hơn `remove(Object o)`. Muốn xoá giá trị 1 thì phải viết `list.remove(Integer.valueOf(1))`.

:::

:::pitfall[Overload được chọn theo ba bước: widening, rồi boxing, rồi varargs]{level=mid}
Khi nhiều overload cùng khớp, compiler tìm theo thứ tự: (1) khớp chính xác hoặc nới rộng kiểu nguyên thuỷ (`int` → `long`), (2) mới tới boxing/unboxing, (3) cuối cùng là varargs. Trong cùng một bước, nó chọn bản **cụ thể nhất**.

```java
static void m(long x)    { }   // m(5) chọn bản này: widening thắng boxing
static void m(Integer x) { }
static void k(Integer x) { }   // k(5) chọn bản này: boxing thắng varargs
static void k(int... x)  { }
static void n(Object o)  { }
static void n(String s)  { }   // n(null) chọn String: cụ thể nhất
// Có cả p(String) và p(Integer) thì p(null) là lỗi: reference to p is ambiguous
```

Không overload được chỉ bằng kiểu trả về (`int add(int, int)` và `double add(int, int)` là lỗi trùng method), vì từ lời gọi `add(1, 2)` compiler không biết cần bản nào. Thêm một overload vào API public có thể âm thầm đổi bản được gọi ở code cũ khi code đó được biên dịch lại.
:::

:::til[JIT khiến lời gọi ảo đơn hình gần như không tốn chi phí]{level=senior}
**Bên dưới hoạt động thế nào?** Lời gọi method thường của instance được biên dịch thành lệnh `invokevirtual`. Mỗi class có một **vtable** (bảng method ảo); lúc chạy, JVM tra bảng này theo class thật của object. JIT còn tối ưu tiếp: nếu tại một chỗ gọi chỉ từng gặp một class (monomorphic call site), nó inline luôn method đó, nên đa hình gần như không tốn chi phí.

:::

### Upcasting, downcasting và `instanceof`

Một biến tham chiếu có hai "kiểu" cần phân biệt:

- **Kiểu khai báo** (compile-time type): kiểu ghi bên trái dấu `=`. Compiler dựa vào nó để quyết định bạn **được phép gọi** những method nào.
- **Kiểu thật** (runtime type): class của object nằm trên heap. JVM dựa vào nó để chọn **phiên bản** của method được override.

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

- **Upcast** (con → cha) luôn hợp lệ vì `Dog` là một `Animal`. Đây là thứ giúp `List<Shape>` chứa được mọi hình.
- **Downcast** (cha → con) chỉ đúng khi object thật sự là lớp con đó. Sai thì JVM ném `ClassCastException` lúc chạy. Ép `null` sang bất kỳ kiểu nào thì không lỗi, kết quả vẫn là `null`.
- Ép giữa hai class không cùng nhánh kế thừa (`(String) dog`) thì compiler chặn ngay.
- `x instanceof T` trả về `false` khi `x` là `null`, nên không cần kiểm tra null riêng.

Từ **Java 16** (JEP 394), `instanceof` có pattern matching: kiểm tra và ép kiểu trong một bước, biến chỉ tồn tại ở nơi điều kiện chắc chắn đúng.

```java
if (a instanceof Dog dog) {           // không cần dòng Dog dog = (Dog) a;
    dog.wagTail();
}
if (!(o instanceof String s)) return; // phủ định: từ đây trở xuống s đã dùng được
if (o instanceof String s && s.length() > 3) { ... }   // dùng được ngay trong điều kiện &&
```

:::tradeoff[Downcast nhiều nơi là dấu hiệu thiếu đa hình]{level=senior}
Một chuỗi `if (x instanceof A) ... else if (x instanceof B) ...` rải khắp code nghĩa là hành vi đang nằm **ngoài** type. Thêm một lớp con mới thì phải đi tìm và sửa từng chuỗi `if`, quên một chỗ là sai âm thầm.

- **Đẩy hành vi vào type**: thêm method abstract (`shape.area()`) để dynamic dispatch tự chọn. Hợp khi tập lớp con mở và hành vi thuộc về chính object.
- **Sealed hierarchy + `switch` pattern matching** (Java 21): hợp khi tập trường hợp đóng (`Success | Failure`) và logic thuộc về nơi xử lý (mapping sang HTTP response, sang DTO). Compiler kiểm tra đủ trường hợp, thêm lớp con mới thì mọi `switch` thiếu sẽ lỗi biên dịch.
- `instanceof` vẫn hợp lý ở biên hệ thống: `equals(Object o)`, xử lý `Object` nhận từ thư viện, phân loại exception.
:::

:::pitfall[Field không có đa hình: truy cập field theo kiểu khai báo]{level=mid}
Chỉ method instance mới được chọn theo kiểu thật. **Field** thì được chọn theo kiểu **khai báo**. Lớp con khai báo field trùng tên chỉ **che** (hide) field của lớp cha, object lúc đó có hai field riêng biệt.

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

Cách tránh: để field `private` và truy cập qua method, đừng đặt field trùng tên giữa cha và con.
:::

## Bài tập

Đề đã viết lại ngắn gọn. Code đã chạy thử trên JDK 21.

### 1. Lab 05: `Person` → `Employee` → `Manager`

**Đề (diễn giải):** ba lớp xếp tầng. `Person` có tên, tuổi, constructor, getter/setter và method tự giới thiệu. `Employee` kế thừa `Person`, thêm mã nhân viên và lương; constructor gọi `super(name, age)`; override phần giới thiệu để in thêm mã và lương; có hai phiên bản tính lương: không tham số thì trả về lương, có tham số thưởng thì trả về lương cộng thưởng. `Manager` kế thừa `Employee`, thêm phòng ban, override phần giới thiệu nhưng tái dùng bản của lớp cha. Trong `main`, tạo một quản lý 25 tuổi, mã M001, lương 2000, phòng Sales; gọi phần giới thiệu và cả hai phiên bản tính lương (thưởng 500).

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

- `super(name, age)` phải là lệnh đầu tiên của constructor. `Person` không có constructor không tham số, nên thiếu dòng này là lỗi biên dịch (compiler chỉ chèn ngầm `super()` không tham số).
- `super.introduce()` tạo thành chuỗi `Manager` → `Employee` → `Person`: mỗi tầng chỉ in phần của mình, không chép lại code.
- Hai `calculateSalary` là **overload**: khác danh sách tham số, chọn lúc biên dịch. `introduce` là **override**: chọn lúc chạy, nên `Person p = m; p.introduce()` vẫn in cả phòng ban.
- `calculateSalary(bonus)` gọi `calculateSalary()` thay vì đọc thẳng field `salary`. Nếu một lớp con override cách tính lương cơ bản (ví dụ quản lý nhận 110% như một bài tập override khác trong tài liệu), bản có thưởng tự đúng theo.

Một senior sẽ góp ý: cây `Person → Employee → Manager` là ví dụ kinh điển nhưng hay sai ngoài đời. "Quản lý" là một **vai trò** có thể thay đổi (thăng chức), không phải kiểu cố định của object, mà Java không đổi được class của một object đang sống: thăng chức nghĩa là tạo object mới và mất identity. Thiết kế bền hơn là `Employee` giữ một field `Position` hoặc `Role` (composition, xem [phần 5](/posts/lap-trinh-huong-doi-tuong-phan-2)). Ngoài ra, `introduce()` in thẳng ra console trộn logic với trình bày; trả về `String` hoặc override `toString()` thì mới test được. Lương dùng `BigDecimal`, thưởng âm bị chặn.

## Câu hỏi phỏng vấn

### Junior

:::interview[Bốn tính chất của OOP là gì? Mỗi tính chất cho một ví dụ.]{level=junior}
Đóng gói: `Account.withdraw()` tự kiểm tra số dư. Kế thừa: `Dog extends Animal`. Đa hình: `shape.area()` chạy đúng phiên bản theo kiểu thật của object. Trừu tượng: code phụ thuộc vào interface `PaymentGateway` mà không cần biết bên dưới là Stripe hay VNPay.
:::

:::interview[Java có đa kế thừa không? `super` dùng để làm gì?]{level=junior}
Một class chỉ `extends` được một class (tránh "vấn đề kim cương" khi hai lớp cha có trạng thái hoặc cài đặt trùng nhau), nhưng `implements` được nhiều interface. `super(...)` gọi constructor của lớp cha và phải là lệnh đầu tiên trong constructor; nếu không viết, compiler chèn `super()` không tham số. `super.method()` gọi phiên bản của lớp cha từ trong bản override. Constructor không được kế thừa, nên lớp con luôn phải tự khai báo constructor của mình.
:::

### Mid

:::interview[Overloading và overriding khác nhau thế nào? Method static có override được không?]{level=mid}
Overloading là cùng tên nhưng khác tham số, được chọn lúc biên dịch theo kiểu khai báo của đối số. Overriding là lớp con định nghĩa lại method có cùng signature, được chọn lúc chạy theo kiểu thật của object. Method static không override được mà chỉ bị *che* (hiding): phiên bản nào được gọi phụ thuộc kiểu khai báo của biến.
:::

:::interview[`Animal a = new Dog();` thì `a` gọi được những method nào? Downcast khi nào an toàn?]{level=mid}
Kiểu khai báo `Animal` quyết định gọi được method nào (không gọi được `wagTail()` riêng của `Dog`), kiểu thật `Dog` quyết định phiên bản nào chạy (`a.sound()` chạy bản của `Dog`). Field thì không đa hình: `a.name` đọc field khai báo trong `Animal`. Downcast chỉ an toàn khi object thật sự là kiểu đích, nếu không sẽ có `ClassCastException`; kiểm tra bằng `instanceof`, từ Java 16 viết gọn `if (a instanceof Dog d)`. `instanceof` với `null` trả về `false`.
:::

:::interview[Khi nhiều overload cùng khớp với một lời gọi, compiler chọn bản nào?]{level=mid}
Compiler tìm theo ba bước: khớp chính xác hoặc nới rộng kiểu nguyên thuỷ, rồi mới tới boxing/unboxing, cuối cùng là varargs; trong cùng một bước, chọn bản cụ thể nhất. Ví dụ có `m(long)` và `m(Integer)` thì `m(5)` gọi `m(long)`; có `n(Object)` và `n(String)` thì `n(null)` gọi `n(String)`; có `p(String)` và `p(Integer)` thì `p(null)` là lỗi ambiguous. Tất cả dựa trên kiểu khai báo của đối số, không phải kiểu thật lúc chạy, và không overload được chỉ bằng kiểu trả về.
:::

### Senior

:::interview["Favor composition over inheritance" nghĩa là gì? Cho ví dụ kế thừa gây hại.]{level=senior}
Kế thừa buộc lớp con phụ thuộc vào chi tiết cài đặt của lớp cha (fragile base class). Ví dụ: class đếm phần tử kế thừa `HashSet` bị đếm trùng, vì `addAll` gọi `add` ở bên trong. `Stack extends Vector` lộ ra các method phá vỡ tính LIFO. Composition (bọc một object bên trong và uỷ quyền cho nó) chỉ phụ thuộc vào API public, nên linh hoạt hơn và đổi được lúc chạy. Chỉ kế thừa khi thực sự là quan hệ is-a và tuân thủ Liskov Substitution Principle.
:::

:::interview[Dynamic dispatch hoạt động thế nào trong JVM? Có tốn chi phí không?]{level=senior}
Lời gọi method của instance dùng lệnh `invokevirtual`/`invokeinterface`; JVM tra vtable/itable theo class thật của object. JIT theo dõi từng chỗ gọi: nếu chỉ gặp một kiểu (monomorphic) hoặc hai kiểu (bimorphic), nó inline luôn kèm một bước kiểm tra kiểu nhỏ. Chỗ gọi gặp nhiều kiểu (megamorphic) mới phải tra bảng thật sự. Trên thực tế, chi phí của đa hình hiếm khi là nút thắt hiệu năng.
:::

:::interview[Hình vuông là hình chữ nhật trong toán. Vậy `Square extends Rectangle` sai ở đâu, và khi nào nó lại chấp nhận được?]{level=senior}
LSP đòi hỏi lớp con giữ mọi hợp đồng hành vi của lớp cha, không chỉ thoả quan hệ "is-a" về mặt khái niệm. Nếu `Rectangle` cho đổi chiều rộng và chiều cao độc lập, `Square` không giữ được hợp đồng đó (đổi chiều cao thì chiều rộng cũng đổi), nên code dùng `Rectangle` cho kết quả sai với `Square`. Nếu hình là bất biến (không setter, thay đổi thì trả về object mới), hợp đồng chỉ còn là các phép đọc như `area()`, và hình vuông thoả hết, nên kế thừa lại chấp nhận được. Trong thực tế mình thường chọn một `sealed interface Shape` với các record ngang hàng: đơn giản hơn và switch kiểm tra được đủ trường hợp.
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
