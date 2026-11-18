---
title: "Enum trong Java: từ hằng số tới class, strategy và switch đủ trường hợp"
description: "Vì sao enum tốt hơn hằng static final, enum là một class (field, constructor, thân riêng từng hằng, strategy), bẫy của valueOf/values/ordinal, switch exhaustive và khi nào chuyển sang sealed interface cộng record."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [enum, enum-constructor, constant-specific-body, enum-valueof, exhaustive-switch]
---

> Cụm bài **Enum và nested class**: **1. Enum là một class** · [2. Enum ở production](/posts/enum-trong-database-va-api) · [3. Nested class và lambda](/posts/nested-class-va-lambda)

Hai chủ đề trong cụm bài này thường bị xem là "cú pháp phụ": enum chỉ để khai báo vài hằng số, nested class chỉ để gom code cho gọn. Thực tế cả hai đều có hệ quả lớn ở production. Một enum lưu sai cách xuống database có thể làm sai toàn bộ dữ liệu cũ chỉ vì ai đó chèn thêm một hằng vào giữa. Một inner class đăng ký làm listener có thể giữ lại cả object 50 MB không bao giờ được thu hồi. Một hằng mới thêm vào enum của API có thể làm client cũ chết khi deserialize.

Phần 1 này đi từ "vì sao enum tốt hơn `static final String`" tới cách thiết kế enum như một class thật (field, method, strategy), các bẫy của `valueOf`/`values()`/`ordinal()`, switch kiểm tra đủ trường hợp, và khi nào enum không đủ mà cần sealed interface cộng record. [Phần 2](/posts/enum-trong-database-va-api) nói về `EnumSet`/`EnumMap`, enum singleton và enum ở biên hệ thống (database, JSON, API); [phần 3](/posts/nested-class-va-lambda) nói về bốn loại nested class, effectively final và lambda. Nên nắm class, constructor, `static` và `final` trước ([OOP phần 1](/posts/lap-trinh-huong-doi-tuong), [phần 2](/posts/bat-bien-equals-hashcode-va-final)). Code dùng Java 21.

## 1. Từ hằng số `static final` đến enum

Cách cũ để biểu diễn một tập giá trị cố định là khai báo hằng số:

```java
public final class Roles {
    public static final String ADMIN = "ADMIN";
    public static final String EDITOR = "EDITOR";
    public static final String VIEWER = "VIEWER";
    private Roles() {}
}

void grant(String role) { ... }

grant(Roles.ADMIN);   // đúng ý
grant("SUPERADMIN");  // vẫn biên dịch được
grant("admin");       // vẫn biên dịch được, nhưng sai chữ hoa
```

Kiểu của tham số là `String`, nên compiler không thể ngăn ai truyền một chuỗi bất kỳ. Dùng `int` (`static final int ADMIN = 1`) còn tệ hơn: log in ra số `1` không ai hiểu, và `grant(STATUS_ACTIVE)` (một hằng `int` của khái niệm khác) vẫn lọt qua.

Enum giải quyết đúng chỗ này: nó là một **kiểu riêng** với một tập giá trị đóng, biết trước lúc biên dịch.

```java
public enum Role { ADMIN, EDITOR, VIEWER }

void grant(Role role) { ... }

grant(Role.ADMIN);     // chỉ nhận được 3 giá trị này (hoặc null)
// grant("ADMIN");     // lỗi biên dịch
```

Lợi ích không chỉ là "an toàn khi làm việc nhóm": enum có `toString()` dễ đọc, so sánh bằng `==` an toàn, dùng được trong `switch` với kiểm tra đủ trường hợp, có `EnumSet`/`EnumMap` chuyên dụng, và quan trọng nhất là gắn được **dữ liệu và hành vi** vào từng giá trị.

:::tradeoff[Enum hay hằng số `String`/`int`]{level=junior}
- **Enum**: kiểu riêng nên compiler chặn giá trị lạ, `switch` kiểm tra đủ trường hợp, gắn được field và method, có `EnumSet`/`EnumMap`. Cái giá: tập giá trị cố định lúc biên dịch, thêm giá trị là phải build và deploy lại.
- **Hằng `String`/`int`**: linh hoạt, nhưng compiler không phân biệt được "chuỗi hợp lệ" với chuỗi bất kỳ; validation dồn hết xuống runtime.
- Chọn enum khi tập giá trị do **code** quyết định và ít đổi (trạng thái đơn hàng, loại thanh toán, quyền hệ thống). Khi tập giá trị do **dữ liệu** quyết định (danh mục sản phẩm, mã tỉnh thành admin tự thêm), lưu nó trong bảng DB, đừng dùng enum hay hằng số.
:::

## 2. Enum là một class

### 2.1. Compiler sinh ra gì

Khai báo `enum Role { ADMIN, EDITOR, VIEWER }` được compiler biến thành gần giống thế này:

```java
public final class Role extends java.lang.Enum<Role> {   // final nếu không hằng nào có thân riêng
    public static final Role ADMIN  = new Role("ADMIN", 0);
    public static final Role EDITOR = new Role("EDITOR", 1);
    public static final Role VIEWER = new Role("VIEWER", 2);
    private static final Role[] $VALUES = { ADMIN, EDITOR, VIEWER };

    private Role(String name, int ordinal) { super(name, ordinal); }

    public static Role[] values() { return $VALUES.clone(); }
    public static Role valueOf(String name) { return Enum.valueOf(Role.class, name); }
}
```

Từ đó suy ra các quy tắc:

- Mỗi hằng là **một object duy nhất** trong JVM (mỗi class loader). Vì vậy so sánh bằng `==` là đúng, và còn an toàn với `null` hơn `equals`.
- Enum đã ngầm `extends Enum<E>` nên **không kế thừa được class khác**, nhưng **implement được interface**.
- Constructor luôn là `private` (viết `public` là lỗi biên dịch). Không thể `new Role(...)`, kể cả bằng reflection.
- `Enum` đã implement `Comparable` (so theo `ordinal`) và `Serializable`. `equals` và `hashCode` là `final`, dựa trên identity.
- Các method có sẵn: `name()` (tên đúng như khai báo, `final`), `ordinal()` (vị trí, bắt đầu từ 0), `toString()` (mặc định bằng `name()`, override được), `compareTo`, `getDeclaringClass()`.

Kiểu `Enum<E extends Enum<E>>` là một ví dụ của recursive generic bound, xem thêm ở [bài generics](/posts/generics-trong-java).

### 2.2. Field, constructor và method

Vì là class, enum có field, constructor và method như bình thường. Field nên là `final`: hằng enum là singleton dùng chung toàn JVM, để field thay đổi được là tạo ra global mutable state.

```java
public enum Priority {
    LOW("Thấp", Duration.ofDays(3)),
    MEDIUM("Trung bình", Duration.ofHours(24)),
    HIGH("Cao", Duration.ofHours(4)),
    CRITICAL("Khẩn cấp", Duration.ofMinutes(30));

    private final String label;
    private final Duration sla;

    Priority(String label, Duration sla) {   // ngầm là private
        this.label = label;
        this.sla = sla;
    }

    public String label() { return label; }
    public Duration sla() { return sla; }

    public boolean needsPaging() {
        return this.compareTo(HIGH) >= 0;   // HIGH và CRITICAL
    }
}
```

Danh sách hằng phải đứng **đầu tiên** trong thân enum, kết thúc bằng dấu `;` nếu sau đó còn field hoặc method.

:::pitfall[Constructor của enum không được dùng static field của chính enum đó]{level=mid}
Các hằng enum được tạo **trước** khi các static field khác của enum được khởi tạo. Vì vậy:
- Truy cập trực tiếp static field trong constructor là lỗi biên dịch: `illegal reference to static field from initializer`.
- Gọi gián tiếp qua một static method thì biên dịch được nhưng chạy sẽ ném `ExceptionInInitializerError` (bên trong là `NullPointerException`, vì map vẫn còn `null`).
- Tham chiếu tới hằng khai báo **sau** trong tham số constructor (`PENDING(EnumSet.of(SHIPPED))`) là lỗi `illegal forward reference`.

Cách đúng: build bảng tra cứu hoặc bảng chuyển trạng thái trong một khối `static { ... }` đặt **sau** các hằng, hoặc dùng một method có `switch` trên `this`.
:::

### 2.3. Thân riêng cho từng hằng (constant-specific body)

Mỗi hằng có thể có thân riêng, override method của enum. Khi đó enum thường khai báo một method `abstract` để buộc **mọi** hằng phải implement:

```java
public enum ShippingMethod {
    STANDARD {
        @Override
        public BigDecimal fee(BigDecimal weightKg) {
            return new BigDecimal("15000").add(weightKg.multiply(new BigDecimal("3000")));
        }
    },
    EXPRESS {
        @Override
        public BigDecimal fee(BigDecimal weightKg) {
            return STANDARD.fee(weightKg).multiply(BigDecimal.TWO);
        }

        @Override
        public boolean trackable() { return true; }
    },
    PICKUP {
        @Override
        public BigDecimal fee(BigDecimal weightKg) { return BigDecimal.ZERO; }
    };

    public abstract BigDecimal fee(BigDecimal weightKg);

    public boolean trackable() { return false; }
}
```

So với một method chứa `switch (this)`, cách này đặt logic của mỗi hằng ngay cạnh hằng đó, và thêm hằng mới mà quên implement `fee` là lỗi biên dịch.

Một chi tiết ít người để ý: hằng có thân riêng thực chất là một **anonymous subclass** của enum. `ShippingMethod.EXPRESS.getClass()` trả về `ShippingMethod$2`, không phải `ShippingMethod`, và `getClass().isEnum()` là `false`. Code cần biết kiểu enum (ví dụ khi tự viết serializer) phải dùng `getDeclaringClass()`.

### 2.4. Implement interface và strategy bằng enum

Enum implement được interface, nên mỗi hằng là một strategy có sẵn, không cần tạo object:

```java
public enum Operation implements DoubleBinaryOperator {
    PLUS("+", (a, b) -> a + b),
    MINUS("-", (a, b) -> a - b),
    TIMES("*", (a, b) -> a * b),
    DIVIDE("/", (a, b) -> a / b);

    private final String symbol;
    private final DoubleBinaryOperator impl;

    Operation(String symbol, DoubleBinaryOperator impl) {
        this.symbol = symbol;
        this.impl = impl;
    }

    @Override
    public double applyAsDouble(double a, double b) { return impl.applyAsDouble(a, b); }

    private static final Map<String, Operation> BY_SYMBOL = new HashMap<>();
    static {
        for (Operation op : values()) BY_SYMBOL.put(op.symbol, op);
    }

    public static Optional<Operation> fromSymbol(String symbol) {
        return Optional.ofNullable(BY_SYMBOL.get(symbol));
    }
}

// Thay cho một chuỗi if (op.equals("+")) ... else if ...
double result = Operation.fromSymbol("*").orElseThrow().applyAsDouble(3, 4);   // 12.0
```

Ở đây có hai cách viết cho cùng một ý: thân riêng cho từng hằng (mục 2.3) và truyền lambda vào constructor. Lambda gọn hơn khi mỗi hằng chỉ khác nhau ở một biểu thức; thân riêng hợp hơn khi mỗi hằng override nhiều method hoặc logic dài.

Vì phía gọi chỉ phụ thuộc vào interface `DoubleBinaryOperator`, sau này có thể thêm một enum khác (`ScientificOperation`) cùng implement interface đó. Đây là cách "mở rộng" một tập giá trị vốn đóng.

:::tradeoff[Strategy bằng enum hay strategy bằng interface và bean]{level=senior}
- **Enum strategy**: tập strategy đóng, biết hết lúc biên dịch, không có state và không cần dependency (công thức tính phí, phép toán, cách làm tròn). Rẻ, không cần cấu hình, `switch` kiểm tra đủ trường hợp.
- **Interface + nhiều implementation là Spring bean**: khi mỗi strategy cần dependency (repository, HTTP client, config), cần mock trong test, hoặc tập strategy mở (plugin, thêm provider thanh toán mới mà không sửa enum). Tra cứu bằng `Map<Type, Strategy>` do container inject.
- Dấu hiệu chọn sai: enum bắt đầu gọi static `ApplicationContext.getBean(...)` hoặc giữ field mutable để "inject" vào. Lúc đó hãy chuyển sang bean, và giữ enum chỉ làm **khoá** để chọn bean.
:::

## 3. `values()`, `valueOf()` và `ordinal()`

`valueOf(String)` đổi tên thành hằng: phân biệt hoa thường, không trim, và **ném exception** chứ không trả `null`.

```java
Color.valueOf("RED");    // RED
Color.valueOf("red");    // IllegalArgumentException: No enum constant Color.red
Color.valueOf(null);     // NullPointerException: Name is null
```

Khi giá trị đến từ người dùng, query param hay file CSV, đừng để exception này bay lên thành lỗi 500. Viết một method tra cứu an toàn, chuẩn hoá đầu vào và trả về `Optional`:

```java
private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
static {
    for (OrderStatus s : values()) BY_NAME.put(s.name(), s);
}

public static Optional<OrderStatus> parse(String raw) {
    if (raw == null) return Optional.empty();
    return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
}
```

:::pitfall[`valueOf` ném exception, phân biệt hoa thường và phụ thuộc locale khi bạn tự `toUpperCase`]{level=mid}
- `Enum.valueOf` ném `IllegalArgumentException` với tên không tồn tại và `NullPointerException` với `null`; nó không bao giờ trả về `null`. Dùng `try/catch` cho luồng bình thường vừa chậm vừa khó đọc; hãy tra cứu qua một `Map` dựng sẵn và trả về `Optional`.
- Nó so khớp chính xác `name()`: `"shipped"` hay `" SHIPPED "` đều hỏng.
- Khi chuẩn hoá, luôn dùng `toUpperCase(Locale.ROOT)`. Với locale tiếng Thổ Nhĩ Kỳ, `"title".toUpperCase()` cho ra `"TİTLE"` (chữ I có chấm), và `valueOf` sẽ thất bại chỉ trên máy chủ cấu hình locale đó.
- Ở tầng web, Spring đổi query param sang enum bằng `valueOf`; giá trị lạ thành `MethodArgumentTypeMismatchException`, cần map sang 400 trong exception handler chứ không để thành 500.
:::

:::pitfall[`values()` tạo một mảng mới ở mỗi lần gọi]{level=mid}
Mảng trong Java luôn thay đổi được, nên `values()` phải trả về một **bản sao** (`$VALUES.clone()`) để không ai sửa được danh sách hằng: `Color.values() == Color.values()` là `false`. Gọi `values()` trong một vòng lặp nóng hoặc trong mỗi lần parse request là cấp phát vô ích. Hãy tính một lần: `private static final List<Color> ALL = List.of(values());` hoặc dựng sẵn `Map` để tra cứu, thay vì duyệt `values()` để tìm theo field.
:::

`ordinal()` là vị trí khai báo. Nó phục vụ cho `EnumSet`/`EnumMap` bên trong JDK; code nghiệp vụ gần như không nên đụng tới nó. Đổi thứ tự khai báo, chèn hằng mới vào giữa, hay xoá một hằng đều làm ordinal của các hằng khác đổi theo. Nếu cần một con số ổn định (mã gửi sang hệ thống khác, mức độ ưu tiên), hãy khai báo field riêng.

`compareTo` cũng dựa trên ordinal. Dùng nó cho "mức độ" như `needsPaging()` ở trên là chấp nhận được khi thứ tự khai báo **chính là** thứ tự nghiệp vụ, nhưng hãy ghi chú điều đó trong code để người sau không sắp xếp lại các hằng theo bảng chữ cái.

## 4. Switch trên enum và kiểm tra đủ trường hợp

Switch expression (Java 14+, xem [Java cơ bản](/posts/toan-tu-va-re-nhanh-java)) trên enum được compiler kiểm tra **exhaustive**: nếu không có `default` và thiếu một hằng, code không biên dịch.

```java
static String label(Status s) {
    return switch (s) {
        case ACTIVE -> "Đang hoạt động";
        case BLOCKED -> "Bị khoá";
    };   // thêm Status.DELETED -> lỗi biên dịch ở đây, đúng điều ta muốn
}
```

Điều này biến việc thêm một hằng mới thành một danh sách việc phải làm do compiler đưa ra. Nhưng nó chỉ đúng khi mọi chỗ dùng được **biên dịch lại**. Nếu enum nằm ở một thư viện được nâng version còn code gọi không build lại, switch expression gặp hằng lạ sẽ ném `MatchException` (Java 21; trước đó là `IncompatibleClassChangeError`). Switch statement kiểu cũ thì lặng lẽ không vào nhánh nào.

Hai chi tiết khác:

- Switch trên một biến enum đang là `null` ném `NullPointerException`, kể cả khi có `default`. Từ Java 21 có thể viết `case null ->` nếu `null` là trường hợp hợp lệ.
- Trong nhãn `case` chỉ viết tên hằng (`case ACTIVE`), không cần `Status.ACTIVE` (từ Java 21 viết đầy đủ cũng được).

:::tradeoff[Có nên viết `default` trong switch trên enum]{level=mid}
- **Không có `default`** (switch expression): compiler báo mọi chỗ cần sửa khi thêm hằng mới. Đây là lựa chọn mặc định cho enum do chính service sở hữu.
- **Có `default`**: tắt kiểm tra đó; hằng mới lặng lẽ rơi vào nhánh `default`, thường là sai nghiệp vụ mà không ai biết.
- Ngoại lệ hợp lý: enum của bên ngoài có thể có thêm giá trị mà ta không kiểm soát (enum từ thư viện, hoặc một giá trị `UNKNOWN` khi deserialize). Khi đó viết `default` nhưng làm nó **ồn ào**: log cảnh báo kèm giá trị, tăng metric, hoặc ném exception rõ ràng, thay vì trả về một giá trị "hợp lý".
:::

### Khi mỗi trường hợp mang dữ liệu khác nhau: sealed interface và record

Enum hợp khi mọi giá trị có **cùng hình dạng** (cùng các field). Khi mỗi trường hợp mang dữ liệu khác nhau, ví dụ thanh toán bằng thẻ cần 4 số cuối, chuyển khoản cần IBAN, ví điện tử cần nhà cung cấp và số dư, thì một enum với một đống field nullable là thiết kế tệ. Java 17+ có công cụ đúng cho việc này: **sealed interface** cộng **record**, và từ Java 21 là **pattern matching trong switch**, cũng được kiểm tra đủ trường hợp.

```java
sealed interface Payment permits Card, BankTransfer, Wallet {}
record Card(String last4) implements Payment {}
record BankTransfer(String iban) implements Payment {}
record Wallet(String provider, BigDecimal balance) implements Payment {}

static String describe(Payment p) {
    return switch (p) {
        case Card c -> "card *" + c.last4();
        case BankTransfer(String iban) -> "bank " + iban;          // record pattern
        case Wallet w when w.balance().signum() == 0 -> "empty wallet";
        case Wallet w -> "wallet " + w.provider();
    };   // không cần default: compiler biết chỉ có 3 kiểu
}
```

:::tradeoff[Enum hay sealed interface cộng record]{level=senior}
- **Enum**: mỗi giá trị là một singleton, cùng tập field, không có state riêng theo từng lần dùng. Có sẵn `values()`, `EnumSet`/`EnumMap`, lưu DB và JSON đơn giản (một chuỗi).
- **Sealed interface + record**: mỗi trường hợp là một kiểu riêng với dữ liệu riêng, tạo được nhiều instance. Switch vẫn exhaustive, nhưng không có `values()`, và lưu DB hay JSON cần thiết kế (cột discriminator, `@JsonTypeInfo`).
- Quy tắc: "đây là **giá trị nào** trong một danh sách cố định" thì dùng enum; "đây là **trường hợp nào**, và mỗi trường hợp mang dữ liệu gì" thì dùng sealed + record. Hai thứ kết hợp được: sealed hierarchy có thể chứa field kiểu enum.
:::

## Bài tập

### 1. Nhập trạng thái đơn hàng an toàn

**Đề (diễn giải):** tạo enum trạng thái đơn hàng gồm chờ xác nhận, đang giao, đã giao, đã huỷ; mỗi trạng thái có mô tả tiếng Việt và một method cho biết đó có phải trạng thái cuối (đã giao hoặc đã huỷ) không. Đọc chuỗi người dùng nhập, in mô tả và cờ trạng thái cuối; nếu nhập sai thì báo không hợp lệ thay vì crash.

**Lời giải:** không dùng `valueOf` trực tiếp (nó ném exception và phân biệt hoa thường); dựng map tra cứu một lần và chuẩn hoá đầu vào.

```java
import java.util.*;

public class OrderStatusDemo {
    enum OrderStatus {
        PENDING("Chờ xác nhận"),
        SHIPPED("Đang giao hàng"),
        DELIVERED("Đã giao"),
        CANCELLED("Đã huỷ");

        private final String label;

        OrderStatus(String label) { this.label = label; }

        public String label() { return label; }

        public boolean isFinal() {
            return this == DELIVERED || this == CANCELLED;
        }

        private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
        static {
            for (OrderStatus s : values()) BY_NAME.put(s.name(), s);
        }

        public static Optional<OrderStatus> parse(String raw) {
            if (raw == null) return Optional.empty();
            return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
        }
    }

    public static void main(String[] args) {
        for (String input : List.of("delivered", " SHIPPED ", "SHIPPING")) {
            OrderStatus.parse(input).ifPresentOrElse(
                s -> System.out.printf("%s -> %s, final=%b%n", input, s.label(), s.isFinal()),
                () -> System.out.printf("%s -> invalid status%n", input));
        }
    }
}
// delivered -> Đã giao, final=true
//  SHIPPED  -> Đang giao hàng, final=false
// SHIPPING -> invalid status
```

Map được dựng trong khối `static` đặt sau các hằng, nên không dính lỗi "constructor dùng static field".

### 2. Nâng cấp thành máy trạng thái

**Đề:** mở rộng bài 1 thành máy trạng thái thật: thêm trạng thái đã thanh toán và đã hoàn tiền, khai báo trạng thái nào được chuyển sang trạng thái nào, và chặn chuyển sai (ví dụ đã giao rồi thì không huỷ được).

**Lời giải:** bảng chuyển trạng thái là `EnumMap<OrderStatus, Set<OrderStatus>>` dựng trong khối `static` (không thể truyền `EnumSet.of(SHIPPED)` vào constructor của `PENDING` vì là forward reference). Khối static cũng kiểm tra mọi trạng thái đều đã được khai báo, để thêm hằng mới mà quên thì app hỏng ngay lúc khởi động chứ không hỏng ở giữa một request.

```java
enum OrderStatus {
    PENDING, PAID, SHIPPED, DELIVERED, CANCELLED, REFUNDED;

    private static final Map<OrderStatus, Set<OrderStatus>> NEXT = new EnumMap<>(OrderStatus.class);
    static {
        NEXT.put(PENDING, EnumSet.of(PAID, CANCELLED));
        NEXT.put(PAID, EnumSet.of(SHIPPED, REFUNDED));
        NEXT.put(SHIPPED, EnumSet.of(DELIVERED));
        NEXT.put(DELIVERED, EnumSet.of(REFUNDED));
        NEXT.put(CANCELLED, EnumSet.noneOf(OrderStatus.class));
        NEXT.put(REFUNDED, EnumSet.noneOf(OrderStatus.class));
        for (OrderStatus s : values()) {
            if (!NEXT.containsKey(s)) throw new IllegalStateException("No transitions for " + s);
        }
    }

    public boolean canMoveTo(OrderStatus target) { return NEXT.get(this).contains(target); }

    public boolean isTerminal() { return NEXT.get(this).isEmpty(); }
}

final class Order {
    private final String id;
    private OrderStatus status = OrderStatus.PENDING;

    Order(String id) { this.id = id; }

    void moveTo(OrderStatus target) {
        if (!status.canMoveTo(target)) {
            throw new IllegalStateException(
                "Order %s: %s -> %s is not allowed".formatted(id, status, target));
        }
        status = target;
    }
}

Order o = new Order("A001");
o.moveTo(OrderStatus.PAID);
o.moveTo(OrderStatus.SHIPPED);
o.moveTo(OrderStatus.CANCELLED);   // IllegalStateException: Order A001: SHIPPED -> CANCELLED is not allowed
```

Cách khác: method `Set<OrderStatus> next()` với switch expression trên `this`. Ưu điểm là compiler bắt thiếu hằng ngay lúc build; nhược điểm là tạo `EnumSet` mới mỗi lần gọi trừ khi cache lại. Trong hệ thống thật, khi chuyển trạng thái còn có điều kiện phụ (chỉ hoàn tiền trong 7 ngày), logic đó thuộc về service; enum chỉ giữ bảng chuyển hợp lệ.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao nên dùng enum thay cho các hằng `static final String`?]{level=junior}
Enum là một kiểu riêng nên compiler chỉ cho truyền đúng các giá trị đã khai báo; với `String`, bất kỳ chuỗi nào cũng biên dịch được và lỗi chỉ lộ ra lúc chạy. Enum còn so sánh được bằng `==`, dùng trong switch có kiểm tra đủ trường hợp, gắn được field và method cho từng giá trị, và có `EnumSet`/`EnumMap` hiệu năng cao.
:::

:::interview[Enum có constructor không? Vì sao không gọi `new` được?]{level=junior}
Có, enum có field, constructor và method như class. Constructor luôn là `private` (ngầm định), vì các instance duy nhất là các hằng được JVM tạo một lần khi load enum. Không thể `new`, không thể tạo bằng reflection (`Cannot reflectively create enum objects`), và enum không kế thừa class khác được vì đã ngầm `extends Enum`, nhưng implement interface thì được.
:::

:::interview[So sánh hai giá trị enum bằng `==` hay `equals`?]{level=junior}
Dùng `==`. Mỗi hằng là một instance duy nhất nên `==` đúng về ngữ nghĩa, nhanh, an toàn với `null` (`status == Status.ACTIVE` không ném NPE khi `status` null), và được kiểm tra kiểu lúc biên dịch: so sánh hai enum khác loại bằng `==` là lỗi biên dịch, trong khi `equals` thì lặng lẽ trả `false`.
:::

### Mid

:::interview[`Status.valueOf("active")` với hằng tên `ACTIVE` cho kết quả gì? Bạn parse enum từ input người dùng thế nào?]{level=mid}
Ném `IllegalArgumentException`, vì `valueOf` so khớp chính xác `name()`, phân biệt hoa thường; `null` thì ném `NullPointerException`. Với input bên ngoài, dựng sẵn một `Map<String, Status>` (hoặc theo mã riêng), chuẩn hoá bằng `strip()` và `toUpperCase(Locale.ROOT)`, trả về `Optional`, và ở tầng web map giá trị không hợp lệ sang 400 chứ không để thành 500.
:::

:::interview[Switch expression trên enum không có `default`. Thêm một hằng mới vào enum thì chuyện gì xảy ra?]{level=mid}
Nếu code dùng được biên dịch lại: lỗi biên dịch "the switch expression does not cover all possible input values", đây là điều tốt vì compiler chỉ ra mọi chỗ cần xử lý. Nếu enum nằm ở thư viện được nâng version mà code gọi không build lại: lúc chạy gặp hằng mới, switch expression ném `MatchException` (Java 21; trước đó `IncompatibleClassChangeError`). Thêm `default` sẽ tắt kiểm tra này, nên chỉ thêm khi enum do bên ngoài sở hữu, và làm nhánh `default` báo lỗi rõ ràng.
:::

### Senior

:::interview[Khi nào bạn chọn sealed interface cộng record thay vì enum?]{level=senior}
Khi các trường hợp mang dữ liệu khác nhau: thanh toán bằng thẻ cần 4 số cuối, chuyển khoản cần số tài khoản, ví điện tử cần nhà cung cấp. Enum buộc mọi hằng có cùng field và là singleton, nên sẽ thành một đống field nullable. Sealed interface + record cho mỗi trường hợp một kiểu với dữ liệu riêng, nhiều instance, và switch pattern matching vẫn được kiểm tra đủ trường hợp. Đổi lại mất `values()`, `EnumSet`/`EnumMap`, và lưu DB hay JSON phải thiết kế discriminator. Nếu chỉ là danh sách giá trị cố định cùng hình dạng thì vẫn dùng enum.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| enumeration | /ɪˌnuːməˈreɪʃn/ | kiểu liệt kê | "An enumeration gives us a closed set of values checked at compile time." |
| constant-specific body | /ˈkɑːnstənt spəˈsɪfɪk/ | thân riêng của từng hằng | "Each constant has a constant-specific body that overrides the abstract method." |
| ordinal | /ˈɔːrdənl/ | số thứ tự khai báo | "I never persist the ordinal, because reordering the constants would corrupt the data." |
| exhaustive | /ɪɡˈzɔːstɪv/ | đầy đủ mọi trường hợp | "The switch expression is exhaustive, so the compiler flags every place to update." |
| sealed interface | /siːld ˈɪntərfeɪs/ | interface giới hạn implementation | "When each case carries different data, I use a sealed interface with records." |
| type safety | /taɪp ˈseɪfti/ | an toàn kiểu | "Enums give us type safety that String constants can't." |
| lookup table | /ˈlʊkʌp ˈteɪbl/ | bảng tra cứu | "I build a lookup table once in a static block instead of looping over values()." |
| state machine | /steɪt məˈʃiːn/ | máy trạng thái | "The order status enum doubles as a small state machine with allowed transitions." |

---

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
