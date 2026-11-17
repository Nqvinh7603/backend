---
title: "Enum và nested class trong Java: enum như một class, EnumMap, inner class, anonymous class và lambda"
description: "Enum là một class đầy đủ: field, constructor, thân riêng cho từng hằng, strategy, EnumSet/EnumMap, singleton, lưu DB và tiến hoá trong API; cùng bốn loại nested class, rò rỉ bộ nhớ của inner class, effectively final và anonymous class so với lambda."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [enum, enummap, nested-class, inner-class-memory-leak, anonymous-class, lambda]
---

Hai chủ đề trong bài này thường bị xem là "cú pháp phụ": enum chỉ để khai báo vài hằng số, nested class chỉ để gom code cho gọn. Thực tế cả hai đều có hệ quả lớn ở production. Một enum lưu sai cách xuống database có thể làm sai toàn bộ dữ liệu cũ chỉ vì ai đó chèn thêm một hằng vào giữa. Một inner class đăng ký làm listener có thể giữ lại cả object 50 MB không bao giờ được thu hồi. Một hằng mới thêm vào enum của API có thể làm client cũ chết khi deserialize.

Bài này đi từ "vì sao enum tốt hơn `static final String`" tới cách thiết kế enum như một class thật (field, method, strategy), các bẫy của `valueOf`/`values()`/`ordinal()`, cách enum sống ở biên hệ thống (DB, JSON, API), rồi chuyển sang bốn loại nested class, chuyện tham chiếu ẩn tới outer object, quy tắc effectively final và khác biệt thật sự giữa anonymous class và lambda. Code dùng Java 21.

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

Switch expression (Java 14+, xem [Java cơ bản](/posts/java-co-ban)) trên enum được compiler kiểm tra **exhaustive**: nếu không có `default` và thiếu một hằng, code không biên dịch.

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

## 5. EnumSet và EnumMap

Khi key là enum, đừng dùng `HashSet`/`HashMap`. JDK có hai cấu trúc chuyên dụng, nhanh và gọn hơn nhiều:

```java
enum Permission { READ, WRITE, DELETE, ADMIN }

Set<Permission> editor = EnumSet.of(Permission.READ, Permission.WRITE);
Set<Permission> others = EnumSet.complementOf(EnumSet.copyOf(editor));   // [DELETE, ADMIN]
Set<Permission> upToWrite = EnumSet.range(Permission.READ, Permission.WRITE);

Map<PaymentMethod, Long> totals = new EnumMap<>(PaymentMethod.class);
totals.merge(PaymentMethod.CARD, 100L, Long::sum);
```

- `EnumSet` là một **bit vector**: mỗi hằng là một bit ở vị trí `ordinal`. `contains`, `add`, `remove` là phép toán bit; `containsAll`, `retainAll` trên hai `EnumSet` là AND/OR giữa các `long`.
- `EnumMap` là một **mảng** đánh chỉ số bằng `ordinal`: không tính hash, không có collision, không tạo `Entry` object cho mỗi phần tử.
- Cả hai duyệt theo **thứ tự khai báo** của enum, ổn định và dễ đoán (khác với `HashMap`).
- Cả hai không nhận `null` làm phần tử hay key (`NullPointerException`). Cả hai không thread-safe; cần thì bọc bằng `Collections.synchronizedMap` hoặc dùng `ConcurrentHashMap`.

`EnumSet` thay thế hoàn toàn kiểu "bit flags" (`int flags = READ | WRITE`) của C: cùng hiệu năng nhưng có kiểu, in ra đọc được.

:::til[`EnumSet` có hai bản cài đặt, chọn tự động theo số hằng]{level=mid}
`EnumSet` là abstract class; các factory method (`of`, `noneOf`, `allOf`) chọn implementation theo số hằng của enum. Enum có tối đa 64 hằng dùng `RegularEnumSet`, lưu toàn bộ tập trong **một** `long`. Enum lớn hơn dùng `JumboEnumSet`, một mảng `long[]`. Vì vậy một `EnumSet` quyền hạn hay ngày trong tuần thực chất chỉ là một con số 64 bit, và phép hợp/giao giữa hai tập là một phép OR/AND.
:::

## 6. Enum singleton

Một enum có đúng một hằng là cách viết singleton mà Effective Java khuyên dùng:

```java
public enum IdGenerator {
    INSTANCE;

    private final AtomicLong sequence = new AtomicLong();

    public long next() { return sequence.incrementAndGet(); }
}

long id = IdGenerator.INSTANCE.next();
```

Lý do nó tốt hơn singleton tự viết (`private static final` + constructor `private`):

- **Thread-safe khi khởi tạo** miễn phí: JVM đảm bảo class được khởi tạo đúng một lần, kể cả nhiều thread cùng truy cập. Không cần double-checked locking.
- **Chống reflection**: `Constructor.newInstance` trên enum ném `IllegalArgumentException: Cannot reflectively create enum objects`. Với class thường, `setAccessible(true)` là tạo được instance thứ hai.
- **Chống serialization**: deserialize một hằng enum luôn trả về **đúng** instance đang có trong JVM. Singleton thường phải tự viết `readResolve()` mới đạt được điều này.

Nhược điểm: không lazy được theo nghĩa riêng (khởi tạo khi enum được load lần đầu, thường là đủ), không kế thừa class khác được, và như mọi singleton tĩnh, khó thay thế trong test. Trong ứng dụng Spring, singleton thường là **bean scope singleton** do container quản lý (xem [IoC và DI](/posts/ioc-va-dependency-injection)); enum singleton hợp với tiện ích không có dependency và code ngoài container.

## 7. Enum ở biên hệ thống: database, API, serialization

Bên trong một JVM, enum rất an toàn. Rắc rối bắt đầu khi giá trị enum **rời khỏi** JVM: xuống DB, ra JSON, sang service khác. Khi đó, tên và thứ tự hằng trở thành một phần của **hợp đồng** với dữ liệu cũ và với client.

### 7.1. JPA: `ORDINAL`, `STRING` hay mã ổn định

`@Enumerated` mặc định là `EnumType.ORDINAL`, tức lưu số thứ tự. Bài [ORM và JPA](/posts/orm-va-jpa) đã nhắc phải dùng `STRING`; ở đây là lý do chi tiết.

:::pitfall[`EnumType.ORDINAL` lưu vị trí khai báo, nên sắp xếp lại enum là làm hỏng dữ liệu cũ]{level=mid}
Với `ORDINAL`, cột chứa `0, 1, 2...`. Chèn `PAID` vào giữa `PENDING` và `SHIPPED` khiến mọi bản ghi `SHIPPED` cũ (đang lưu `1`) bây giờ đọc ra là `PAID`. Không có exception nào, dữ liệu chỉ lặng lẽ sai, và thường bị phát hiện khi khách hàng phàn nàn. Xoá một hằng còn tệ hơn: các số phía sau đều lệch. Đây là lỗi không đảo ngược được nếu không có backup. Luôn dùng `@Enumerated(EnumType.STRING)` hoặc một `AttributeConverter` với mã riêng; cân nhắc thêm CHECK constraint ở DB để giá trị lạ bị chặn ngay.
:::

`STRING` an toàn với việc sắp xếp lại, nhưng lại gắn tên hằng Java với dữ liệu: đổi tên `E_WALLET` thành `WALLET` để code đẹp hơn là phải migrate dữ liệu, và mọi service khác đọc chung bảng đó cũng phải đổi theo. Cách tách hẳn hai thứ là cho enum một **mã ổn định** và dùng converter:

```java
public enum PaymentMethod {
    CARD("C"), BANK_TRANSFER("B"), E_WALLET("W");

    private final String code;
    PaymentMethod(String code) { this.code = code; }
    public String code() { return code; }

    private static final Map<String, PaymentMethod> BY_CODE =
        Arrays.stream(values()).collect(Collectors.toUnmodifiableMap(PaymentMethod::code, m -> m));

    public static PaymentMethod fromCode(String code) {
        PaymentMethod m = BY_CODE.get(code);
        if (m == null) throw new IllegalArgumentException("Unknown payment method code: " + code);
        return m;
    }
}

@Converter(autoApply = true)
public class PaymentMethodConverter implements AttributeConverter<PaymentMethod, String> {
    @Override
    public String convertToDatabaseColumn(PaymentMethod m) { return m == null ? null : m.code(); }

    @Override
    public PaymentMethod convertToEntityAttribute(String code) {
        return code == null ? null : PaymentMethod.fromCode(code);
    }
}
```

Lưu ý: khi để Hibernate 6 tự sinh schema, cột enum thường đi kèm CHECK constraint liệt kê các giá trị (hoặc kiểu `ENUM` native trên MySQL). Thêm hằng mới vào Java mà chưa chạy migration sửa constraint thì INSERT sẽ lỗi. Ở production, schema nên được quản lý bằng Flyway/Liquibase và migration này phải đi **trước** bản deploy dùng hằng mới.

:::tradeoff[`EnumType.STRING` hay `AttributeConverter` với mã ổn định]{level=senior}
- **`STRING`**: không cần code thêm, dữ liệu đọc được ngay trong SQL. Cái giá: tên hằng Java trở thành hợp đồng với DB; đổi tên là migration, và cột tốn chỗ hơn một mã ngắn.
- **Converter + mã riêng**: tên trong code đổi thoải mái, mã DB ổn định và ngắn, có thể khớp với mã của hệ thống cũ. Cái giá: thêm code, phải đảm bảo mã duy nhất (map dựng bằng `toUnmodifiableMap` sẽ ném lỗi ngay khi khởi động nếu trùng), và query JPQL so sánh với hằng vẫn chạy nhưng ai đọc SQL thô phải biết bảng mã.
- `ORDINAL` gần như không bao giờ là lựa chọn đúng; tiết kiệm vài byte không đáng với rủi ro hỏng dữ liệu.
:::

### 7.2. Enum trong API và việc tiến hoá

Đổi tên hay xoá một hằng trong enum được public qua REST API là breaking change rõ ràng. Điều ít người nghĩ tới: **thêm** một hằng cũng có thể là breaking change với client.

:::pitfall[Thêm một giá trị enum vào response API có thể làm client cũ chết]{level=senior}
Client Java dùng Jackson với cấu hình mặc định gặp một chuỗi enum không biết sẽ ném `InvalidFormatException`, cả response không parse được. Client có switch exhaustive trên enum đó (Kotlin `when`, TypeScript union, Java sau khi generate code từ OpenAPI) sẽ hỏng logic hoặc ném lỗi. Cách làm:
- Phía server: ghi rõ trong tài liệu API rằng enum có thể có thêm giá trị; không bao giờ đổi tên hay xoá, chỉ deprecate; khi cần, bật giá trị mới sau khi client đã nâng cấp.
- Phía client (tolerant reader): thêm hằng `UNKNOWN` đánh dấu `@JsonEnumDefaultValue` và bật `DeserializationFeature.READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`, rồi xử lý `UNKNOWN` một cách an toàn.
- Với request đầu vào, ngược lại, nên **từ chối** giá trị lạ bằng 400 thay vì lặng lẽ map sang `UNKNOWN`.
:::

Xem thêm phần thiết kế và version API ở [Web và REST API](/posts/web-va-rest-api).

### 7.3. Serialization của enum

**Java serialization** đối xử với enum đặc biệt: chỉ ghi **tên** hằng. Khi đọc lại, JVM gọi `Enum.valueOf` để lấy instance đang có. Hệ quả:

- Field của hằng enum **không** được serialize. Nếu (dù không nên) enum có field mutable, giá trị sau khi deserialize là giá trị hiện tại trong JVM nhận, không phải giá trị lúc ghi.
- `serialVersionUID` khai báo trong enum bị bỏ qua (luôn là `0L`); các method `readObject`, `writeObject`, `readResolve` tự viết cũng bị bỏ qua.
- Đổi tên hoặc xoá hằng làm dữ liệu đã serialize trước đó không đọc lại được (`InvalidObjectException`).

**Jackson** mặc định cũng ghi `name()` (không phải `toString()`, trừ khi bật `WRITE_ENUMS_USING_TO_STRING`). Muốn JSON dùng mã riêng, đặt `@JsonValue` trên method trả về mã, và một static factory có `@JsonCreator` để đọc lại.

:::til[Deserialize enum chỉ dựa vào tên, không mang theo field]{level=mid}
Java serialization ghi một hằng enum chỉ bằng tên của nó và đọc lại bằng `Enum.valueOf`, nên kết quả luôn là **đúng instance** đang có trong JVM (`deserialized == Singleton.INSTANCE` là `true`). Field của enum không được ghi: ghi ra lúc field là 42, sửa thành 7, đọc lại sẽ thấy 7. Đây chính là lý do enum là singleton chống được serialization, và cũng là lý do `serialVersionUID` hay `readResolve` trong enum chẳng có tác dụng gì.
:::

Một chi tiết nhỏ: `hashCode()` của enum là identity hash, **khác nhau giữa các lần chạy JVM**. Đừng dùng nó để chia partition, tính shard hay lưu xuống đâu đó; dùng `name().hashCode()` hoặc một mã riêng nếu cần giá trị ổn định.

## 8. Nested class: bốn loại

Java cho phép khai báo class bên trong class khác. Có bốn loại, khác nhau ở chỗ có gắn với một instance của outer class hay không và phạm vi sử dụng:

| Loại | Khai báo ở đâu | Gắn với outer instance | Truy cập được | Dùng điển hình |
| --- | --- | --- | --- | --- |
| Static nested class | Trong thân class, có `static` | Không | Static member của outer (kể cả `private`) | Builder, node của cấu trúc dữ liệu, DTO phụ |
| Inner class | Trong thân class, không `static` | Có (`Outer.this`) | Mọi member của outer instance | Iterator của collection, view lên dữ liệu outer |
| Local class | Trong method/khối lệnh, có tên | Có, nếu ở ngữ cảnh non-static | Outer + biến cục bộ effectively final | Helper dùng nhiều lần trong một method |
| Anonymous class | Ngay trong biểu thức `new`, không tên | Có, nếu ở ngữ cảnh non-static | Như local class | Implement một interface/class một lần |

Record, enum và interface khai báo lồng (kể cả trong method, từ Java 16) đều **ngầm là static**.

```mermaid
flowchart TD
  A["Cần một kiểu phụ cho class này"] --> B{"Chỉ là một hàm của interface có 1 method?"}
  B -->|Có| L["Lambda hoặc method reference"]
  B -->|Không| C{"Cần đọc state của một outer instance cụ thể?"}
  C -->|Không| D{"Là dữ liệu bất biến?"}
  D -->|Có| R["Record lồng (ngầm static)"]
  D -->|Không| S["Static nested class"]
  C -->|Có| E{"Chỉ dùng trong một method?"}
  E -->|Không| I["Inner class"]
  E -->|"Có, dùng 1 lần"| AN["Anonymous class"]
  E -->|"Có, dùng nhiều lần"| LC["Local class"]
```

Mặc định là **static nested**; chỉ bỏ `static` khi thật sự cần outer instance.

### 8.1. Static nested class

Static nested class chỉ là một class top-level được đặt trong namespace của class khác. Nó không giữ tham chiếu tới outer instance, nhưng truy cập được member `private` của outer (và ngược lại). Ví dụ kinh điển là Builder:

```java
public final class HttpCall {
    private final String url;
    private final String method;
    private final Map<String, String> headers;
    private final Duration timeout;

    private HttpCall(Builder b) {
        this.url = b.url;
        this.method = b.method;
        this.headers = Map.copyOf(b.headers);
        this.timeout = b.timeout;
    }

    public static Builder to(String url) { return new Builder(url); }

    public static final class Builder {
        private final String url;
        private String method = "GET";
        private final Map<String, String> headers = new LinkedHashMap<>();
        private Duration timeout = Duration.ofSeconds(5);

        private Builder(String url) { this.url = Objects.requireNonNull(url, "url"); }

        public Builder method(String method) { this.method = method; return this; }
        public Builder header(String name, String value) { headers.put(name, value); return this; }
        public Builder timeout(Duration timeout) { this.timeout = timeout; return this; }
        public HttpCall build() { return new HttpCall(this); }
    }
}

HttpCall call = HttpCall.to("https://api.example.com/orders")
        .method("POST")
        .header("Content-Type", "application/json")
        .build();
```

Builder phải là static: lúc dùng builder thì chưa có `HttpCall` nào để làm outer instance. Các ví dụ khác trong JDK: `HashMap.Node`, `Map.Entry`, `AbstractMap.SimpleEntry`.

### 8.2. Inner class và tham chiếu ẩn tới outer

Inner class (non-static) gắn với một instance của outer. Phải có outer object mới tạo được inner object, và bên trong inner class có thể dùng field của outer như của chính mình:

```java
public class Playlist {
    private final List<String> songs = new ArrayList<>();
    private int version;

    public class Cursor {
        private int index;
        private final int expectedVersion = version;   // đọc field của outer

        public String next() {
            if (version != expectedVersion) throw new ConcurrentModificationException();
            return songs.get(index++);                 // tương đương Playlist.this.songs
        }
    }
}

Playlist playlist = new Playlist();
Playlist.Cursor cursor = playlist.new Cursor();        // cú pháp outer.new Inner()
```

Để làm được điều đó, compiler thêm vào inner class một field ẩn, `final Playlist this$0`, và một tham số ẩn cho constructor. Mỗi `Cursor` giữ một tham chiếu mạnh tới `Playlist` đã tạo ra nó. Đây chính là cách `ArrayList.iterator()` hoạt động (`ArrayList.Itr` là inner class), và là trường hợp dùng inner class đúng: object phụ chỉ có nghĩa khi gắn với object chính.

Từ Java 16, inner class được phép khai báo static member (trước đó là lỗi biên dịch).

:::pitfall[Inner class và lambda giữ tham chiếu ẩn tới outer object, gây rò rỉ bộ nhớ]{level=senior}
Mỗi instance inner class (và anonymous class, và lambda có dùng `this` hay field) giữ một tham chiếu mạnh tới outer object. Nếu object phụ đó được đưa vào một nơi sống lâu, như listener đăng ký vào event bus tĩnh, task trong executor chạy mãi, entry trong cache, thì outer object (cùng mọi thứ nó giữ) không bao giờ được GC thu hồi. Thử nghiệm: một `ReportJob` giữ buffer 50 MB, đăng ký một inner class listener có tăng biến đếm `handled++`; tạo 100 job với `-Xmx512m` là `OutOfMemoryError`. Sửa bằng cách đổi listener thành static nested class chỉ nhận đúng thứ nó cần (một `AtomicInteger`), và luôn huỷ đăng ký khi job kết thúc. Heap dump sẽ cho thấy đường giữ dạng `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`.
:::

:::til[Từ JDK 18, javac bỏ field `this$0` nếu inner class không dùng tới outer]{level=senior}
Trước JDK 18, mọi inner class và anonymous class trong ngữ cảnh non-static đều có field `this$0`, kể cả khi không dùng. Từ JDK 18 (JDK-8271623), javac chỉ giữ field đó khi thân class thật sự dùng tới outer instance; ngoại lệ là class `Serializable`, vẫn luôn giữ. Kiểm tra bằng `Inner.class.getDeclaredFields()`: inner class trống không có `this$0`, nhưng chỉ cần thân class đọc một field của outer là nó xuất hiện. Vì vậy một anonymous `HashMap` (vốn Serializable) trong method non-static vẫn luôn giữ outer. Đừng dựa vào tối ưu này để tránh rò rỉ; mặc định vẫn là dùng static nested.
:::

### 8.3. Local class

Local class được khai báo trong một method hoặc khối lệnh, có tên, chỉ dùng được trong phạm vi đó. Nó đọc được field của outer và các biến cục bộ **effectively final**:

```java
void exportReport(List<Order> orders, String tenant) {
    class Row {
        final String id;
        final String amount;
        Row(Order o) {
            this.id = tenant + "-" + o.id();            // dùng biến cục bộ của method
            this.amount = o.total().toPlainString();
        }
        String toCsv() { return id + "," + amount; }
    }
    orders.stream().map(Row::new).map(Row::toCsv).forEach(System.out::println);
}
```

Local class ít gặp trong code hiện đại, vì phần lớn trường hợp đã có lambda hoặc **local record** thay thế. Lưu ý: local record, local enum và local interface (Java 16+) ngầm là static, nên **không** đọc được biến cục bộ hay `this` của method bao quanh; viết `record R(int v) { String show() { return prefix + v; } }` với `prefix` là biến cục bộ là lỗi biên dịch. Muốn dùng giá trị đó, truyền nó vào làm component của record.

### 8.4. Anonymous class

Anonymous class khai báo và tạo instance trong cùng một biểu thức, không có tên. Nó có thể implement một interface hoặc extends một class (kể cả abstract class), có field và nhiều method:

```java
Comparator<Order> byTotalDesc = new Comparator<>() {
    @Override
    public int compare(Order a, Order b) {
        return b.total().compareTo(a.total());
    }
};
```

Trước Java 8, đây là cách duy nhất để truyền "một hàm" đi. Ngày nay, với interface chỉ có một abstract method, lambda thay thế gần như hoàn toàn. Anonymous class còn chỗ đứng khi cần extends một abstract class, implement interface nhiều method, hoặc cần state riêng.

:::pitfall[Double brace initialization tạo một anonymous subclass giữ outer object]{level=mid}
`new HashMap<>() {{ put("a", 1); }}` trông như cú pháp khởi tạo đặc biệt, nhưng thực ra là **anonymous subclass** của `HashMap` với một instance initializer. Hệ quả: mỗi chỗ dùng sinh ra một class mới (`Outer$1`, `Outer$2`...), `getClass()` không còn là `HashMap`, và vì `HashMap` là `Serializable` nên trong method non-static, object luôn giữ field `this$0` trỏ tới outer object, kể cả từ JDK 18. Trả map đó ra ngoài hay đưa vào cache là giữ luôn outer. Dùng `Map.of(...)`, `List.of(...)` (bất biến) hoặc tạo map rồi `put` bình thường.
:::

## 9. Effectively final: vì sao lambda và anonymous class chỉ đọc được biến cục bộ "gán một lần"

Lambda, anonymous class và local class chỉ được dùng biến cục bộ là `final` hoặc **effectively final** (không bị gán lại sau khi khởi tạo). Lý do nằm ở cách chúng được cài đặt: biến cục bộ sống trên stack của method, còn lambda có thể chạy sau khi method đã return, thậm chí trên thread khác. Vì vậy compiler **sao chép giá trị** của biến vào object lambda (thành field hoặc tham số ẩn). Nếu cho phép gán lại biến sau đó, bản sao và bản gốc sẽ lệch nhau; Java chọn cấm luôn để không ai phải đoán.

```java
int count = 0;
Runnable r = () -> count++;   // lỗi: local variables referenced from a lambda expression
                              //      must be final or effectively final
```

Quy tắc này chỉ áp dụng cho **biến cục bộ**. Field của object thì đọc ghi thoải mái, vì lambda giữ `this` chứ không sao chép field. Xem thêm ví dụ cơ bản ở [Java cơ bản phần 2](/posts/java-co-ban-phan-2).

:::pitfall[Lách effectively final bằng mảng một phần tử hay `AtomicInteger` thường là sai thiết kế]{level=mid}
Mẹo `int[] counter = {0}; list.forEach(x -> counter[0]++);` biên dịch được vì biến `counter` không bị gán lại, chỉ nội dung mảng đổi. Nhưng nó đưa state mutable dùng chung vào lambda: với `parallelStream()` hay khi lambda chạy trên executor, `counter[0]++` là race condition và kết quả sai mà không có lỗi gì. Với stream, hãy dùng thao tác gộp có sẵn (`count()`, `sum()`, `reduce`, `Collectors.groupingBy(..., counting())`). Nếu thật sự cần biến đếm dùng chung giữa các thread, dùng `AtomicInteger`/`LongAdder` một cách có chủ đích, không phải như một mẹo để qua compiler. Xem thêm về race condition ở [bài thread và concurrency](/posts/thread-va-concurrency-co-ban).
:::

## 10. Anonymous class và lambda khác nhau thế nào

Lambda không phải là "cú pháp ngắn của anonymous class". Hai thứ khác nhau ở ngữ nghĩa lẫn cách JVM chạy:

| Khía cạnh | Anonymous class | Lambda |
| --- | --- | --- |
| `this` | Chính object anonymous class | Object của class bao quanh (lexical scope) |
| Target | Interface bất kỳ hoặc class (kể cả abstract) | Chỉ functional interface (một abstract method) |
| State, nhiều method | Có field, nhiều method, initializer | Không có field riêng |
| Phạm vi tên biến | Scope mới, được khai báo trùng tên biến bên ngoài (shadowing) | Cùng scope với method bao quanh, khai báo trùng tên là lỗi |
| Biên dịch | Một file `.class` riêng (`Outer$1.class`) cho mỗi chỗ khai báo | Thân lambda thành private method trong class bao quanh; class thật được sinh lúc runtime qua `invokedynamic` + `LambdaMetafactory` |
| Instance | Mỗi lần biểu thức chạy là một object mới | Lambda không capture gì thường được dùng lại một instance (chi tiết cài đặt của HotSpot, không được đặc tả); lambda có capture tạo object mới |
| Giữ outer | Luôn có nếu dùng outer (và luôn có nếu class Serializable) | Chỉ khi thân lambda dùng `this`, field hoặc method instance |
| Serialization | Serializable nếu kiểu cha Serializable, kéo theo cả outer | Chỉ khi target type Serializable (`(Runnable & Serializable) () -> ...`); dạng serialize phụ thuộc tên method do compiler sinh, rất dễ vỡ, không nên dùng |

Khác biệt về `this` thấy rõ nhất khi chạy thử:

```java
class Demo {
    void run() {
        Runnable anon = new Runnable() {
            public void run() { System.out.println(this.getClass().getName()); }   // Demo$1
        };
        Runnable lambda = () -> System.out.println(this.getClass().getName());     // Demo
        anon.run();
        lambda.run();
    }
}
```

Về hiệu năng: anonymous class tốn chi phí load một class riêng cho mỗi chỗ khai báo (ứng dụng có hàng nghìn anonymous class sẽ thấy rõ thời gian khởi động và metaspace). Lambda tốn một lần bootstrap `invokedynamic` ở lần chạy đầu tiên, sau đó rẻ. Trong code nghiệp vụ thông thường, chênh lệch này không đáng để chọn theo hiệu năng; chọn theo ngữ nghĩa.

:::tradeoff[Anonymous class hay lambda]{level=mid}
- **Lambda**: mặc định cho mọi functional interface. Ngắn, `this` trỏ về class bao quanh như người đọc mong đợi, không sinh class file, không capture outer nếu không dùng.
- **Anonymous class**: khi cần extends một (abstract) class, implement interface có nhiều abstract method, cần field riêng (ví dụ một bộ đếm của chính handler), hoặc cần `this` trỏ vào chính handler (tự huỷ đăng ký bằng `bus.unsubscribe(this)`).
- **Method reference** (`Order::total`, `this::handle`): khi lambda chỉ gọi đúng một method có sẵn; đọc dễ hơn cả lambda.
- Khi logic dài hơn vài dòng, đừng nhồi vào lambda hay anonymous class: tách thành method có tên, hoặc một class riêng có thể test độc lập.
:::

## 11. Khi nào dùng record và sealed interface thay vì nested class hay enum

Nhiều nested class trong code Java cũ chỉ là "cái túi dữ liệu": vài field `private final`, constructor, getter, `equals`/`hashCode`. Từ Java 16, việc đó là của **record**:

```java
public class PricingService {
    // Thay cho một static nested class 30 dòng
    record Quote(String sku, BigDecimal unitPrice, int quantity) {
        Quote {
            if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        }
        BigDecimal total() { return unitPrice.multiply(BigDecimal.valueOf(quantity)); }
    }
}
```

Hướng dẫn chọn nhanh:

- Dữ liệu bất biến, so sánh theo giá trị: **record** (lồng trong class nếu chỉ class đó dùng, hoặc local record trong method).
- Tập giá trị cố định, cùng hình dạng: **enum**.
- Tập trường hợp cố định, mỗi trường hợp mang dữ liệu riêng: **sealed interface + record**.
- Object có state thay đổi và hành vi, không phụ thuộc outer instance: **static nested class** (hoặc class top-level nếu được dùng rộng).
- Object phụ gắn chặt với một outer instance, như iterator hay view: **inner class**.
- Hàm truyền đi một lần: **lambda** hoặc method reference.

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

### 3. Bốn loại nested class trong một đơn hàng (và chỗ nào nên sửa)

**Đề (diễn giải):** class `Order` có id và trạng thái. Trong method xử lý đơn, dùng một local class để log; một inner class giữ tên và số điện thoại khách, in kèm trạng thái đơn; một static nested class tính chiết khấu theo trạng thái (đang giao 10%, đã giao/đã huỷ 0%, còn lại 5%); và trong `main`, một anonymous `Runnable` in ra đơn đang được xử lý ở trạng thái nào.

**Lời giải:**

```java
static class Order {
    private final String id;
    private OrderStatus status;
    private final CustomerInfo customer;

    Order(String id, OrderStatus status, String name, String phone) {
        this.id = id;
        this.status = status;
        this.customer = new CustomerInfo(name, phone);   // trong outer thì không cần this.new
    }

    class CustomerInfo {                                   // inner: đọc status của outer
        private final String name;
        private final String phone;
        CustomerInfo(String name, String phone) { this.name = name; this.phone = phone; }
        void printInfo() {
            System.out.println("Customer: " + name + " - " + phone + " | order status: " + status.label());
        }
    }

    static class DiscountHelper {                          // static nested: không cần outer
        private DiscountHelper() {}
        static BigDecimal discountRate(OrderStatus status) {
            return switch (status) {
                case SHIPPED -> new BigDecimal("0.10");
                case DELIVERED, CANCELLED -> BigDecimal.ZERO;
                case PENDING -> new BigDecimal("0.05");
            };
        }
    }

    void process() {
        class Logger {                                     // local class: đọc id của outer
            void log(String message) { System.out.println("[LOG] order " + id + " - " + message); }
        }
        Logger logger = new Logger();
        logger.log("start processing, status: " + status.label());
        customer.printInfo();
        System.out.println("Discount: "
            + DiscountHelper.discountRate(status).movePointRight(2).stripTrailingZeros().toPlainString() + "%");
    }

    String id() { return id; }
    OrderStatus status() { return status; }
}

public static void main(String[] args) {
    Order order = new Order("A001", OrderStatus.PENDING, "Lan", "0900000000");
    order.process();

    Runnable task = new Runnable() {                       // anonymous class
        @Override
        public void run() {
            System.out.println("Order " + order.id() + " is being processed in status: " + order.status().label());
        }
    };
    task.run();
}
// [LOG] order A001 - start processing, status: Chờ xác nhận
// Customer: Lan - 0900000000 | order status: Chờ xác nhận
// Discount: 5%
// Order A001 is being processed in status: Chờ xác nhận
```

Code chạy đúng, nhưng là bài tập cú pháp. Nếu review như code thật, mình sẽ sửa:

- **Tỷ lệ chiết khấu** là thuộc tính của trạng thái, nên đưa vào enum (`SHIPPED("Đang giao hàng", new BigDecimal("0.10"))`) thay vì một helper class với switch. Switch exhaustive ở trên ít ra cũng bắt thiếu hằng lúc build; một chuỗi `if` với `else` trả 5% thì không. Dùng `BigDecimal` chứ không `double` cho tiền.
- **`CustomerInfo`** không cần đọc trạng thái đơn để tồn tại: khách hàng là dữ liệu bất biến, nên là `record CustomerInfo(String name, String phone)`; việc in kèm trạng thái là việc của `Order`. Inner class ở đây khiến mỗi `CustomerInfo` giữ ngầm một `Order`.
- **Local class `Logger`** nên là một logger thật (SLF4J) dạng field `private static final`.
- **Anonymous `Runnable`** viết lại bằng lambda: `Runnable task = () -> System.out.println(...);`. Biến `order` là effectively final nên capture được.

### 4. Builder bằng static nested class có validation

**Đề:** viết class bất biến mô tả một lời gọi HTTP (url bắt buộc, method mặc định GET, header, timeout mặc định 5 giây) với builder; builder phải chặn timeout không dương và chặn request GET khai báo `Content-Type`.

**Lời giải:** dùng class `HttpCall` ở mục 8.1, thêm validation vào builder. Kiểm tra từng tham số ngay trong setter (lỗi sớm, rõ ràng), kiểm tra ràng buộc giữa nhiều field trong `build()`.

```java
public Builder timeout(Duration timeout) {
    if (timeout.isNegative() || timeout.isZero()) throw new IllegalArgumentException("timeout must be > 0");
    this.timeout = timeout;
    return this;
}

public HttpCall build() {
    if (method.equals("GET") && headers.containsKey("Content-Type")) {
        throw new IllegalStateException("GET request should not declare a body type");
    }
    return new HttpCall(this);
}
```

Vì sao static: builder tồn tại trước `HttpCall`, nên không thể có outer instance. Constructor `HttpCall(Builder)` là `private`, chỉ builder gọi được (nested class truy cập được member private của outer). `Map.copyOf` trong constructor đảm bảo sửa builder sau khi `build()` không làm thay đổi object đã tạo.

### 5. Tìm và sửa rò rỉ bộ nhớ

**Đề:** một job sinh báo cáo giữ buffer lớn, đăng ký một listener là inner class vào event bus tĩnh để đếm số sự kiện. Sau vài giờ chạy, service bị `OutOfMemoryError`. Giải thích và sửa.

**Lời giải:** inner class `OnPriceChanged` dùng field `handled` của outer nên có `this$0` trỏ tới `ReportJob`. Event bus tĩnh giữ listener mãi mãi, nên mọi `ReportJob` (cùng buffer 50 MB) không bao giờ được thu hồi. Đổi sang lambda `e -> handled++` cũng không cứu được vì lambda đó vẫn capture `this`. Sửa hai tầng: listener không giữ outer, và luôn huỷ đăng ký.

```java
static final class EventBus {
    private static final List<Consumer<String>> LISTENERS = new CopyOnWriteArrayList<>();

    static Runnable subscribe(Consumer<String> listener) {
        LISTENERS.add(listener);
        return () -> LISTENERS.remove(listener);           // trả về cách huỷ đăng ký
    }
}

static class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    static final class OnPriceChanged implements Consumer<String> {   // static: không có this$0
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }

    @Override
    public void close() { if (unsubscribe != null) unsubscribe.run(); }
}

try (ReportJob job = new ReportJob()) {
    job.start();
    // ...
}
```

Mình đã chạy bản lỗi với `-Xmx512m`: tạo 100 job là `OutOfMemoryError`. Bản sửa chỉ giữ lại listener nhỏ và `AtomicInteger`, buffer được thu hồi. Trong thực tế, tìm loại lỗi này bằng heap dump (`jcmd <pid> GC.heap_dump`) rồi xem "path to GC roots" của object bị giữ trong Eclipse MAT hoặc IntelliJ.

### 6. Phương thức thanh toán với mã ổn định cho DB và báo cáo

**Đề:** enum phương thức thanh toán phải lưu xuống DB bằng mã một ký tự cố định (để đổi tên hằng trong code không ảnh hưởng dữ liệu), báo lỗi rõ ràng khi gặp mã lạ, và tính tổng tiền theo từng phương thức từ danh sách giao dịch.

**Lời giải:** enum `PaymentMethod` và `PaymentMethodConverter` ở mục 7.1. Tổng theo phương thức dùng `EnumMap`:

```java
record Txn(PaymentMethod method, long amount) {}

static Map<PaymentMethod, Long> totals(List<Txn> txns) {
    return txns.stream().collect(Collectors.groupingBy(
            Txn::method,
            () -> new EnumMap<>(PaymentMethod.class),
            Collectors.summingLong(Txn::amount)));
}
// {CARD=150, BANK_TRANSFER=10}  (luôn theo thứ tự khai báo)
```

`toUnmodifiableMap` khi dựng `BY_CODE` ném `IllegalStateException` nếu hai hằng trùng mã, nên lỗi khai báo bị phát hiện ngay lúc enum được load. Thêm một unit test duyệt `values()` và kiểm tra `fromCode(m.code()) == m` để khoá hợp đồng này.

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

:::interview[Static nested class và inner class khác nhau thế nào?]{level=junior}
Static nested class không gắn với instance nào của outer: tạo bằng `new Outer.Nested()`, chỉ dùng được static member của outer. Inner class gắn với một outer instance: tạo bằng `outer.new Inner()`, dùng được mọi field của outer, và giữ một tham chiếu ẩn tới outer object. Mặc định nên dùng static nested, chỉ dùng inner khi thật sự cần state của outer.
:::

### Mid

:::interview[`Status.valueOf("active")` với hằng tên `ACTIVE` cho kết quả gì? Bạn parse enum từ input người dùng thế nào?]{level=mid}
Ném `IllegalArgumentException`, vì `valueOf` so khớp chính xác `name()`, phân biệt hoa thường; `null` thì ném `NullPointerException`. Với input bên ngoài, dựng sẵn một `Map<String, Status>` (hoặc theo mã riêng), chuẩn hoá bằng `strip()` và `toUpperCase(Locale.ROOT)`, trả về `Optional`, và ở tầng web map giá trị không hợp lệ sang 400 chứ không để thành 500.
:::

:::interview[Vì sao `EnumMap` và `EnumSet` nhanh hơn `HashMap`/`HashSet` khi key là enum?]{level=mid}
`EnumSet` là bit vector: enum tối đa 64 hằng dùng một `long`, mỗi hằng một bit theo ordinal, nên thêm/kiểm tra/hợp/giao là phép toán bit. `EnumMap` là một mảng đánh chỉ số bằng ordinal: không tính hash, không collision, không tạo `Entry` cho mỗi phần tử. Cả hai còn duyệt theo thứ tự khai báo. Đổi lại chúng không nhận `null` và không thread-safe.
:::

:::interview[Trong lambda và trong anonymous class, `this` trỏ tới đâu?]{level=mid}
Trong anonymous class, `this` là chính object của anonymous class đó. Trong lambda, `this` là object của class bao quanh, vì lambda không tạo scope mới (cũng vì thế lambda không được khai báo biến trùng tên biến cục bộ bên ngoài). Hệ quả thực tế: muốn handler tự huỷ đăng ký bằng `unsubscribe(this)` thì cần anonymous class; còn `toString()` gọi trong lambda là của class bao quanh.
:::

:::interview[Vì sao biến cục bộ dùng trong lambda phải effectively final?]{level=mid}
Lambda có thể chạy sau khi method đã return, hoặc trên thread khác, trong khi biến cục bộ nằm trên stack của method. Nên compiler sao chép giá trị biến vào lambda. Nếu cho phép gán lại biến, bản sao và bản gốc sẽ lệch nhau và dễ sinh race condition; Java cấm để tránh điều đó. Field của object thì không bị giới hạn vì lambda giữ `this`. Lách bằng mảng một phần tử biên dịch được nhưng thường là sai thiết kế; với stream nên dùng `reduce`/collector.
:::

:::interview[Switch expression trên enum không có `default`. Thêm một hằng mới vào enum thì chuyện gì xảy ra?]{level=mid}
Nếu code dùng được biên dịch lại: lỗi biên dịch "the switch expression does not cover all possible input values", đây là điều tốt vì compiler chỉ ra mọi chỗ cần xử lý. Nếu enum nằm ở thư viện được nâng version mà code gọi không build lại: lúc chạy gặp hằng mới, switch expression ném `MatchException` (Java 21; trước đó `IncompatibleClassChangeError`). Thêm `default` sẽ tắt kiểm tra này, nên chỉ thêm khi enum do bên ngoài sở hữu, và làm nhánh `default` báo lỗi rõ ràng.
:::

### Senior

:::interview[Bạn lưu enum xuống database thế nào, và tiến hoá enum đó ra sao khi hệ thống đã có dữ liệu?]{level=senior}
Không dùng `EnumType.ORDINAL`: chèn hay xoá hằng làm lệch số thứ tự, dữ liệu cũ đọc sai mà không có lỗi. `EnumType.STRING` an toàn với việc sắp xếp lại nhưng gắn tên hằng Java với dữ liệu. Khi cần tách hẳn, cho enum một mã ổn định và dùng `AttributeConverter`. Tiến hoá: thêm hằng thì chạy migration (sửa CHECK constraint hoặc kiểu ENUM của DB) trước khi deploy code ghi giá trị mới, và đảm bảo bản code cũ đang chạy song song (rolling deploy) không chết khi đọc giá trị mới. Đổi tên thì làm theo kiểu expand/contract: thêm giá trị mới, migrate dữ liệu, rồi mới bỏ giá trị cũ. Không bao giờ xoá một hằng khi còn dữ liệu dùng nó.
:::

:::interview[Vì sao enum được coi là cách tốt nhất để viết singleton? Nó có nhược điểm gì?]{level=senior}
JVM đảm bảo hằng enum được tạo đúng một lần khi class khởi tạo, nên thread-safe mà không cần lock. Reflection không tạo thêm được instance. Deserialize luôn trả về đúng instance hiện có vì enum chỉ được serialize bằng tên. Nhược điểm: không kế thừa class khác, khởi tạo khi enum được load, và như mọi singleton tĩnh, là global state khó thay thế trong test. Trong ứng dụng Spring, singleton thường nên là bean do container quản lý để inject và mock được; enum singleton hợp với tiện ích không có dependency.
:::

:::interview[Mô tả một tình huống inner class hoặc lambda gây rò rỉ bộ nhớ trong backend, và cách bạn tìm ra nó.]{level=senior}
Ví dụ: một service tạo object xử lý báo cáo giữ dữ liệu lớn, rồi đăng ký một inner class hay lambda (có dùng field của object đó) làm listener vào event bus tĩnh, hoặc submit vào một scheduled executor chạy định kỳ mà không huỷ. Listener giữ `this$0` hoặc `this`, nên object lớn không bao giờ được GC. Triệu chứng là heap sau mỗi full GC tăng dần, cuối cùng OOM. Tìm bằng heap dump, xem dominator tree và path to GC roots: thấy chuỗi `static field -> listener -> this$0 -> object lớn`. Sửa: listener là static nested class chỉ giữ thứ nó cần, luôn huỷ đăng ký (trả về handle `AutoCloseable`), hoặc dùng tham chiếu yếu khi phù hợp.
:::

:::interview[Bạn thêm một giá trị mới vào enum đang được trả về trong REST API. Đây có phải breaking change không? Bạn thiết kế thế nào?]{level=senior}
Có thể là breaking change với client: client dùng Jackson mặc định ném `InvalidFormatException` khi gặp giá trị lạ, client có switch exhaustive hay code generate từ OpenAPI có thể hỏng logic. Thiết kế: ghi rõ trong hợp đồng API rằng enum có thể mở rộng; client áp dụng tolerant reader (hằng `UNKNOWN` với `@JsonEnumDefaultValue` và `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`); server chỉ thêm, không đổi tên hay xoá, có thể bật giá trị mới sau khi client chính đã nâng cấp hoặc theo version API. Với request đầu vào thì vẫn validate chặt và trả 400 cho giá trị lạ.
:::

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
| bit vector | /bɪt ˈvektər/ | vector bit | "EnumSet is backed by a bit vector, so set operations are just bitwise ops." |
| backward compatible | /ˈbækwərd kəmˈpætəbl/ | tương thích ngược | "Adding an enum value isn't always backward compatible for API clients." |
| tolerant reader | /ˈtɑːlərənt ˈriːdər/ | bên đọc dễ dãi với dữ liệu lạ | "Clients should be tolerant readers and map unknown values to UNKNOWN." |
| nested class | /ˈnestɪd klæs/ | class lồng | "I default to a static nested class unless I really need the outer instance." |
| inner class | /ˈɪnər klæs/ | class lồng non-static | "An inner class keeps an implicit reference to its enclosing instance." |
| enclosing instance | /ɪnˈkloʊzɪŋ ˈɪnstəns/ | object bao ngoài | "The iterator needs the enclosing instance to read the list's elements." |
| anonymous class | /əˈnɑːnɪməs klæs/ | class vô danh | "I'd only use an anonymous class if I need state or to extend an abstract class." |
| effectively final | /ɪˈfektɪvli ˈfaɪnl/ | gán đúng một lần | "Captured local variables must be effectively final." |
| capture | /ˈkæptʃər/ | giữ lại (biến) trong closure | "This lambda captures `this`, so it keeps the whole service alive." |
| memory leak | /ˈmeməri liːk/ | rò rỉ bộ nhớ | "The static listener list caused a memory leak through the inner class." |
| path to GC roots | /pæθ tə ˌdʒiː ˈsiː ruːts/ | đường giữ object từ GC root | "The heap dump showed the path to GC roots going through `this$0`." |
| sealed interface | /siːld ˈɪntərfeɪs/ | interface giới hạn implementation | "When each case carries different data, I use a sealed interface with records." |

---

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
