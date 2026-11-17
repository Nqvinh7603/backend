---
title: "Lập trình hướng đối tượng (phần 1): class, object và 4 tính chất OOP"
description: "Class và object, constructor, static, package, access modifier, immutable, rồi tới kế thừa, đóng gói, đa hình, trừu tượng, equals/hashCode, kèm góc nhìn của một senior."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [inheritance, polymorphism, encapsulation, immutability, equals-hashcode, initialization-order]
---

Khi chương trình chỉ có vài trăm dòng, viết toàn hàm `static` vẫn chạy ổn. Nhưng một backend thật có hàng trăm khái niệm nghiệp vụ: đơn hàng, khách hàng, thanh toán, kho... Nếu dữ liệu và logic nằm rải rác khắp nơi, sửa một chỗ sẽ hỏng ba chỗ khác. **Lập trình hướng đối tượng (OOP)** gom dữ liệu và hành vi liên quan vào một chỗ (object), đặt ranh giới rõ ràng giữa các phần, nhờ vậy hệ thống lớn vẫn dễ tái sử dụng, mở rộng và bảo trì.

Phần 1 gồm hai mảng: các khái niệm nền của class/object, và 4 tính chất OOP. [Phần 2](/posts/lap-trinh-huong-doi-tuong-phan-2) nói về thiết kế class: UML, các quan hệ giữa class, wrapper, `BigDecimal`, `String`/`StringBuilder`.

## 1. Object và class

**Object** đại diện cho một thực thể có thể xác định rõ ràng, có:

- **Trạng thái (state)**, thể hiện qua thuộc tính (field). Ví dụ một con vật có tên, tuổi, giới tính, cân nặng.
- **Hành vi (behavior)**, thể hiện qua method. Ví dụ con vật biết di chuyển, ăn, kêu, ngủ.
- **Định danh (identity)**: hai con chó cùng tên, cùng tuổi vẫn là hai object khác nhau. Slide không nhắc tới ý này, nhưng nó chính là lý do có sự khác biệt giữa `==` và `equals`.

**Class** là khuôn mẫu, còn object là sản phẩm cụ thể được đúc ra từ khuôn đó. Một khuôn bánh có thể đúc ra hàng triệu cái bánh. Mỗi object được tạo ra từ class gọi là một **instance** của class đó.

```java
class Animal {
    String name;          // field: trạng thái
    int age;

    void eat() {          // method: hành vi
        System.out.println(name + " đang ăn");
    }
}
```

Slide viết "mọi thứ trong Java đều nằm trong class". Chính xác hơn là mọi code đều nằm trong một **kiểu** (type): class, interface, enum, record. Từ Java 25, compact source file cho phép viết `void main()` mà không cần khai báo class, nhưng compiler vẫn ngầm tạo ra một class.

### Constructor

Constructor là một "hàm" đặc biệt chỉ dùng để khởi tạo object:

- Tên trùng với tên class.
- Không có kiểu trả về, kể cả `void`. Nếu viết `void Animal()` thì đó là một method bình thường, không phải constructor, một bug khá khó phát hiện.
- Chỉ được gọi qua `new` (hoặc `this(...)`/`super(...)` từ constructor khác).

```java
class Animal {
    private final String name;
    private int age;

    Animal(String name) {             // overload constructor
        this(name, 0);                // gọi constructor khác: constructor chaining
    }

    Animal(String name, int age) {
        if (age < 0) throw new IllegalArgumentException("age must be >= 0");
        this.name = name;             // this.name là field, name là tham số
        this.age = age;
    }

    void showInfo() {
        System.out.printf("Tên: %s - Tuổi: %d%n", name, age);
    }
}

Animal dog = new Animal("Mực", 2);    // khai báo + tạo
Animal cat;                           // chỉ khai báo, cat chưa trỏ vào đâu
cat = new Animal("Mướp");             // tạo sau
dog.showInfo();                       // truy cập qua dấu chấm
```

- `this` dùng để phân biệt field với tham số trùng tên.
- Một class có thể có nhiều constructor với danh sách tham số khác nhau.
- Nếu bạn **không viết constructor nào**, compiler tự thêm một *default constructor* không tham số. Chỉ cần viết một constructor bất kỳ là constructor mặc định đó biến mất. Đây là lỗi hay gặp khi framework (JPA, Jackson) cần constructor không tham số.
- Constructor nên đảm bảo object **hợp lệ ngay từ khi sinh ra** (kiểm tra invariant). Đừng để object tồn tại ở trạng thái nửa vời rồi trông chờ ai đó gọi setter cho đủ.

`new` thực hiện những việc sau: cấp phát vùng nhớ trên heap, gán giá trị mặc định cho các field, chạy các khối khởi tạo và lời gọi `super(...)`, chạy thân constructor, rồi trả về tham chiếu.

## 2. `static`: thuộc về class, không thuộc về object

```mermaid
flowchart TB
  C["class Animal<br/>static int count = 3"]
  A1["dog1<br/>name=Mực"]
  A2["dog2<br/>name=Vàng"]
  A3["dog3<br/>name=Đốm"]
  A1 -. chung .-> C
  A2 -. chung .-> C
  A3 -. chung .-> C
```

- **Biến static** chỉ có một bản duy nhất, dùng chung cho mọi instance. Truy cập qua `ClassName.variable`.
- **Method static** không gắn với object nào, nên **không có `this`** và không truy cập được field của instance. Gọi qua `ClassName.method()`.
- Biến và method static cũng có access modifier như các thành viên khác.

Ví dụ trong slide tăng `Animal.count++` ở bên ngoài sau mỗi lần `new`. Làm vậy dễ quên và lộ chi tiết nội bộ. Nên để class tự đếm trong constructor:

```java
class Animal {
    private static int count = 0;
    private final String name;

    Animal(String name) {
        this.name = name;
        count++;                      // chưa thread-safe; xem phần senior bên dưới
    }

    static int count() { return count; }
}
```


:::tradeoff[Thành viên static hay thành viên instance]{level=junior}
**Khi nào dùng static?** Câu hỏi cần đặt ra là: *giá trị hoặc hành vi này có phụ thuộc vào trạng thái của từng object không?*

- `name`, `age` khác nhau theo từng con vật, nên là field của instance.
- Hàm tiện ích không cần trạng thái (`Math.max`, `List.of`, `Integer.parseInt`), hằng số (`static final`), factory method (`Order.create(...)`) thì nên là static.

:::


Slide lấy ví dụ `static double chuVi(Circle c)` nhận vào một hình tròn. Cách đó chạy được, nhưng hướng đối tượng hơn là để chính hình tròn tính chu vi của nó: `circle.perimeter()`. Đây đúng là ý của tính đóng gói ở phần sau. Và nên dùng `Math.PI` thay cho `3.14`.


:::pitfall[Trạng thái static có thể thay đổi thực chất là biến toàn cục]{level=mid}
**Góc nhìn production:** trạng thái static có thể thay đổi (`static Map cache`) thực chất là biến toàn cục. Nó khó test (không mock được, dữ liệu rò từ test này sang test khác), không thread-safe, và gây rò rỉ bộ nhớ nếu cứ lớn dần. Trong Spring, ta để container quản lý singleton bean thay vì dùng static.

:::


## 3. Package và import

Package là thư mục dùng để nhóm các class liên quan, đồng thời tạo **namespace** để hai class cùng tên ở hai package khác nhau không đụng nhau (`java.util.Date` và `java.sql.Date`).

```java
// File: src/main/java/com/vinhnq/shape/Circle.java
package com.vinhnq.shape;

public class Circle { ... }
```

```java
// File ở package khác
package com.vinhnq.app;

import com.vinhnq.shape.Circle;       // import một class
import java.util.*;                   // import cả package (không gồm package con)

public class App {
    Circle c = new Circle(2);
}
```

- Class cùng package dùng lẫn nhau không cần import. `java.lang` (`String`, `Math`...) luôn được import sẵn.
- Quy ước đặt tên: chữ thường, tên miền đảo ngược (`com.company.project.module`). Slide dùng tên `Shape` viết hoa, không đúng quy ước.

:::tradeoff[Chia package theo tính năng hay theo tầng]{level=mid}
- Ở dự án lớn, cách chia package thể hiện kiến trúc. Chia theo tính năng (`order`, `payment`) thường dễ bảo trì hơn chia theo tầng (`controller`, `service`, `repository`), vì nhờ đó có thể để nhiều class ở mức package-private.

:::


## 4. Access modifier

| Modifier | Trong class | Cùng package | Subclass ở package khác | Mọi nơi |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| *(default, package-private)* | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ | |
| `public` | ✓ | ✓ | ✓ | ✓ |

- Áp dụng cho field, method, constructor. Class top-level chỉ được là `public` hoặc default. Nested class thì dùng được cả bốn.

:::pitfall[`protected` còn mở quyền truy cập cho cả package]{level=junior}
- `protected` còn cho truy cập từ cùng package, không chỉ từ lớp con. Nhiều người không để ý điều này.

:::

- Nguyên tắc: **bắt đầu từ mức hẹp nhất** (`private`) và chỉ mở rộng khi thật sự cần. Thứ gì đã `public` là đã thành hợp đồng với bên ngoài, muốn đổi thì phải lo tương thích ngược.
- Từ Java 9, module system (`module-info.java`) thêm một tầng nữa: package `public` mà không được `exports` thì module khác cũng không dùng được.

## 5. Class và object bất biến (immutable)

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


## 6. Bốn tính chất của OOP

```mermaid
flowchart LR
  OOP((OOP)) --> E[Đóng gói<br/>giấu trạng thái, lộ hành vi]
  OOP --> I[Kế thừa<br/>tái sử dụng, quan hệ is-a]
  OOP --> P[Đa hình<br/>một lời gọi, nhiều cách thực thi]
  OOP --> A[Trừu tượng<br/>chỉ lộ cái cần thiết]
```

### 6.1. Kế thừa (inheritance)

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
- `final class` (ví dụ `String`) thì không ai kế thừa được. `final` method thì không override được.

**Đừng kế thừa tuỳ tiện.** Đây là lời khuyên đúng của slide, mình nói rõ lý do:


:::pitfall[Kế thừa class cụ thể khiến lớp con phụ thuộc vào chi tiết cài đặt của lớp cha]{level=mid}
- Kế thừa tạo **liên kết chặt nhất** giữa hai class: lớp con phụ thuộc vào chi tiết cài đặt của lớp cha (vấn đề *fragile base class*).
- Ví dụ kinh điển: `class InstrumentedSet extends HashSet` đếm số phần tử được thêm bằng cách override cả `add` lẫn `addAll`. Nhưng `addAll` của `HashSet` lại gọi `add` bên trong, nên mỗi phần tử bị đếm hai lần.
- `Stack extends Vector` trong JDK là một thiết kế tồi: `Stack` lộ ra cả `add(index, e)`, phá vỡ đặc tính LIFO.

:::


:::tradeoff[Composition hay inheritance]{level=mid}
- Nguyên tắc: **ưu tiên composition hơn inheritance** (xem [phần 2](/posts/lap-trinh-huong-doi-tuong-phan-2)). Chỉ kế thừa khi thực sự là "is-a" và tuân thủ **Liskov Substitution Principle**: mọi chỗ dùng lớp cha đều thay được bằng lớp con mà không sai hành vi. Ví dụ phản chứng nổi tiếng: `Square extends Rectangle`. `setWidth` của hình vuông phải đổi luôn chiều cao, nên code viết cho `Rectangle` bị sai khi nhận vào một `Square`.

:::


### 6.2. Đóng gói (encapsulation)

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

### 6.3. Đa hình (polymorphism)

Đa hình nghĩa là cùng một lời gọi method nhưng hành vi khác nhau tuỳ đối tượng. Nhờ đó ta viết được code dùng chung cho nhiều loại object. Có hai dạng:

| | Overloading (nạp chồng) | Overriding (ghi đè) |
| --- | --- | --- |
| Loại đa hình | Lúc biên dịch (static) | Lúc chạy (dynamic dispatch) |
| Vị trí | Cùng class, hoặc lớp con thêm phiên bản mới | Lớp con định nghĩa lại method của lớp cha hoặc interface |
| Signature | Cùng tên, **khác danh sách tham số** | **Cùng tên và cùng tham số**; kiểu trả về giống hoặc là kiểu con (covariant) |
| Chọn phiên bản dựa vào | Kiểu *khai báo* của các đối số | Kiểu *thực tế* của object lúc chạy |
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



:::til[JIT khiến lời gọi ảo đơn hình gần như không tốn chi phí]{level=senior}
**Bên dưới hoạt động thế nào?** Lời gọi method thường của instance được biên dịch thành lệnh `invokevirtual`. Mỗi class có một **vtable** (bảng method ảo); lúc chạy, JVM tra bảng này theo class thật của object. JIT còn tối ưu tiếp: nếu tại một chỗ gọi chỉ từng gặp một class (monomorphic call site), nó inline luôn method đó, nên đa hình gần như không tốn chi phí.

:::

#### Upcasting, downcasting và `instanceof`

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


### 6.4. Trừu tượng (abstraction)

Trừu tượng là xác định tập thuộc tính và hành vi **chung, cốt lõi** mà một loại đối tượng cần có, và giấu đi chi tiết cài đặt. Java thể hiện tính trừu tượng qua **abstract class** và **interface**.

**Abstract class**: có thể chứa cả method abstract (chưa có thân) lẫn method đã cài đặt, có field và constructor. Không `new` trực tiếp được. Lớp con cụ thể phải cài đặt mọi method abstract. Constructor của abstract class vẫn chạy khi tạo lớp con, qua chuỗi gọi `super(...)` (constructor chaining).

```java
public abstract class Employee {
    private final String id;
    protected Employee(String id) { this.id = id; }   // chạy khi tạo lớp con

    public String id() { return id; }
    public abstract BigDecimal monthlySalary();       // lớp con bắt buộc cài đặt

    public final String payslip() {                   // Template Method: khung cố định
        return id + ": " + monthlySalary();
    }
}
```

**Interface**: hợp đồng mô tả "làm được gì". Một class có thể cài đặt nhiều interface. Interface hợp để định nghĩa một kiểu chung cho những class **không liên quan** với nhau (`Comparable`, `AutoCloseable`, `Runnable`).

```java
public interface Notifier {
    int MAX_RETRY = 3;                         // ngầm định là public static final
    void send(String to, String message);      // ngầm định là public abstract

    default void sendAll(List<String> to, String message) {   // Java 8+: method có thân
        to.forEach(t -> send(t, message));
    }
    static Notifier noop() { return (to, msg) -> { }; }       // Java 8+: static method
}
```


:::til[Interface có thể có method `default`, `static` và `private`]{level=junior}
**Slide đã cũ ở chỗ này:** "interface chỉ chứa abstract method" chỉ đúng tới Java 7. Từ Java 8, interface có `default` và `static` method; từ Java 9 có thêm `private` method. Interface vẫn **không có trạng thái của instance** (không có field thường) và không có constructor.

:::



:::tradeoff[Abstract class hay interface]{level=junior}
| | Abstract class | Interface |
| --- | --- | --- |
| Trạng thái (field của instance) | Có | Không (chỉ có hằng `public static final`) |
| Constructor | Có | Không |
| Method có thân | Có | `default`, `static`, `private` (Java 8/9+) |
| Kế thừa | Một class chỉ `extends` được một | Một class `implements` được nhiều |
| Access của thành viên | Tuỳ ý | Mặc định là `public` |
| Dùng khi | Các lớp con cùng họ, chia sẻ code và trạng thái | Định nghĩa khả năng hoặc hợp đồng cho các class không liên quan |

Điểm giống nhau: cả hai đều thể hiện tính trừu tượng, đều dùng làm kiểu dữ liệu (khai báo biến, tham số), và đều không `new` trực tiếp được.

:::


Trong backend, **interface phổ biến hơn hẳn**. Code phụ thuộc vào interface (`PaymentGateway`) thay vì class cụ thể (`StripeGateway`), nên dễ thay cài đặt và dễ mock khi test. Đây là nền tảng của [Dependency Injection](/posts/ioc-va-dependency-injection). Java 17 có thêm **sealed** interface/class để giới hạn ai được cài đặt:

```java
public sealed interface PaymentResult permits Success, Failure { }
public record Success(String txId) implements PaymentResult { }
public record Failure(String reason) implements PaymentResult { }

String message = switch (result) {      // compiler biết đã xử lý đủ trường hợp, không cần default
    case Success s -> "OK " + s.txId();
    case Failure f -> "Lỗi: " + f.reason();
};
```

## 7. Các method của `Object`: `toString`, `equals`, `hashCode`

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


## 8. `final` và thứ tự khởi tạo

### 8.1. `final` đầy đủ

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

### 8.2. Thứ tự khởi tạo

Khi chạy `new Child()` lần đầu tiên, Java làm theo thứ tự sau:

1. **Nạp và khởi tạo class** (chỉ một lần cho mỗi class): khởi tạo lớp cha trước, nên chạy các khối `static { }` và gán field `static` của `Parent`, rồi tới của `Child`, theo thứ tự xuất hiện trong code.
2. **Cấp phát object**: mọi field có giá trị mặc định (`0`, `false`, `null`).
3. **Constructor của `Child` gọi `super(...)`** (tường minh hoặc ngầm định), nên phần của `Parent` chạy trước: các initializer của field và khối `{ }` của `Parent` theo thứ tự trong code, rồi tới thân constructor của `Parent`.
4. Quay lại `Child`: initializer của field và khối `{ }` của `Child`, rồi thân constructor của `Child`.

```java
class Parent {
    static { System.out.println("1. Parent static"); }
    { System.out.println("3. Parent instance init"); }
    Parent() { System.out.println("4. Parent constructor"); }
}
class Child extends Parent {
    static { System.out.println("2. Child static"); }
    { System.out.println("5. Child instance init"); }
    Child() { System.out.println("6. Child constructor"); }
}

new Child();   // in 1 → 6
new Child();   // lần hai chỉ in 3 → 6: phần static đã chạy rồi
```

Quy tắc nhớ nhanh: **static trước instance, cha trước con, initializer trước thân constructor**.

:::pitfall[Gọi method có thể override trong constructor: lớp con thấy field chưa khởi tạo]{level=senior}
Constructor của lớp cha chạy **trước** khi field của lớp con được gán. Nếu constructor cha gọi một method mà lớp con override, dynamic dispatch vẫn chọn bản của lớp con, và bản đó đọc field của chính nó khi field còn mang giá trị mặc định.

```java
class Parent {
    Parent() { describe(); }                 // gọi method có thể bị override
    void describe() { }
}
class Child extends Parent {
    private String name = "child";
    @Override void describe() {
        System.out.println(name.length());   // NullPointerException: name vẫn là null
    }
}
new Child();
```

Một ngoại lệ dễ gây nhầm: field `final` kiểu nguyên thuỷ/String khởi tạo bằng hằng (`final int size = 42;`) lại đọc ra đúng `42`, vì compiler đã inline hằng đó.

Cách tránh: constructor chỉ gọi method `private`, `static` hoặc `final`; cần bước khởi tạo phụ thuộc lớp con thì dùng factory method hoặc template method gọi *sau* khi tạo xong. Đây là quy tắc trong *Effective Java*, và cũng là lý do không nên để `this` lộ ra ngoài (đăng ký listener, bắt đầu thread) ngay trong constructor.
:::

## Bài tập

Đề đã viết lại ngắn gọn. Code đã chạy thử trên JDK 21.

### 1. Class `Circle`: bán kính, chu vi, diện tích

```java
public final class Circle {
    private final double radius;

    public Circle(double radius) {
        if (radius < 0) throw new IllegalArgumentException("radius must be >= 0");
        this.radius = radius;
    }

    public double perimeter() { return 2 * Math.PI * radius; }
    public double area() { return Math.PI * radius * radius; }

    public static void main(String[] args) {
        Circle c = new Circle(5.5);
        System.out.printf("Chu vi: %.2f, diện tích: %.2f%n", c.perimeter(), c.area()); // 34.56, 95.03
    }
}
```

Hành vi nằm trong object (đóng gói), object bất biến, dữ liệu được kiểm tra ngay trong constructor.

### 2. Class phân số `Fraction`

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

### 3. Class `Student`

Yêu cầu: sinh viên có họ tên, địa chỉ, email, số điện thoại, mã sinh viên (gồm chữ và số); có các hành động đi học, làm bài tập, nộp học phí, làm bài kiểm tra, in thông tin; có constructor có và không có tham số, getter và setter; tạo vài sinh viên rồi gọi các hành động.

```java
public class Student {
    private static final Pattern CODE = Pattern.compile("[A-Z]\\d{2}[A-Z]{4}\\d{3}");   // ví dụ B22DCCN175
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private String code;
    private String fullName;
    private String address;
    private String email;
    private String phone;
    private boolean tuitionPaid;

    public Student() { }    // đề yêu cầu có; framework như Jackson/JPA cũng cần constructor này

    public Student(String code, String fullName, String address, String email, String phone) {
        setCode(code);
        setFullName(fullName);
        this.address = address;
        setEmail(email);
        this.phone = phone;
    }

    public void attendClass(String subject) { System.out.println(fullName + " đi học môn " + subject); }
    public void doHomework(String title)    { System.out.println(fullName + " làm bài: " + title); }
    public void takeExam(String subject)    { System.out.println(fullName + " kiểm tra môn " + subject); }

    public void payTuition(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("Số tiền phải > 0");
        tuitionPaid = true;
        System.out.println(fullName + " đã nộp " + amount);
    }

    public String getCode() { return code; }
    public void setCode(String code) {
        if (code == null || !CODE.matcher(code).matches())
            throw new IllegalArgumentException("Mã sinh viên không hợp lệ: " + code);
        this.code = code;
    }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) {
        if (fullName == null || fullName.isBlank()) throw new IllegalArgumentException("Thiếu họ tên");
        this.fullName = fullName.strip();
    }
    public String getEmail() { return email; }
    public void setEmail(String email) {
        if (email == null || !EMAIL.matcher(email).matches())
            throw new IllegalArgumentException("Email không hợp lệ: " + email);
        this.email = email;
    }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public boolean isTuitionPaid() { return tuitionPaid; }   // không có setter: chỉ đổi qua payTuition

    @Override public String toString() {
        return "Student[%s, %s, %s, %s, %s, đã nộp học phí=%b]"
                .formatted(code, fullName, address, email, phone, tuitionPaid);
    }

    public static void main(String[] args) {
        Student s = new Student("B22DCCN175", "Nguyễn Văn A", "Hà Nội", "a@example.com", "0900000000");
        s.attendClass("Java");
        s.doHomework("OOP");
        s.payTuition(new BigDecimal("15000000"));
        s.takeExam("Java");
        System.out.println(s);
    }
}
```

Đề bắt có setter cho mọi field. Tuy vậy, mình vẫn đặt phần kiểm tra dữ liệu bên trong setter, và không cho đặt trực tiếp `tuitionPaid` từ bên ngoài, vì trạng thái đó chỉ được đổi qua hành vi `payTuition`. Đó là đóng gói thật sự, không chỉ là getter/setter.

### 4. Hệ thống quản lý khách sạn (chỉ có trong bản slide thứ hai)

Yêu cầu: các đối tượng gồm lễ tân, lao công, quản lý, khách sạn, phòng...; dùng ít nhất 1 abstract class, ít nhất 2 interface, có override và overload ít nhất 1 method; tính năng gồm cấu hình phòng, cấu hình nhân viên, gán phòng cho nhân viên phụ trách, xem danh sách phòng của một nhân viên, tính lương dựa trên số phòng phụ trách và trọng số.

```mermaid
classDiagram
  class Payable {
    <<interface>>
    +monthlySalary() BigDecimal
  }
  class RoomAssignable {
    <<interface>>
    +assign(Room room)
    +rooms() List~Room~
  }
  class Employee {
    <<abstract>>
    -String id
    -String name
    #BigDecimal baseSalary
    +monthlySalary()* BigDecimal
  }
  class Housekeeper
  class Receptionist
  class Manager
  class Hotel {
    -Map rooms
    -Map staff
    +addRoom(Room)
    +hire(Employee)
    +assign(String employeeId, String roomNumber)
  }
  class Room {
    <<record>>
    +String number
    +RoomType type
  }
  Payable <|.. Employee
  RoomAssignable <|.. Housekeeper
  Employee <|-- Housekeeper
  Employee <|-- Receptionist
  Employee <|-- Manager
  Hotel o-- Employee
  Hotel *-- Room
```

```java
interface Payable { BigDecimal monthlySalary(); }

interface RoomAssignable {
    void assign(Room room);
    List<Room> rooms();
}

enum RoomType {
    STANDARD(1.0), DELUXE(1.5), SUITE(2.0);          // trọng số công việc theo loại phòng
    final double weight;
    RoomType(double weight) { this.weight = weight; }
}

record Room(String number, RoomType type) { }

abstract class Employee implements Payable {
    private final String id;
    private final String name;
    protected final BigDecimal baseSalary;

    protected Employee(String id, String name, BigDecimal baseSalary) {
        this.id = id; this.name = name; this.baseSalary = baseSalary;
    }
    public String id() { return id; }
    public String name() { return name; }
    @Override public String toString() { return getClass().getSimpleName() + "(" + id + ", " + name + ")"; }
}

class Housekeeper extends Employee implements RoomAssignable {
    private static final BigDecimal PER_WEIGHT = new BigDecimal("500000");
    private final List<Room> rooms = new ArrayList<>();

    Housekeeper(String id, String name, BigDecimal base) { super(id, name, base); }

    @Override public void assign(Room room) { rooms.add(room); }
    public void assign(Room... many) { for (Room r : many) assign(r); }     // overload
    @Override public List<Room> rooms() { return List.copyOf(rooms); }      // không lộ list bên trong

    @Override public BigDecimal monthlySalary() {                           // override
        double totalWeight = rooms.stream().mapToDouble(r -> r.type().weight).sum();
        return baseSalary.add(PER_WEIGHT.multiply(BigDecimal.valueOf(totalWeight)))
                         .setScale(0, RoundingMode.HALF_UP);
    }
}

class Receptionist extends Employee {
    Receptionist(String id, String name, BigDecimal base) { super(id, name, base); }
    @Override public BigDecimal monthlySalary() { return baseSalary; }
}

class Manager extends Employee {
    Manager(String id, String name, BigDecimal base) { super(id, name, base); }
    @Override public BigDecimal monthlySalary() { return baseSalary.multiply(new BigDecimal("1.5")); }
}

class Hotel {
    private final Map<String, Room> rooms = new LinkedHashMap<>();
    private final Map<String, Employee> staff = new LinkedHashMap<>();

    void addRoom(Room room) { rooms.put(room.number(), room); }           // cấu hình phòng
    void hire(Employee e) { staff.put(e.id(), e); }                       // cấu hình nhân viên

    void assign(String employeeId, String roomNumber) {                   // gán phòng cho nhân viên
        Room room = Optional.ofNullable(rooms.get(roomNumber))
                .orElseThrow(() -> new NoSuchElementException("Không có phòng " + roomNumber));
        if (!(staff.get(employeeId) instanceof RoomAssignable worker))
            throw new IllegalArgumentException(employeeId + " không phụ trách phòng được");
        worker.assign(room);
    }

    List<Room> roomsOf(String employeeId) {                               // xem phòng của một nhân viên
        return staff.get(employeeId) instanceof RoomAssignable w ? w.rooms() : List.of();
    }

    BigDecimal payroll() {                                                // đa hình: không cần biết loại nhân viên
        return staff.values().stream().map(Payable::monthlySalary).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
```

Ví dụ: lao công lương cơ bản 6 000 000, phụ trách một phòng STANDARD (trọng số 1) và một phòng SUITE (trọng số 2), sẽ có lương `6 000 000 + 500 000 × 3 = 7 500 000`.

Vài điểm thiết kế đáng nói khi đi phỏng vấn: `Hotel.payroll()` không cần một dòng `if` nào theo loại nhân viên, đó là nhờ đa hình. Thêm loại nhân viên mới thì chỉ cần thêm class mới. Chỉ những nhân viên cài đặt `RoomAssignable` mới được gán phòng, nhờ vậy ta không phải nhét một method `assign` vô nghĩa vào `Receptionist`; đây là **Interface Segregation Principle**. Tiền dùng `BigDecimal`. Trong hệ thống thật, các quy tắc tính lương nên tách ra thành một `SalaryPolicy` riêng để đổi quy tắc mà không phải sửa class nhân viên.

## Câu hỏi phỏng vấn

### Junior

:::interview[Class và object khác nhau thế nào?]{level=junior}
Class là bản thiết kế, định nghĩa các field và method. Object là một instance cụ thể được tạo từ class bằng `new`, có trạng thái riêng nằm trên heap. Một class có thể tạo ra nhiều object.
:::

:::interview[Constructor khác method thường ở những điểm nào? Default constructor xuất hiện khi nào?]{level=junior}
Constructor trùng tên với class, không có kiểu trả về, và chỉ chạy khi tạo object. Compiler chỉ tự sinh constructor không tham số khi class **không khai báo constructor nào**. Đã viết một constructor có tham số mà vẫn cần constructor không tham số thì phải tự viết thêm.
:::

:::interview[Bốn access modifier trong Java là gì?]{level=junior}
`private` chỉ dùng được trong class; default (package-private) dùng được trong cùng package; `protected` dùng được trong cùng package và ở lớp con; `public` dùng được ở mọi nơi. Class top-level chỉ được là `public` hoặc default.
:::

:::interview[Bốn tính chất của OOP là gì? Mỗi tính chất cho một ví dụ.]{level=junior}
Đóng gói: `Account.withdraw()` tự kiểm tra số dư. Kế thừa: `Dog extends Animal`. Đa hình: `shape.area()` chạy đúng phiên bản theo kiểu thật của object. Trừu tượng: code phụ thuộc vào interface `PaymentGateway` mà không cần biết bên dưới là Stripe hay VNPay.
:::

:::interview[Field `final List<String> items` có còn thêm phần tử được không?]{level=junior}
Được. `final` chỉ cấm gán lại tham chiếu (`items = new ArrayList<>()` lỗi biên dịch), còn object `ArrayList` bên dưới vẫn sửa được. Muốn nội dung không đổi thì gán một list bất biến (`List.copyOf`, `List.of`) và không lộ list có thể sửa ra ngoài.
:::

### Mid

:::interview[Overloading và overriding khác nhau thế nào? Method static có override được không?]{level=mid}
Overloading là cùng tên nhưng khác tham số, được chọn lúc biên dịch theo kiểu khai báo của đối số. Overriding là lớp con định nghĩa lại method có cùng signature, được chọn lúc chạy theo kiểu thật của object. Method static không override được mà chỉ bị *che* (hiding): phiên bản nào được gọi phụ thuộc kiểu khai báo của biến.
:::

:::interview[Abstract class và interface khác nhau thế nào? Khi nào dùng cái nào?]{level=mid}
Abstract class có trạng thái, có constructor, chỉ được kế thừa một. Interface không có trạng thái của instance, một class cài đặt được nhiều, và từ Java 8 có `default`/`static` method. Dùng abstract class khi các lớp con cùng họ cần chia sẻ code và trạng thái (ví dụ Template Method). Dùng interface để định nghĩa hợp đồng hoặc khả năng, và để làm điểm nối cho dependency injection.
:::

:::interview[Vì sao override `equals` thì phải override `hashCode`?]{level=mid}
Hợp đồng yêu cầu hai object `equals` nhau thì có cùng hash. `HashMap`/`HashSet` tìm bucket theo hash trước rồi mới gọi `equals`. Hash khác nhau thì object được đặt ở bucket khác, và `contains`/`get` trả về sai dù hai object "bằng nhau".
:::

:::interview[Làm sao tạo một class bất biến? Vì sao object bất biến hữu ích?]{level=mid}
Field `private final`, không có setter, class là `final`, copy phòng thủ (defensive copy) các field có thể thay đổi khi nhận vào và khi trả ra; hoặc dùng `record` (vẫn phải copy các collection). Lợi ích: thread-safe mà không cần khoá, dùng làm key của map an toàn, dễ suy luận, cache được, chia sẻ thoải mái.
:::

:::interview[`Animal a = new Dog();` thì `a` gọi được những method nào? Downcast khi nào an toàn?]{level=mid}
Kiểu khai báo `Animal` quyết định gọi được method nào (không gọi được `wagTail()` riêng của `Dog`), kiểu thật `Dog` quyết định phiên bản nào chạy (`a.sound()` chạy bản của `Dog`). Field thì không đa hình: `a.name` đọc field khai báo trong `Animal`. Downcast chỉ an toàn khi object thật sự là kiểu đích, nếu không sẽ có `ClassCastException`; kiểm tra bằng `instanceof`, từ Java 16 viết gọn `if (a instanceof Dog d)`. `instanceof` với `null` trả về `false`.
:::

:::interview[Khi `new Child()` lần đầu, các khối static, khối instance và constructor chạy theo thứ tự nào?]{level=mid}
Static trước instance, cha trước con, initializer trước thân constructor: static của `Parent`, static của `Child` (chỉ lần đầu nạp class), rồi field initializer và khối `{ }` của `Parent`, constructor `Parent`, field initializer và khối `{ }` của `Child`, constructor `Child`. Lần `new` thứ hai không chạy lại phần static.
:::

### Senior

:::interview["Favor composition over inheritance" nghĩa là gì? Cho ví dụ kế thừa gây hại.]{level=senior}
Kế thừa buộc lớp con phụ thuộc vào chi tiết cài đặt của lớp cha (fragile base class). Ví dụ: class đếm phần tử kế thừa `HashSet` bị đếm trùng, vì `addAll` gọi `add` ở bên trong. `Stack extends Vector` lộ ra các method phá vỡ tính LIFO. Composition (bọc một object bên trong và uỷ quyền cho nó) chỉ phụ thuộc vào API public, nên linh hoạt hơn và đổi được lúc chạy. Chỉ kế thừa khi thực sự là quan hệ is-a và tuân thủ Liskov Substitution Principle.
:::

:::interview[Dynamic dispatch hoạt động thế nào trong JVM? Có tốn chi phí không?]{level=senior}
Lời gọi method của instance dùng lệnh `invokevirtual`/`invokeinterface`; JVM tra vtable/itable theo class thật của object. JIT theo dõi từng chỗ gọi: nếu chỉ gặp một kiểu (monomorphic) hoặc hai kiểu (bimorphic), nó inline luôn kèm một bước kiểm tra kiểu nhỏ. Chỗ gọi gặp nhiều kiểu (megamorphic) mới phải tra bảng thật sự. Trên thực tế, chi phí của đa hình hiếm khi là nút thắt hiệu năng.
:::

:::interview[Static mutable state gây ra vấn đề gì trong một ứng dụng Spring?]{level=senior}
Đó là trạng thái toàn cục dùng chung giữa mọi request và thread: dễ có race condition, khó test (dữ liệu rò từ test này sang test khác, không mock được), gây rò rỉ bộ nhớ khi map cứ lớn dần, và trong môi trường nhiều classloader có thể không giải phóng được. Nên dùng bean singleton do container quản lý, dùng cache có giới hạn (Caffeine), hoặc đưa trạng thái ra kho bên ngoài như Redis hay database.
:::

:::interview[Sealed interface (Java 17) giúp gì cho việc mô hình hoá domain?]{level=senior}
Nó giới hạn tập con được phép cài đặt, cho phép mô hình hoá kiểu "một trong các trường hợp sau" (sum type), ví dụ `PaymentResult = Success | Failure`. Kết hợp với record và switch pattern matching, compiler sẽ kiểm tra đã xử lý đủ trường hợp chưa. Thêm một trường hợp mới thì mọi chỗ switch chưa xử lý đều bị lỗi biên dịch, thay vì lọt xuống `default` lúc chạy.
:::

:::interview[Vì sao gọi method có thể override từ constructor là nguy hiểm?]{level=senior}
Constructor của lớp cha chạy trước khi field của lớp con được khởi tạo, nhưng dynamic dispatch vẫn gọi bản override của lớp con. Bản đó đọc field còn là `null`/`0`, dẫn tới `NullPointerException` hoặc trạng thái sai rất khó tìm. Cách tránh: trong constructor chỉ gọi method `private`/`static`/`final`, dùng factory method cho bước khởi tạo phụ thuộc lớp con, và không để `this` lộ ra ngoài (listener, thread) trước khi constructor xong.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| instance | /ˈɪnstəns/ | thể hiện cụ thể của một class | "Each instance has its own copy of the instance fields." |
| constructor chaining | /kənˈstrʌktər ˈtʃeɪnɪŋ/ | constructor gọi lẫn nhau qua this()/super() | "Constructor chaining keeps validation in one place." |
| invariant | /ɪnˈveriənt/ | ràng buộc luôn đúng | "The constructor enforces the invariant that the denominator is never zero." |
| encapsulation | /ɪnˌkæpsjuˈleɪʃn/ | đóng gói | "Encapsulation is about protecting invariants, not just adding getters and setters." |
| inheritance | /ɪnˈherɪtəns/ | kế thừa | "I use inheritance only for true is-a relationships." |
| polymorphism | /ˌpɑːliˈmɔːrfɪzəm/ | đa hình | "Polymorphism lets me add a new shape without touching the calling code." |
| abstraction | /æbˈstrækʃn/ | trừu tượng | "The service depends on an abstraction, not a concrete client." |
| override / overload | /ˌoʊvərˈraɪd/ /ˌoʊvərˈloʊd/ | ghi đè / nạp chồng | "Overloading is resolved at compile time; overriding at runtime." |
| dynamic dispatch | /daɪˈnæmɪk dɪˈspætʃ/ | chọn method lúc chạy | "Dynamic dispatch picks the implementation based on the runtime type." |
| method hiding | | che method static | "Static methods are hidden, not overridden." |
| immutable | /ɪˈmjuːtəbl/ | bất biến | "Immutable objects are inherently thread-safe." |
| defensive copy | /dɪˈfensɪv ˈkɑːpi/ | bản sao phòng thủ | "I make a defensive copy of the list in the constructor." |
| access modifier | /ˈækses ˈmɑːdɪfaɪər/ | phạm vi truy cập | "I start with the most restrictive access modifier and widen it only when needed." |
| package-private | | phạm vi trong package | "Package-private classes keep implementation details out of the public API." |
| fragile base class | /ˈfrædʒl/ | lớp cha "mong manh" | "Deep hierarchies suffer from the fragile base class problem." |
| Liskov substitution | /ˈlɪskɒf/ | nguyên tắc thay thế Liskov | "Square extending Rectangle violates Liskov substitution." |
| sealed type | /siːld/ | kiểu bị giới hạn lớp con | "Sealed types make switch expressions exhaustive." |
| contract | /ˈkɑːntrækt/ | hợp đồng (API) | "Equal objects must have equal hash codes; that is part of the contract." |
| upcast / downcast | /ˈʌpkæst/ /ˈdaʊnkæst/ | ép kiểu lên / ép kiểu xuống | "An upcast is always safe; a downcast can throw ClassCastException." |
| field hiding | | field lớp con che field lớp cha | "Fields aren't polymorphic; a field with the same name just hides the parent's." |
| initialization order | /ɪˌnɪʃələˈzeɪʃn/ | thứ tự khởi tạo | "Static initializers run first, then the parent's constructor, then the child's." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
