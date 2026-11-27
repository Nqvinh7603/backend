---
title: "Enum trong Java: tập giá trị đóng để compiler bắt lỗi thay bạn"
description: "Vì sao trạng thái lưu bằng String sinh lỗi lúc chạy còn enum đẩy chúng về lúc build; khi nào chọn enum, sealed interface cộng record hay bảng DB; cách parse input ở biên, switch không default, và cách duyệt enum do AI viết."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [enum, enum-constructor, constant-specific-body, enum-valueof, exhaustive-switch]
---

> Cụm bài **Enum và nested class**: **1. Enum là một class** · [2. Enum ở production](/posts/enum-trong-database-va-api) · [3. Nested class và lambda](/posts/nested-class-va-lambda)

:::summary
```mermaid
flowchart TD
  Q{Mọi giá trị cùng hình dạng?} -->|có| E["Enum: tập giá trị đóng"]
  Q -->|không| SI["Sealed interface + record"]
  E --> C["Hằng duy nhất, so bằng =="]
  E --> F["Field, method, thân riêng"]
  E --> V["Input ngoài: Map + Optional"]
  V -.-> ST["Bảng tra trong static {}"]
  E --> SW["Switch không default"]
```

- Enum là **kiểu riêng** với tập giá trị đóng: compiler chặn giá trị lạ, hằng `String`/`int` thì không.
- Enum là class: ngầm `extends Enum`, constructor luôn `private`, mỗi hằng là **một object duy nhất**, gắn được field, method, strategy.
- Ở biên (HTTP, CSV), dữ liệu vẫn là chuỗi: parse một lần qua `Map`, `Locale.ROOT`, trả `Optional`; đừng để `valueOf` thành 500.
- Switch không `default`: thêm hằng là compiler báo mọi chỗ cần sửa; không dựa vào `ordinal()`.
- Mọi giá trị cùng hình dạng: enum; mỗi trường hợp mang dữ liệu khác: sealed interface + record; admin tự thêm: bảng DB.

**Đọc tiếp nếu:** service của bạn có trạng thái, loại, quyền viết bằng chuỗi, hoặc bạn sắp duyệt một enum hay một `switch` do AI viết.
:::

::::sheet
### Từ hằng số đến enum
Hằng `String`/`int` để compiler nhận mọi chuỗi bất kỳ. Enum là **kiểu riêng** với tập giá trị đóng: chỉ giá trị đã khai báo mới biên dịch được.

```java
void grant(String role) { ... }
grant("SUPERADMIN");   // vẫn biên dịch được

enum Role { ADMIN, EDITOR, VIEWER }
void grant(Role role) { ... }
grant(Role.ADMIN);     // chỉ 3 giá trị (hoặc null)
// grant("ADMIN");     // lỗi biên dịch
```

### Enum là một class
Compiler biến enum thành class `final` ngầm **`extends Enum`**, mỗi hằng là một `static final` object tạo **một lần**.

- Mỗi hằng duy nhất, nên so bằng `==` (an toàn với `null`)
- Không kế thừa class khác, nhưng implement được interface
- Constructor luôn `private`, không `new` được
- Field nên `final`: hằng là singleton dùng chung toàn JVM

### Gắn dữ liệu và hành vi
Mỗi hằng mang được field, method, thậm chí **thân riêng**. Implement interface thì mỗi hằng là một **strategy** có sẵn, không cần tạo object.

| Cách | Hợp khi | Ví dụ |
| --- | --- | --- |
| Field `final` + constructor | Hằng khác nhau ở dữ liệu | `Priority(label, sla)` |
| Method `abstract` + thân riêng | Mỗi hằng override nhiều logic | `ShippingMethod.fee()` |
| Lambda vào constructor | Chỉ khác một biểu thức | `Operation.PLUS` |

### Parse input bên ngoài
`valueOf` phân biệt hoa thường, không trim và **ném exception** chứ không trả `null`. Input người dùng thì tra qua `Map` dựng sẵn, trả **`Optional`**.

```java
static Optional<OrderStatus> parse(String raw) {
  if (raw == null) return Optional.empty();
  return Optional.ofNullable(BY_NAME.get(
      raw.strip().toUpperCase(Locale.ROOT)));
}
// BY_NAME dựng trong static {} sau các hằng
```

### Switch không `default`
Switch expression trên enum không có `default` được compiler kiểm tra **exhaustive**: thêm hằng mới là compiler báo mọi chỗ cần sửa.

```mermaid
flowchart TD
  A["Thêm Status.DELETED"] --> B{"Switch có default?"}
  B -->|không| C["Lỗi biên dịch đúng chỗ cần sửa"]
  B -->|có| D["Hằng mới lặng lẽ rơi vào default"]
  D --> E["Sai nghiệp vụ, không ai biết"]
```

### Ghi nhớ
- Enum cho tập giá trị do code quyết định, ít đổi.
- Không dùng `ordinal()` trong nghiệp vụ: sắp lại hằng là đổi.
- `default` chỉ cho enum bên ngoài, và làm nó ồn ào.
- Mỗi trường hợp mang dữ liệu khác: sealed interface + record.
### Điểm phỏng vấn
- Vì sao so enum bằng `==`? → Mỗi hằng là một object duy nhất.
- Enum kế thừa được class khác? → Không, đã ngầm `extends Enum`; chỉ implement interface.
- Parse enum từ query param an toàn? → `Map` dựng sẵn, `Locale.ROOT`, trả `Optional`.
### Lỗi thường gặp
- Constructor enum dùng static field của chính enum: lỗi hoặc `ExceptionInInitializerError`.
- `toUpperCase()` không `Locale.ROOT`: hỏng trên máy locale Thổ Nhĩ Kỳ.
- Để `valueOf` ném exception từ input người dùng thành lỗi 500.
::::

## 1. Vấn đề thật

Team thêm trạng thái `PARTIALLY_REFUNDED`. Bốn `switch` có `default` lặng lẽ xếp nó vào nhánh "đã giao", báo cáo doanh thu tháng dư 2,3%. Cùng tuần, `?status=shipped` (chữ thường) trả 500 vì `valueOf` ném exception.

## 2. Vì sao chuỗi và số không đủ

**Ý chính:** `String` là tập mở, compiler không biết giá trị nào hợp lệ, nên lỗi lộ lúc chạy. Enum là tập đóng nên lỗi lộ lúc build, nhưng chỉ bên trong code của bạn.

```mermaid
flowchart LR
  S["status là String:<br/>tập mở"] --> R["Lỗi lộ lúc chạy:<br/>SHIPED, shipped, nhánh thiếu"]
  E["status là enum:<br/>tập đóng"] --> C["Lỗi lộ lúc build:<br/>giá trị lạ, switch thiếu hằng"]
  B["Biên: HTTP, DB, JSON,<br/>thư viện khác"] -->|"vẫn là chuỗi"| P["Cổng parse"] --> E
```

| Nơi | Tập đóng | Compiler kiểm đủ trường hợp |
| --- | --- | --- |
| Java | `enum`, `sealed interface` | có, với switch expression không `default` |
| TypeScript | union chuỗi `'paid' \| 'shipped'` | có, nếu kiểm bằng kiểu `never` |
| Go | hằng `iota` | không; cần linter như `exhaustive` |
| C# | `enum` là số nguyên: `(Status)99` vẫn hợp lệ | không chặt |
| Kotlin, Rust | `enum class`, `sealed class`; `enum` | có |
| PostgreSQL | kiểu `ENUM` hoặc `CHECK` | DB chặn giá trị lạ lúc ghi |

Hai lỗi ở mục 1 là hai mặt của cùng một chuyện. `default` mở lại tập đóng ngay trong code; `valueOf` trên input người dùng coi biên như bên trong.

## 3. Mô hình tư duy

**Ý chính:** hỏi "ai quyết định tập giá trị, và mỗi giá trị có mang dữ liệu riêng không". Bên trong chỉ dùng kiểu đóng; ở biên có đúng một cổng parse, sai thì trả 400.

| Chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Enum | tập do **code** quyết định, ít đổi (trạng thái đơn, loại thanh toán) | tập do **dữ liệu** quyết định (danh mục admin tự thêm) |
| Enum mang field, thân riêng | mỗi hằng một công thức thuần, không dependency | cần repository, HTTP client: dùng interface + bean, enum chỉ làm khoá |
| Sealed interface + record | mỗi trường hợp mang dữ liệu khác | mọi giá trị cùng tập field |
| Bảng DB | admin thêm giá trị lúc chạy | code phải rẽ nhánh theo từng giá trị |

Ba quy tắc: switch trên enum của mình không có `default`; `ordinal()` không rời khỏi JVM; field của hằng luôn `final`, vì hằng là singleton dùng chung toàn JVM.

## 4. Trong Java

**Ý chính:** một enum có field, một cổng parse và một switch không `default` là đủ cho phần lớn trường hợp.

```java
public enum OrderStatus {
    PENDING("Chờ xác nhận"), SHIPPED("Đang giao"), DELIVERED("Đã giao"), CANCELLED("Đã huỷ");

    private final String label;
    OrderStatus(String label) { this.label = label; }          // ngầm private
    public String label() { return label; }

    private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
    static { for (OrderStatus s : values()) BY_NAME.put(s.name(), s); }  // đặt sau các hằng

    public static Optional<OrderStatus> parse(String raw) {      // cổng ở biên: không ném
        if (raw == null) return Optional.empty();
        return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
    }
}

static boolean countsAsRevenue(OrderStatus s) {
    return switch (s) {                 // không default: thêm hằng là lỗi biên dịch ở đây
        case DELIVERED -> true;
        case PENDING, SHIPPED, CANCELLED -> false;
    };
}
```

Bẫy số 1: constructor enum không dùng được static field của chính nó, vì các hằng được tạo trước. Switch expression có từ Java 14, sealed từ Java 17, pattern switch và record pattern từ Java 21; code trong bài dùng Java 21.

Ngôn ngữ khác: TypeScript dùng union chuỗi và kiểm `never`; Go dùng `iota` cộng linter; Kotlin có `enum class` và `sealed class`. Nên nắm class, constructor, `static`, `final` trước ([OOP phần 1](/posts/lap-trinh-huong-doi-tuong), [phần 2](/posts/bat-bien-equals-hashcode-va-final)).

Đọc tiếp [phần 2](/posts/enum-trong-database-va-api): `EnumSet`/`EnumMap`, singleton, enum ở DB, JSON, API (lưu sai cách thì chèn hằng làm sai dữ liệu cũ). [Phần 3](/posts/nested-class-va-lambda): bốn loại nested class, effectively final, lambda (inner class làm listener có thể giữ object 50 MB mãi mãi).

::::deep[Từ hằng số `static final` đến enum]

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

Hằng `int` (`static final int ADMIN = 1`) còn tệ hơn: log in số `1` không ai hiểu, và `grant(STATUS_ACTIVE)` của khái niệm khác vẫn lọt qua.

```java
public enum Role { ADMIN, EDITOR, VIEWER }

void grant(Role role) { ... }

grant(Role.ADMIN);     // chỉ nhận được 3 giá trị này (hoặc null)
// grant("ADMIN");     // lỗi biên dịch
```

| | Enum | Hằng `String`/`int` |
| --- | --- | --- |
| Được | Compiler chặn giá trị lạ, `switch` đủ trường hợp, field và method, `EnumSet`/`EnumMap`, `toString()` dễ đọc, so bằng `==` | Linh hoạt |
| Giá | Tập giá trị cố định lúc biên dịch; thêm giá trị là build và deploy lại | Validation dồn hết xuống runtime |
| Hợp khi | Tập giá trị do **code** quyết định, ít đổi (trạng thái đơn hàng, loại thanh toán, quyền hệ thống) | Tập do **dữ liệu** quyết định (danh mục, mã tỉnh thành admin tự thêm): lưu bảng DB |
::::

::::deep[Enum là một class: compiler sinh ra gì]
`enum Role { ADMIN, EDITOR, VIEWER }` được biên dịch gần giống thế này:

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

| Hệ quả | Chi tiết |
| --- | --- |
| So bằng `==` | Mỗi hằng duy nhất trong JVM (mỗi class loader); an toàn với `null` hơn `equals` |
| Kế thừa | Đã ngầm `extends Enum<E>`: không kế thừa class khác, nhưng implement được interface |
| Constructor | Luôn `private` (viết `public` là lỗi biên dịch); không `new` được, kể cả bằng reflection |
| Có sẵn | `Comparable` (theo `ordinal`), `Serializable`; `equals`/`hashCode` `final`, dựa trên identity |
| Method | `name()` (`final`), `ordinal()` (từ 0), `toString()` (mặc định bằng `name()`), `compareTo`, `getDeclaringClass()` |

`Enum<E extends Enum<E>>` là recursive generic bound, xem [bài generics](/posts/generics-trong-java).
::::

::::deep[Field, constructor, method và thân riêng từng hằng]
Field nên `final`: hằng là singleton dùng chung toàn JVM, field sửa được là global mutable state. Danh sách hằng đứng **đầu tiên**, kết thúc bằng `;` nếu sau còn field hay method.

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

:::pitfall[Constructor của enum không được dùng static field của chính enum đó]{level=mid}
Các hằng được tạo **trước** các static field khác. Dùng trực tiếp: lỗi `illegal reference to static field from initializer`. Qua static method: chạy ném `ExceptionInInitializerError` (bên trong là `NullPointerException`, map còn `null`). Tham chiếu hằng khai báo **sau** (`PENDING(EnumSet.of(SHIPPED))`): lỗi `illegal forward reference`. Cách đúng: dựng bảng trong `static { ... }` đặt **sau** các hằng, hoặc `switch` trên `this`.
:::

**Thân riêng cho từng hằng (constant-specific body)**

Mỗi hằng override được method của enum; method `abstract` buộc **mọi** hằng phải implement.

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

So với `switch (this)`, logic nằm cạnh hằng, và hằng mới quên implement `fee` là lỗi biên dịch.

**Hằng có thân riêng là anonymous subclass: getClass và getDeclaringClass**

Hằng có thân riêng thực chất là một **anonymous subclass** (lớp con không tên) của enum. `ShippingMethod.EXPRESS.getClass()` trả về `ShippingMethod$2`, không phải `ShippingMethod`, và `getClass().isEnum()` là `false`. Code cần biết kiểu enum (ví dụ khi tự viết serializer) phải dùng `getDeclaringClass()`. Đây cũng là lý do class sinh ra không còn `final` khi có hằng mang thân riêng. Từ Java 17, JLS gọi nó là *implicitly sealed*: chỉ các lớp con của hằng đó được kế thừa.
::::

::::deep[Implement interface và strategy bằng enum]
Enum implement interface thì mỗi hằng là một strategy có sẵn, không cần tạo object.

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

Lambda vào constructor gọn khi hằng chỉ khác một biểu thức; thân riêng (mục gập về field và thân riêng) hợp khi override nhiều logic. Phía gọi chỉ phụ thuộc `DoubleBinaryOperator`, nên thêm được enum khác (`ScientificOperation`) để "mở rộng" tập đóng.

| Strategy bằng | Hợp khi |
| --- | --- |
| Enum | Tập đóng, không state, không dependency (công thức phí, phép toán, làm tròn); rẻ, `switch` đủ trường hợp |
| Interface + Spring bean | Cần dependency (repository, HTTP client, config), cần mock, tập mở (plugin, provider mới); tra bằng `Map<Type, Strategy>` inject |
| Dấu hiệu chọn sai | Enum gọi static `ApplicationContext.getBean(...)` hoặc giữ field mutable: chuyển sang bean, enum chỉ làm **khoá** |
::::

::::deep[`values()`, `valueOf()`, `ordinal()`: bảng bẫy và cách parse]

```java
Color.valueOf("RED");    // RED
Color.valueOf("red");    // IllegalArgumentException: No enum constant Color.red
Color.valueOf(null);     // NullPointerException: Name is null
```

Input người dùng, query param, CSV: đừng để exception thành lỗi 500. Tra `Map`, chuẩn hoá, trả `Optional`:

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

| Bẫy của `valueOf` | Chi tiết |
| --- | --- |
| `valueOf(String)` ném, không trả `null` | `Enum.valueOf`: `IllegalArgumentException` với tên lạ, `NullPointerException` với `null`; `try/catch` cho luồng thường vừa chậm vừa khó đọc |
| Khớp chính xác `name()` | `"shipped"` hay `" SHIPPED "` đều hỏng |
| Locale | Luôn `toUpperCase(Locale.ROOT)`: locale Thổ Nhĩ Kỳ biến `"title".toUpperCase()` thành `"TİTLE"` |
| Spring | Query param sai thành `MethodArgumentTypeMismatchException`, map sang 400 trong exception handler |

`ordinal()` là vị trí khai báo, phục vụ `EnumSet`/`EnumMap`; sắp lại, chèn hay xoá hằng là nó đổi. Cần số ổn định thì khai báo field riêng.

**`values()` cấp phát mảng mới, và `compareTo` dựa trên ordinal**

:::pitfall[`values()` tạo một mảng mới ở mỗi lần gọi]{level=mid}
Mảng Java luôn sửa được, nên `values()` phải trả **bản sao** (`$VALUES.clone()`) để không ai sửa danh sách hằng: `Color.values() == Color.values()` là `false`. Gọi `values()` trong vòng lặp nóng hay mỗi lần parse request là cấp phát vô ích. Tính một lần: `private static final List<Color> ALL = List.of(values());`, hoặc dựng sẵn `Map` thay vì duyệt `values()` để tìm theo field.
:::

`compareTo` cũng dựa trên ordinal. Dùng nó cho "mức độ" như `needsPaging()` ở enum `Priority` phía trên là chấp nhận được khi thứ tự khai báo **chính là** thứ tự nghiệp vụ. Hãy ghi chú điều đó trong code để người sau không sắp các hằng theo bảng chữ cái.
::::

::::deep[Switch trên enum: khi nào có `default`, `null`, code chưa build lại]

Switch expression có từ Java 14 (xem [Java cơ bản](/posts/toan-tu-va-re-nhanh-java)):

```java
static String label(Status s) {
    return switch (s) {
        case ACTIVE -> "Đang hoạt động";
        case BLOCKED -> "Bị khoá";
    };   // thêm Status.DELETED -> lỗi biên dịch ở đây, đúng điều ta muốn
}
```

| `default`? | Khi nào |
| --- | --- |
| Không | Mặc định cho enum service tự sở hữu: compiler báo mọi chỗ cần sửa |
| Có | Tắt kiểm tra; hằng mới lặng lẽ rơi vào `default`, sai nghiệp vụ không ai biết |
| Có, nhưng **ồn ào** | Enum bên ngoài (thư viện, `UNKNOWN` khi deserialize): log kèm giá trị, tăng metric hoặc ném exception rõ ràng |

**`null` trong switch, nhãn `case` và code chưa build lại**

- Kiểm tra exhaustive chỉ đúng khi mọi chỗ dùng được **biên dịch lại**. Enum ở thư viện nâng version mà code gọi không build lại: switch expression gặp hằng lạ ném `MatchException` (Java 21; trước đó là `IncompatibleClassChangeError`). Switch statement kiểu cũ thì lặng lẽ không vào nhánh nào.
- Switch trên biến enum đang `null` ném `NullPointerException`, kể cả khi có `default`. Từ Java 21 viết được `case null ->` nếu `null` là trường hợp hợp lệ.
- Nhãn `case` chỉ cần tên hằng (`case ACTIVE`), không cần `Status.ACTIVE` (từ Java 21 viết đầy đủ cũng được).
::::

::::deep[Khi mỗi trường hợp mang dữ liệu khác nhau: sealed interface và record]
Enum hợp khi mọi giá trị **cùng hình dạng**. Khi mỗi trường hợp mang dữ liệu khác (thẻ cần 4 số cuối, chuyển khoản cần IBAN, ví cần nhà cung cấp và số dư), dùng **sealed interface** (Java 17+) cộng **record**. Rẽ nhánh bằng pattern matching trong switch (Java 21).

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

| | Enum | Sealed interface + record |
| --- | --- | --- |
| Câu hỏi | "**Giá trị nào** trong danh sách cố định?" | "**Trường hợp nào**, mang dữ liệu gì?" |
| Instance | Singleton, cùng tập field | Nhiều instance, dữ liệu riêng |
| Có sẵn | `values()`, `EnumSet`/`EnumMap`, DB/JSON là một chuỗi | Switch exhaustive; DB/JSON cần discriminator, `@JsonTypeInfo` |

Kết hợp được: sealed hierarchy có thể chứa field enum. Ví dụ dài hơn ở [bài Java 17, 21 và 25](/posts/java-17-21-record-sealed-pattern-matching).
::::


::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [JLS §8.9 Enum Classes](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html#jls-8.9): enum ngầm `final` hoặc ngầm `sealed` (khi có hằng mang thân riêng), cấm tạo instance bằng reflection, constructor `public`/`protected` là lỗi biên dịch.
- [`Enum.valueOf`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Enum.html#valueOf(java.lang.Class,java.lang.String)): `IllegalArgumentException` với tên lạ, `NullPointerException` với `null`.
- [`String.toUpperCase()`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html#toUpperCase()): ví dụ `"title"` trong locale Thổ Nhĩ Kỳ.
- [JEP 361](https://openjdk.org/jeps/361) (switch expression, Java 14), [JEP 409](https://openjdk.org/jeps/409) (sealed, Java 17), [JEP 441](https://openjdk.org/jeps/441) và [JEP 440](https://openjdk.org/jeps/440) (pattern switch, record pattern, Java 21).
- [JEP 433](https://openjdk.org/jeps/433): switch trên enum gặp hằng lạ lúc chạy ném `MatchException` thay cho `IncompatibleClassChangeError`; [JLS §15.28.2](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.28.2).
::::

## 5. Làm việc với AI

**Ý chính:** AI viết enum nhanh nhưng hay mở lại tập đóng (thêm `default`, gọi `valueOf` trên input) và vướng thứ tự khởi tạo; compiler không luôn bắt được.

**Giao cho AI:** sinh enum từ danh sách trạng thái trong spec, đổi hằng `String` sang enum trên cả repo, viết bảng chuyển trạng thái, viết test `@EnumSource` chạy qua mọi hằng.

**Tự kiểm trong code AI viết:**

- [ ] Switch trên enum của service không có `default`; enum từ thư viện ngoài thì `default` phải ồn ào (log kèm giá trị, metric).
- [ ] Không có `valueOf` trên input người dùng; parse qua `Map`, `Locale.ROOT`, trả `Optional`, sai thì 400.
- [ ] Constructor không chạm static field của enum, trực tiếp hay qua một static method.
- [ ] Không dùng `ordinal()` cho nghiệp vụ hay lưu trữ; cần số ổn định thì khai báo field riêng.
- [ ] Field của hằng là `final`; enum không gọi `ApplicationContext.getBean`.
- [ ] Có test duyệt mọi hằng cho từng hàm rẽ nhánh, để hằng mới không lọt.

**Prompt mẫu:**

```text
Chuyển các hằng String trạng thái đơn hàng trong package order sang enum OrderStatus.
Quy ước: switch expression không default; parse input qua OrderStatus.parse(String) trả Optional, sai thì 400;
không dùng ordinal(); bảng tra dựng trong static {} đặt sau các hằng.
Liệt kê MỌI chỗ đang so chuỗi trạng thái (kể cả SQL, JSON, template) trước khi sửa.
Viết test @EnumSource cho mỗi hàm có switch.
```

## 6. Bài tập thời AI

**Ý chính:** duyệt enum AI viết, chọn giữa enum và sealed type, đọc sự cố khi tập "đóng" bị mở từ bên ngoài.

### Bài 1: Duyệt registry "tự đăng ký" AI viết

AI mô tả: "Mỗi hằng tự đăng ký vào map trong constructor, khỏi phải nhớ cập nhật bảng tra. Biên dịch không lỗi." Chạy thì chuyện gì xảy ra, lúc nào, và sửa thế nào?

```java
enum Currency {
    VND("704"), USD("840");
    private static final Map<String, Currency> BY_CODE = new HashMap<>();
    private final String code;
    Currency(String code) { this.code = code; register(this); }
    private static void register(Currency c) { BY_CODE.put(c.code, c); }
    static Optional<Currency> fromCode(String code) { return Optional.ofNullable(BY_CODE.get(code)); }
}
```

::::deep[Lời giải Bài 1: hằng được tạo trước static field]
Biên dịch được vì constructor gọi method chứ không chạm trực tiếp `BY_CODE` (chạm trực tiếp là lỗi `illegal reference to static field from initializer`). Lúc chạy, các hằng `VND`, `USD` được tạo **trước** dòng khởi tạo `BY_CODE`, nên `register` gặp map còn `null`.

Lần đầu chạm `Currency`, mình chạy trên JDK 21 được `ExceptionInInitializerError`, bên trong là `NullPointerException: ... because "Currency.BY_CODE" is null`. Mọi lần sau là `NoClassDefFoundError: Could not initialize class Currency`, nên log của request thứ hai trở đi không còn chỉ ra gốc lỗi. Test chỉ bắt được nếu có test chạm vào `Currency`.

Sửa: bỏ `register`, dựng map trong `static {}` đặt sau các hằng (hoặc `Arrays.stream(values()).collect(...)` ở dòng khai báo, vì dòng đó chạy sau các hằng):

```java
private static final Map<String, Currency> BY_CODE = new HashMap<>();
static { for (Currency c : values()) BY_CODE.put(c.code, c); }
```
::::

### Bài 2: Chọn giữa enum và sealed interface cho phương thức thanh toán

Thẻ cần 4 số cuối, chuyển khoản cần IBAN, ví cần nhà cung cấp. AI đưa: (A) enum `PaymentMethod { CARD, BANK, WALLET }` cộng class `Payment` có `last4`, `iban`, `provider` có thể `null`; (B) `sealed interface Payment` với ba `record`. Chọn, giải thích, nêu khi nào phương án kia đúng hơn.

::::deep[Lời giải Bài 2]
**Chọn B.** Mỗi trường hợp mang dữ liệu khác nhau; A cho phép tạo `CARD` có `iban` mà thiếu `last4`, và mọi chỗ đọc phải nhớ field nào được phép `null`. Với B, `record Card(String last4)` không thể thiếu `last4`, switch theo kiểu được compiler kiểm đủ, và record pattern lấy dữ liệu ra ngay trong `case`.

**A đúng hơn** khi các phương thức không mang dữ liệu riêng, chỉ là nhãn để lọc, lưu một cột, hiển thị trong dropdown, dùng `EnumSet`. Hai cách kết hợp được: sealed hierarchy cho giao dịch, mỗi record có một field enum cho loại thẻ.

Giá phải trả của B: lưu DB và JSON cần discriminator (`@JsonTypeInfo`), không có sẵn `values()`.
::::

### Bài 3: Đọc sự cố: `MatchException` sau khi nâng SDK

Từ 10:20, 0,4% request `GET /payments/{id}` trả 500. Log: `java.lang.MatchException` tại `PaymentLabels.label(PaymentLabels.java:14)`. Dependabot vừa nâng SDK thanh toán từ 3.4 lên 3.5, thêm hằng `PaymentStatus.ON_HOLD`. `PaymentLabels` nằm trong jar dùng chung `common-labels`, build tháng trước với SDK 3.4, switch không có `default`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** kiểm tra đủ trường hợp chỉ chạy lúc **biên dịch**. `common-labels` được biên dịch với SDK 3.4 nên switch "đủ" với các hằng cũ. Lúc chạy gặp `ON_HOLD`, không nhánh nào khớp, Java 21 ném `MatchException` (trước Java 21 là `IncompatibleClassChangeError`). 0,4% là tỉ lệ thanh toán đang bị giữ.

**15 phút:** ghim SDK về 3.4 rồi deploy lại, hoặc rollback. Kiểm tra các service khác cũng dùng `common-labels`.

**Sửa gốc:** enum của bên thứ ba không phải tập đóng của bạn. Ở biên, map nó sang enum của chính service, có hằng `UNKNOWN`; nhánh lạ thì log kèm giá trị và tăng metric. Build lại `common-labels` với SDK mới, và cho Dependabot nâng SDK cùng lúc ở mọi module dùng nó.
::::

::::deep[Bài luyện cơ bản 1: nhập trạng thái đơn hàng an toàn (đề)]
**Đề:** tạo enum trạng thái đơn hàng gồm chờ xác nhận, đang giao, đã giao, đã huỷ; mỗi trạng thái có mô tả tiếng Việt. Thêm một method cho biết đó có phải trạng thái cuối (đã giao hoặc đã huỷ) không. Đọc chuỗi người dùng nhập, in mô tả và cờ trạng thái cuối; nhập sai thì báo không hợp lệ thay vì crash.
::::

::::deep[Lời giải bài luyện 1: map tra cứu và chuẩn hoá đầu vào]
Không dùng `valueOf` trực tiếp (nó ném exception và phân biệt hoa thường); dựng map tra cứu một lần và chuẩn hoá đầu vào.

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
::::

::::deep[Bài luyện cơ bản 2: nâng cấp thành máy trạng thái (đề)]
**Đề:** mở rộng bài 1 thành máy trạng thái thật: thêm trạng thái đã thanh toán và đã hoàn tiền. Khai báo trạng thái nào được chuyển sang trạng thái nào, và chặn chuyển sai (ví dụ đã giao rồi thì không huỷ được).
::::

::::deep[Lời giải bài luyện 2: bảng chuyển trạng thái bằng EnumMap]
Bảng chuyển trạng thái là `EnumMap<OrderStatus, Set<OrderStatus>>` dựng trong khối `static` (không truyền được `EnumSet.of(SHIPPED)` vào constructor của `PENDING` vì là forward reference). Khối static cũng kiểm tra mọi trạng thái đều đã khai báo, để thêm hằng mà quên thì app hỏng ngay lúc khởi động chứ không hỏng giữa một request.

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

Cách khác: method `Set<OrderStatus> next()` với switch expression trên `this`. Ưu điểm: compiler bắt thiếu hằng ngay lúc build; nhược điểm: tạo `EnumSet` mới mỗi lần gọi trừ khi cache. Trong hệ thống thật, chuyển trạng thái có điều kiện phụ (chỉ hoàn tiền trong 7 ngày) thuộc về service; enum chỉ giữ bảng chuyển hợp lệ.
::::


## Ghi nhớ

- [ ] Enum cho tập giá trị do code quyết định; tập do dữ liệu quyết định thì để bảng DB.
- [ ] Enum là class `final` `extends Enum`, mỗi hằng duy nhất nên so bằng `==`.
- [ ] Constructor không dùng static field của enum; bảng tra trong `static {}` sau các hằng.
- [ ] Parse input: `Map` dựng sẵn, `Locale.ROOT`, `Optional`; không để `valueOf` thành 500.
- [ ] Không dựa vào `ordinal()`; `values()` mỗi lần tạo mảng mới.
- [ ] Switch không `default`; mỗi trường hợp mang dữ liệu khác thì sealed + record.
- [ ] Duyệt enum AI viết: tìm `default`, `valueOf` trên input, constructor chạm static; enum của thư viện ngoài thì map ở biên.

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
