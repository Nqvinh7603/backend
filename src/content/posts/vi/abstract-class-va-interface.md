---
title: "Abstract class hay interface: chọn kiểu trừu tượng và tránh object khởi tạo dở"
description: "Vì sao phía gọi nên phụ thuộc vào hợp đồng thay vì cài đặt cụ thể; cách chọn interface, abstract class, sealed interface hay composition; thứ tự khởi tạo object và bẫy gọi method override trong constructor (kể cả cách sửa mới của Java 25); cách duyệt class hierarchy do AI viết."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [abstract-class, interface, default-method, sealed-interface, initialization-order]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · **4. Abstract class, interface** · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

:::summary
```mermaid
flowchart LR
  Q{"Các cài đặt<br/>chia sẻ gì?"} -->|chỉ hợp đồng| I["Interface"]
  Q -->|trạng thái + khung xử lý| A["Abstract class"]
  Q -->|tập biến thể cố định| S["Sealed interface"]
  Q -->|chỉ vài hàm tiện ích| C["Composition"]
```

- Phía gọi phụ thuộc vào **hợp đồng** ("làm được gì") thì thay được cài đặt và mock khi test mà không sửa phía gọi.
- Interface: hợp đồng không trạng thái, một class cài đặt được nhiều; abstract class: lớp cha dở dang có field, constructor, chỉ kế thừa một.
- Interface có `default`, `static` (Java 8), `private` (Java 9); hai default trùng tên thì class phải tự override.
- Khởi tạo: static trước instance, cha trước con; constructor cha gọi method override thì lớp con thấy field còn `null`.
- Duyệt hierarchy AI viết: tìm method ném `UnsupportedOperationException`, lời gọi override trong constructor, abstract class chỉ để gom tiện ích.

**Đọc tiếp nếu:** bạn đang tách một `PaymentGateway`, `Notifier` hay repository thành nhiều cài đặt, hoặc sắp duyệt một class hierarchy do AI sinh.
:::

::::sheet
### Hai công cụ trừu tượng
**Trừu tượng** là giữ hành vi phía gọi cần, giấu chi tiết cài đặt. Cả hai đều không `new` trực tiếp được.

| | Abstract class | Interface |
| --- | --- | --- |
| Field instance, constructor | Có | Không |
| Kế thừa | `extends` một | `implements` nhiều |
| Dùng khi | Cùng họ, chia sẻ code | Khả năng chung |

### Interface hiện đại
"Interface chỉ có abstract method" chỉ đúng tới Java 7. Từ Java 8 có **`default`** và `static`, Java 9 có `private`; vẫn không có trạng thái instance.

```java
interface Notifier {
    int MAX_RETRY = 3;  // public static final
    void send(String to, String msg);
    default void sendAll(List<String> to,
                         String msg) {
        to.forEach(t -> send(t, msg));
    }
}
```

### Xung đột default method
Hai interface cùng default method thì class **bắt buộc override**. Không xung đột thì method của class luôn thắng ("**class wins**").

```java
class C implements A, B {
    @Override public String hello() {
        return A.super.hello() + B.super.hello();
    }
}
```

### Sealed interface
Java 17: chỉ class trong `permits` được cài đặt, nên compiler kiểm tra **`switch` đủ trường hợp**, không cần `default`.

- `sealed interface PaymentResult permits Success, Failure`
- Kết hợp record và switch pattern matching
- Thêm trường hợp mới: switch thiếu sẽ lỗi biên dịch

### Thứ tự khởi tạo
**Static trước instance, cha trước con**, initializer trước thân constructor. Phần static chỉ chạy một lần khi nạp class.

```mermaid
flowchart TD
  A["Static Parent"] --> B["Static Child"]
  B --> C["Field + khối init Parent"]
  C --> D["Constructor Parent"]
  D --> E["Field + khối init Child"]
  E --> F["Constructor Child"]
```

### Ghi nhớ
- Backend dùng interface nhiều hơn: dễ thay cài đặt, dễ mock.
- Default method sinh ra để tiến hoá interface đã public.
- Abstract class có constructor, chạy qua `super(...)`.
- Lần `new Child()` thứ hai chỉ chạy phần instance.
### Điểm phỏng vấn
- Khi nào abstract class, khi nào interface? → Cùng họ chia sẻ trạng thái, hay hợp đồng.
- Hai interface cùng default method? → Phải override, gọi lại bằng `A.super.hello()`.
- Sealed interface giúp gì? → Sum type, compiler kiểm tra switch đủ.
### Lỗi thường gặp
- Constructor cha gọi method bị override: field con còn `null`, gây NPE.
- Để `this` lộ ra (listener, thread) ngay trong constructor.
- Nghĩ abstract class bắt buộc có ít nhất một method abstract.
::::

## 1. Vấn đề thật

`CheckoutService` gọi thẳng `StripeClient` ở 14 chỗ. Thêm cổng VNPay phải sửa cả 14; mọi test checkout gọi Stripe sandbox, mỗi lượt CI chậm thêm 6 phút. Bản refactor đầu tiên gom code chung vào `BasePaymentGateway`; lên staging, `VnpayGateway` ném `NullPointerException` ngay lúc khởi động.

## 2. Vì sao cần trừu tượng

**Ý chính:** phía gọi chỉ nên biết hợp đồng; biết cài đặt cụ thể là mỗi lần đổi nhà cung cấp phải sửa mọi chỗ gọi.

**Trừu tượng (abstraction)** là giữ đúng phần hành vi phía gọi cần và giấu phần còn lại. Có hai cách chia sẻ giữa các cài đặt: chỉ chia sẻ **hợp đồng**, hoặc chia sẻ cả **trạng thái và khung xử lý**.

```mermaid
flowchart LR
  CS["CheckoutService"] --> PG["PaymentGateway<br/>(hợp đồng)"]
  PG -.cài đặt.- ST["StripeGateway"]
  PG -.cài đặt.- VN["VnpayGateway"]
  PG -.cài đặt.- FK["FakeGateway<br/>(test)"]
```

| Chia sẻ | Lợi | Giá phải trả |
| --- | --- | --- |
| Chỉ hợp đồng (interface) | cài đặt độc lập, một class mang được nhiều vai | code chung phải viết lại hoặc tách ra class khác |
| Trạng thái + khung (lớp cha) | viết một lần cho cả họ | chỉ một lớp cha; lớp con dính vào thứ tự khởi tạo của cha |

Lựa chọn này có ở mọi ngôn ngữ hướng đối tượng. Hầu hết cho một class mang nhiều hợp đồng nhưng chỉ một lớp cha, vì kế thừa trạng thái từ hai nhánh sinh ra **vấn đề kim cương** (diamond problem).

## 3. Mô hình tư duy

**Ý chính:** mặc định là interface; chỉ chuyển sang lớp cha khi các cài đặt thật sự chia sẻ trạng thái và một khung xử lý cố định.

Hỏi theo thứ tự: phía gọi cần gì (hợp đồng), các cài đặt có cùng họ không, tập cài đặt mở hay đóng.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Interface | ranh giới giữa các thành phần, cần mock, class không liên quan cùng một khả năng (`Comparable`, `AutoCloseable`) | chỉ để có chỗ nhét code chung |
| Abstract class | cùng họ, chia sẻ field và khung cố định (Template Method) | lớp con phải "tắt" method của cha; cần kế thừa từ hai nơi |
| Sealed interface | tập biến thể cố định do bạn sở hữu: kết quả thanh toán, trạng thái đơn | người khác cần cắm thêm cài đặt (plugin) |
| Composition | chỉ cần dùng lại vài hàm tiện ích | |

Hai quy tắc giữ an toàn: constructor không gọi method có thể override, và lớp con không được đòi nhiều hơn hay hứa ít hơn hợp đồng của cha (xem [SOLID](/posts/solid-voi-vi-du-java)).

## 4. Trong Java

**Ý chính:** interface cho hợp đồng, abstract class cho khung chung, `sealed` khi tập cài đặt đóng; thứ tự khởi tạo quyết định lớp con thấy gì trong constructor.

```java
public interface PaymentGateway {               // hợp đồng: không trạng thái
    PaymentResult charge(String orderId, BigDecimal amount);
    default boolean supportsRefund() { return false; }   // Java 8+: tiến hoá API
}

public abstract class HttpGateway implements PaymentGateway {  // khung chung cho một họ
    private final ApiClient api;
    protected HttpGateway(ApiClient api) { this.api = api; }
    public final PaymentResult charge(String orderId, BigDecimal amount) {
        return parse(api.post(buildRequest(orderId, amount)));   // Template Method
    }
    protected abstract ApiRequest buildRequest(String orderId, BigDecimal amount);
    protected abstract PaymentResult parse(ApiResponse response);
}

public sealed interface PaymentResult permits Success, Failure { }   // Java 17
```

Ngôn ngữ khác: C# có `interface` (default method từ C# 8) và `abstract class`; Go chỉ có interface ngầm định và struct embedding; TypeScript có cả hai, interface chỉ tồn tại lúc biên dịch. Code trong bài đã chạy trên JDK 21 và JDK 25.

::::deep[Abstract class: quy tắc và ví dụ `Employee` với Template Method]
**Abstract class** có method abstract lẫn method đã cài đặt, có field và constructor. Không `new` trực tiếp được; constructor của nó chạy qua chuỗi `super(...)` khi tạo lớp con.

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

`payslip()` là **Template Method**: lớp cha giữ khung cố định (`final`), lớp con điền bước còn thiếu.

| Quy tắc | Chi tiết |
| --- | --- |
| Có method abstract | Class bắt buộc `abstract`; ngược lại không bắt buộc |
| Method abstract | Không thân (kết thúc bằng `;`), không được `private`, `static`, `final` |
| Lớp con thiếu cài đặt | Chính nó cũng phải abstract |

- Cả hai đều thể hiện trừu tượng, đều dùng làm kiểu dữ liệu (biến, tham số), đều không `new` trực tiếp được.
- Abstract class không có method abstract nào vẫn hợp lệ, chỉ để cấm `new` trực tiếp. Method abstract bị cấm `private`, `static`, `final` vì cả ba khiến lớp con không override được.
- Hình dung: interface là chuẩn ổ cắm điện, abstract class là khung máy chung của một dòng sản phẩm.
::::

::::deep[Interface hiện đại: `default`, `static`, `private` và bảng so sánh]
**Interface** là hợp đồng "làm được gì", hợp để tạo kiểu chung cho các class **không liên quan** (`Comparable`, `AutoCloseable`, `Runnable`).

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
"Interface chỉ chứa abstract method" chỉ đúng tới Java 7. Java 8 thêm `default`, `static`; Java 9 thêm `private` (JEP 213). Vẫn **không có trạng thái instance** và không có constructor.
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
:::

Backend dùng **interface nhiều hơn hẳn**: phụ thuộc `PaymentGateway` thay vì `StripeGateway` thì dễ thay cài đặt, dễ mock. Đây là nền của [Dependency Injection](/posts/ioc-va-dependency-injection).

Default method sinh ra để **tiến hoá** interface đã public mà không làm vỡ class cài đặt cũ: Java 8 thêm nó để `Collection` có `stream()`.
::::

::::deep[Hai default method trùng tên và quy tắc ưu tiên]
:::pitfall[Hai interface cùng default method: class cài đặt phải tự override]{level=mid}
Compiler báo `types A and B are incompatible` và buộc class override; gọi lại từng bản bằng `A.super.method()`.

```java
interface A { default String hello() { return "A"; } }
interface B { default String hello() { return "B"; } }
class C implements A, B {

    @Override public String hello() { return A.super.hello() + B.super.hello(); }   // "AB"
}
```

Không xung đột thì method của class luôn thắng default ("class wins").
:::

- "Class wins" tính cả method kế thừa từ lớp cha; interface con thắng interface cha.
- Đây là cách Java giải "vấn đề kim cương" (diamond problem: kế thừa cùng một thứ từ hai nhánh) cho hành vi, mà vẫn không cho đa kế thừa trạng thái.
::::

::::deep[Sealed interface: compiler kiểm tra `switch` đủ trường hợp]
**Sealed** (Java 17, JEP 409): chỉ class trong `permits` được cài đặt, nên compiler kiểm tra `switch` đủ trường hợp (exhaustive). `switch` theo pattern như dưới đây là tính năng chính thức từ Java 21 (JEP 441).

```java
public sealed interface PaymentResult permits Success, Failure { }
public record Success(String txId) implements PaymentResult { }
public record Failure(String reason) implements PaymentResult { }

String message = switch (result) {      // compiler biết đã xử lý đủ trường hợp, không cần default
    case Success s -> "OK " + s.txId();
    case Failure f -> "Lỗi: " + f.reason();
};
```

Thêm `Pending` vào `permits` thì mọi `switch` thiếu nhánh đó lỗi biên dịch. Đi sâu ở [sealed và pattern matching](/posts/java-17-21-record-sealed-pattern-matching).
::::

::::deep[Thứ tự khởi tạo: bảng bốn bước và chương trình in 1 → 6]
Static trước instance, cha trước con, initializer trước thân constructor; static chỉ chạy một lần. Lần đầu `new Child()`:

| Bước | Việc |
| --- | --- |
| 1 | Nạp class (một lần): `static { }` và field `static` của `Parent`, rồi `Child`, theo thứ tự trong code |
| 2 | Cấp phát object: field mang giá trị mặc định (`0`, `false`, `null`) |
| 3 | Constructor `Child` gọi `super(...)`: initializer, khối `{ }` rồi thân constructor của `Parent` |
| 4 | Initializer, khối `{ }` rồi thân constructor của `Child` |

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

Hình dung như xây nhà: móng chung cả khu (static) đổ một lần, mỗi căn xây tầng dưới (cha) trước tầng trên (con). Lần `new Child()` thứ hai chỉ chạy phần instance.
::::

::::deep[Gọi method override trong constructor, ngoại lệ hằng `final` và cách sửa của Java 25]
:::pitfall[Gọi method có thể override trong constructor: lớp con thấy field chưa khởi tạo]{level=senior}
Constructor cha chạy **trước** khi field của con được gán, nhưng dynamic dispatch vẫn chọn bản override của con, nên bản đó đọc field còn giá trị mặc định.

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

Cách tránh: constructor chỉ gọi method `private`, `static`, `final`; bước phụ thuộc lớp con thì dùng factory method gọi *sau* khi tạo xong.
:::

- Field `final` kiểu nguyên thuỷ/String khởi tạo bằng hằng (`final int size = 42;`) lại đọc ra đúng `42`, vì compiler đã inline hằng. Mình chạy thử trên JDK 25: trong cùng lời gọi, `name` ra `null` còn `size` ra `42`.
- Dynamic dispatch: chọn method theo kiểu thật của object lúc chạy. Có thể dùng template method gọi sau khi tạo xong thay cho factory method.
- Đây là quy tắc trong *Effective Java* (Item 19: "Constructors must not invoke overridable methods"), và là lý do không để `this` lộ ra (đăng ký listener, bắt đầu thread) ngay trong constructor.
- Từ JDK 21, `javac -Xlint:this-escape` cảnh báo constructor gọi method có thể override. Lint chỉ xét class mà lớp con ở package khác kế thừa được (class `public`, constructor `public` hoặc `protected`).
- **Java 25 (JEP 513, flexible constructor bodies)** cho phép viết lệnh trước `super(...)`. Phần trước `super` (prologue) chỉ được gán field **chưa có initializer** của chính class đó, không được đọc `this`. Nhờ vậy lớp con gán field trước khi cha gọi `describe()`:

```java
class Child extends Parent {
    private final String name;                       // không có initializer
    Child(String name) { this.name = name; super(); } // Java 25: gán trước super()
    @Override void describe() { System.out.println(name.length()); }  // in 5 với "child"
}
```

Với JEP 513, các prologue chạy từ con lên cha, rồi thân constructor (epilogue) chạy từ `Object` xuống con. Initializer và khối `{ }` vẫn chạy ngay sau `super(...)`, nên field có initializer vẫn rơi vào bẫy cũ.
::::

## 5. Làm việc với AI

**Ý chính:** AI rất hay sinh lớp cha "Base…" để gom code trùng; phần bạn phải tự kiểm là hợp đồng có thật sự chung không và object có hợp lệ ngay sau constructor không.

**Giao cho AI:** vẽ class diagram từ code có sẵn, sinh `FakeGateway` cho test, viết contract test chạy lại cho mọi cài đặt. Nhờ nó liệt kê mọi chỗ `instanceof` theo loại để tìm chỗ thiếu đa hình.

**Tự kiểm trong code AI viết:**

- [ ] Phía gọi nhận interface, không nhận class cụ thể hay lớp cha `Base…`.
- [ ] Không có method ném `UnsupportedOperationException` hay thân rỗng chỉ để "đủ hợp đồng".
- [ ] Constructor không gọi method có thể override; `javac -Xlint:this-escape` không có cảnh báo mới.
- [ ] Abstract class có field và khung chung thật; chỉ có hàm tiện ích thì đổi sang composition.
- [ ] Default method chỉ để tiến hoá API, không chứa logic nghiệp vụ cần trạng thái.
- [ ] Tập biến thể đóng thì dùng `sealed`, `switch` không có `default` nuốt mất biến thể mới.

**Prompt mẫu:**

```text
Tôi cần tách CheckoutService khỏi StripeClient để thêm VNPay và test không cần mạng.
1. Đề xuất interface PaymentGateway chỉ gồm method CheckoutService thật sự gọi (liệt kê chỗ gọi).
2. Chỉ tạo abstract class nếu hai cài đặt chia sẻ field và khung xử lý; nêu rõ phần chia sẻ.
3. Không gọi method có thể override trong constructor.
4. Viết một contract test chạy cho mọi cài đặt, kể cả FakeGateway.
Chưa sửa code cho tới khi tôi duyệt danh sách method.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt lớp cha AI sinh, chọn giữa hai thiết kế, duyệt một vòng lặp đa hình.

### Bài 1: Duyệt `BaseNotifier` AI viết

AI gom code chung của các notifier, mô tả PR: "Chỉ refactor, không đổi hành vi". Lên staging, `EmailNotifier` ném `NullPointerException` khi khởi động. Tìm lỗi, nêu test chứng minh, đề xuất hai cách sửa.

```java
abstract class BaseNotifier {
    private final String template;
    protected BaseNotifier() { this.template = loadTemplate(); }
    protected abstract String loadTemplate();
}

class EmailNotifier extends BaseNotifier {
    private final Path templateDir = Path.of("/etc/notify");
    @Override protected String loadTemplate() {
        return Files.readString(templateDir.resolve("email.txt"));   // bỏ qua IOException cho gọn
    }
}
```

::::deep[Lời giải Bài 1]
Constructor `BaseNotifier` chạy trước khi `templateDir` được gán, nhưng dynamic dispatch vẫn gọi `EmailNotifier.loadTemplate()`; `templateDir` còn `null`, `resolve` ném NPE. Test chứng minh: một unit test chỉ `new EmailNotifier()` là đỏ. Nếu `BaseNotifier` là class `public` với constructor `protected`, `javac -Xlint:this-escape` cũng cảnh báo dòng gọi `loadTemplate()`; mình thử trên JDK 25 thì lint này bỏ qua class chỉ thấy trong package.

Cách sửa:

- **Truyền vào constructor** (chạy mọi bản Java): `protected BaseNotifier(String template)`, lớp con tự đọc file rồi gọi `super(template)`; hoặc factory `EmailNotifier.create(dir)` đọc file trước.
- **Java 25 (JEP 513)**: bỏ initializer của `templateDir`, gán trong prologue: `EmailNotifier(Path dir) { this.templateDir = dir; super(); }`.
- Tốt hơn nữa: không cần lớp cha. Template là dữ liệu, truyền một `TemplateLoader` vào bằng composition.

Mô tả PR cũng sai: đổi thứ tự khởi tạo là đổi hành vi.
::::

### Bài 2: Chọn giữa hai thiết kế cho hệ thống khách sạn

Hệ thống có lễ tân, lao công, quản lý, phòng; lương lao công tính theo số phòng phụ trách và trọng số loại phòng. AI đưa hai phương án: (A) abstract class `Employee` có sẵn `assign(Room)`, `Receptionist` override bằng `throw new UnsupportedOperationException()`; (B) abstract class `Employee` cài đặt interface `Payable`, và chỉ `Housekeeper` cài đặt thêm `RoomAssignable`. Chọn một, giải thích, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2: phương án B, class diagram và code đầy đủ]
Chọn **B**. Ở A, `Receptionist` nhận một hợp đồng nó không giữ được: phía gọi có `Employee` không biết gọi `assign` có an toàn không (vi phạm Liskov và Interface Segregation). Ở B, chỉ ai cài đặt `RoomAssignable` mới được gán phòng; `Hotel.payroll()` không có `if` theo loại nhân viên nhờ đa hình, thêm loại mới chỉ cần thêm class. Lựa chọn đổi khi mọi loại nhân viên đều phụ trách phòng: khi đó `assign` thuộc về hợp đồng chung. Quy tắc lương đổi theo hợp đồng lao động thay vì theo loại thì tách `SalaryPolicy` và dùng composition.

Đề gốc: ít nhất 1 abstract class, 2 interface, có override và overload ít nhất 1 method. Tính năng: cấu hình phòng, cấu hình nhân viên, gán phòng cho nhân viên, xem phòng của một nhân viên, tính lương theo số phòng phụ trách và trọng số.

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

Ví dụ: lao công lương cơ bản 6 000 000, phụ trách một phòng STANDARD (trọng số 1) và một phòng SUITE (trọng số 2), sẽ có lương `6 000 000 + 500 000 × 3 = 7 500 000`. Mình chạy lại trên JDK 25 với thêm một lễ tân lương 7 000 000: `payroll()` ra `14500000`, gán phòng cho lễ tân ném `IllegalArgumentException`.

Điểm thiết kế đáng nói khi phỏng vấn:

- `Hotel.payroll()` không có `if` theo loại nhân viên nhờ đa hình; thêm loại mới chỉ cần thêm class.
- Chỉ ai cài đặt `RoomAssignable` mới được gán phòng, nên `Receptionist` không mang `assign` vô nghĩa: **Interface Segregation Principle**.
- Tiền dùng `BigDecimal`; hệ thống thật nên tách quy tắc lương ra `SalaryPolicy`.
::::

### Bài 3: Duyệt vòng lặp đa hình (Lab 06)

AI viết abstract class `Person`, interface `Trainable` (có default `feedback()`) và vòng lặp dưới đây, mô tả "đa hình, dễ mở rộng". Chỉ ra phần đúng và hai chỗ nên đổi trong code thật.

```java
Person[] people = { new Engineer("Lan", 25, "AI"), new Manager("Minh", 40, 10), new Intern("Hoa", 20) };
String[] topics = {"Cloud Computing", "Leadership", "Git"};
for (int i = 0; i < people.length; i++) {
    Person p = people[i];
    p.introduce();
    p.work();
    if (p instanceof Trainable t) { t.attendTraining(topics[i]); t.feedback(); }
}
```

::::deep[Lời giải Bài 3: code Lab 06 đầy đủ, output và góp ý]
Đề gốc: abstract class `Person` có tên, tuổi, constructor, getter/setter, method tự giới thiệu ("My name is ..., I am ... years old.") và `work()` abstract. Interface `Trainable` có method tham gia đào tạo theo chủ đề và default method cảm ơn sau buổi đào tạo. Lớp con kỹ sư (chuyên môn) và quản lý (quy mô nhóm) cài đặt `Trainable`. Trong `main`, duyệt mảng `Person[]` gọi giới thiệu và `work()`; phần tử nào là `Trainable` thì ép kiểu, gọi đào tạo và lời cảm ơn.

```java
import java.util.List;
import java.util.Objects;

public class Lab06 {
    abstract static class Person {
        private final String name;
        private final int age;

        protected Person(String name, int age) {               // abstract class vẫn có constructor
            this.name = Objects.requireNonNull(name, "name");
            if (age < 0) throw new IllegalArgumentException("age must be >= 0");
            this.age = age;
        }

        public String getName() { return name; }
        public int getAge() { return age; }

        public void introduce() {
            System.out.printf("My name is %s, I am %d years old.%n", name, age);
        }

        public abstract void work();                           // lớp con cụ thể bắt buộc cài đặt
    }

    interface Trainable {
        void attendTraining(String topic);

        default void feedback() {                              // Java 8+: method có thân trong interface
            System.out.println("Thanks for the training session.");
        }
    }

    static final class Engineer extends Person implements Trainable {
        private final String specialty;

        Engineer(String name, int age, String specialty) {
            super(name, age);
            this.specialty = specialty;
        }

        @Override public void work() {
            System.out.printf("Engineer %s is working on %s project.%n", getName(), specialty);
        }

        @Override public void attendTraining(String topic) {
            System.out.printf("Engineer %s is attending training on %s.%n", getName(), topic);
        }
    }

    static final class Manager extends Person implements Trainable {
        private final int teamSize;

        Manager(String name, int age, int teamSize) {
            super(name, age);
            this.teamSize = teamSize;
        }

        @Override public void work() {
            System.out.printf("Manager %s is managing a team of %d people.%n", getName(), teamSize);
        }

        @Override public void attendTraining(String topic) {
            System.out.printf("Manager %s is attending management training on %s.%n", getName(), topic);
        }
    }

    static final class Intern extends Person {                 // không Trainable: để thấy nhánh instanceof false
        Intern(String name, int age) { super(name, age); }
        @Override public void work() { System.out.println("Intern " + getName() + " is shadowing the team."); }
    }

    public static void main(String[] args) {
        Person[] people = {                                    // upcast: mảng kiểu cha chứa object lớp con
            new Engineer("Lan", 25, "AI"),
            new Manager("Minh", 40, 10),
            new Intern("Hoa", 20)
        };
        String[] topics = {"Cloud Computing", "Leadership", "Git"};

        for (int i = 0; i < people.length; i++) {
            Person p = people[i];
            p.introduce();                                     // method chung của lớp cha
            p.work();                                          // dynamic dispatch theo kiểu thật
            if (p instanceof Trainable t) {                    // kiểm tra + ép kiểu một bước (Java 16+)
                t.attendTraining(topics[i]);
                t.feedback();
            }
        }
    }
}
```

```text
My name is Lan, I am 25 years old.
Engineer Lan is working on AI project.
Engineer Lan is attending training on Cloud Computing.
Thanks for the training session.
My name is Minh, I am 40 years old.
Manager Minh is managing a team of 10 people.
Manager Minh is attending management training on Leadership.
Thanks for the training session.
My name is Hoa, I am 20 years old.
Intern Hoa is shadowing the team.
```

Những điểm cần thấy:

- `Person` là abstract vì không có "một người chung chung" nào để `new`. Constructor `protected` của nó vẫn chạy qua `super(...)` của lớp con.
- `work()` abstract buộc mọi lớp con cụ thể phải cài đặt; `introduce()` là code dùng chung nằm ở lớp cha.
- `Trainable` là một **khả năng** không gắn với cây kế thừa: thực tập sinh `Intern` (mình thêm vào để thấy nhánh `false`) là `Person` nhưng không `Trainable`. `feedback()` là default method nên mọi class cài đặt đều có sẵn.
- Trong vòng lặp, `introduce()`/`work()` là đa hình động; `p instanceof Trainable t` (Java 16, JEP 394) gộp kiểm tra và ép kiểu, thay cho `if (p instanceof Trainable) { Trainable t = (Trainable) p; ... }`.

Góp ý cho lời giải:

- `instanceof` rồi downcast là yêu cầu của đề để luyện cú pháp. Code thật nên nhận thẳng `List<Trainable>` hoặc lọc một lần ở biên: `people.stream().filter(Trainable.class::isInstance).map(Trainable.class::cast)`. Downcast rải rác là dấu hiệu thiếu đa hình ([phần 3](/posts/ke-thua-dong-goi-va-da-hinh)).
- Ghép chủ đề theo chỉ số mảng song song (`topics[i]`) dễ lệch; gom vào `record TrainingPlan(Person person, String topic)`.
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [JEP 213: Milling Project Coin](https://openjdk.org/jeps/213): private method trong interface, Java 9.
- [JEP 409: Sealed Classes](https://openjdk.org/jeps/409): Java 17.
- [JEP 394: Pattern Matching for instanceof](https://openjdk.org/jeps/394): Java 16.
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441): Java 21.
- [JEP 513: Flexible Constructor Bodies](https://openjdk.org/jeps/513): Java 25; quy tắc gán field trong prologue, thứ tự prologue/epilogue.
- [JDK 21 release notes](https://www.oracle.com/java/technologies/javase/21-relnote-issues.html): lint `this-escape` mới (JDK-8015831).
::::

## Ghi nhớ

- [ ] Mặc định để phía gọi phụ thuộc interface; abstract class chỉ khi cùng họ chia sẻ trạng thái và khung.
- [ ] Interface có `default`, `static` (Java 8), `private` (Java 9), không có trạng thái; hai default trùng thì override, gọi `A.super.method()`.
- [ ] Sealed + record + `switch`: compiler kiểm tra đủ trường hợp.
- [ ] Static trước instance, cha trước con; `new Child()` lần hai bỏ phần static.
- [ ] Không gọi method override được trong constructor; dùng factory, truyền qua constructor, hoặc gán trước `super()` ở Java 25.
- [ ] Duyệt hierarchy AI viết: không `UnsupportedOperationException`, không `Base…` chỉ để gom tiện ích, có contract test.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| abstraction | /æbˈstrækʃn/ | trừu tượng | "The service depends on an abstraction, not a concrete client." |
| sealed type | /siːld/ | kiểu bị giới hạn lớp con | "Sealed types make switch expressions exhaustive." |
| initialization order | /ɪˌnɪʃələˈzeɪʃn/ | thứ tự khởi tạo | "Static initializers run first, then the parent's constructor, then the child's." |
| abstract method | /ˈæbstrækt ˈmeθəd/ | method chưa có thân | "Every concrete subclass must implement the abstract method." |
| default method | /dɪˈfɔːlt ˈmeθəd/ | method có thân trong interface | "Default methods let us evolve an interface without breaking implementations." |
| template method | /ˈtemplət ˈmeθəd/ | khung thuật toán cố định ở lớp cha | "The base class defines a final template method and leaves one step abstract." |
| diamond problem | /ˈdaɪəmənd ˈprɑːbləm/ | xung đột khi kế thừa từ hai nhánh | "Java avoids the diamond problem for state by allowing only single class inheritance." |
| instance initializer | /ˈɪnstəns ɪˈnɪʃəlaɪzər/ | khối khởi tạo instance `{ }` | "Instance initializers run after the parent constructor and before the constructor body." |

