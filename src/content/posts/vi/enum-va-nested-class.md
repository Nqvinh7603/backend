---
title: "Enum trong Java: tập giá trị đóng để compiler bắt lỗi thay bạn"
description: "Vì sao trạng thái lưu bằng String sinh lỗi lúc chạy còn enum đẩy chúng về lúc build; khi nào chọn enum, sealed interface cộng record hay bảng DB; cách parse input ở biên, switch không default, và cách duyệt enum do AI viết."
date: 2026-11-17
area: oop-design
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [enum, enum-constructor, constant-specific-body, enum-valueof, exhaustive-switch]
---

> Cụm bài **Enum và nested class**: **1. Enum là một class** · [2. Enum ở production](/posts/enum-trong-database-va-api) · [3. Nested class và lambda](/posts/nested-class-va-lambda)

:::summary
```mermaid
flowchart TD
  Q{"Mọi giá trị cùng hình dạng?"} -->|"có"| E["Enum: tập giá trị đóng"]
  Q -->|"không"| SI["Sealed interface + record"]
  E --> F["Field, method, thân riêng"]
  E --> V["Input ngoài: Map + Optional"]
  E --> SW["Switch không default"]
```

- Enum là **kiểu riêng** với tập giá trị đóng: compiler chặn giá trị lạ, hằng `String` hay `int` thì không.
- Enum là class: ngầm `extends Enum`, constructor luôn `private`, mỗi hằng là **một object duy nhất**, so bằng `==`.
- Ở biên (HTTP, CSV), dữ liệu vẫn là chuỗi: parse một lần qua `Map`, `Locale.ROOT`, trả `Optional`; đừng để `valueOf` thành 500.
- Switch không `default`: thêm hằng là compiler báo mọi chỗ cần sửa; không dựa vào `ordinal()`.
- Mọi giá trị cùng hình dạng: enum; mỗi trường hợp mang dữ liệu khác: sealed interface + record; admin tự thêm: bảng DB.

**Đọc tiếp nếu:** service của bạn có trạng thái, loại, quyền viết bằng chuỗi, hoặc bạn sắp duyệt một enum hay `switch` do AI viết.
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

## 1. Vấn đề

Team thêm trạng thái `PARTIALLY_REFUNDED`. Bốn `switch` có `default` lặng lẽ xếp nó vào nhánh "đã giao", báo cáo doanh thu tháng dư **2,3%**. Cùng tuần, `?status=shipped` (chữ thường) trả 500 vì `valueOf` ném exception.

## 2. Ý chính

`String` là **tập mở**: compiler không biết giá trị nào hợp lệ, nên lỗi lộ lúc chạy. Enum là **tập đóng**: lỗi lộ lúc build, nhưng chỉ bên trong code của bạn. Ở biên (HTTP, DB, JSON) dữ liệu vẫn là chuỗi, nên cần đúng một cổng parse, sai thì trả 400.

Hai lỗi ở mục 1 là hai mặt của cùng một chuyện: `default` mở lại tập đóng ngay trong code; `valueOf` trên input người dùng coi biên như bên trong.

| Chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Enum | tập do **code** quyết định, ít đổi (trạng thái đơn, loại thanh toán) | tập do **dữ liệu** quyết định (danh mục admin tự thêm) |
| Enum mang field, thân riêng | mỗi hằng một công thức thuần, không dependency | cần repository, HTTP client: dùng interface + bean |
| Sealed interface + record | mỗi trường hợp mang dữ liệu khác | mọi giá trị cùng tập field |
| Bảng DB | admin thêm giá trị lúc chạy | code phải rẽ nhánh theo từng giá trị |

Ba quy tắc: switch trên enum của mình không có `default`; `ordinal()` không rời khỏi JVM; field của hằng luôn `final`, vì hằng là singleton dùng chung toàn JVM.

## 3. Trong Java

Một enum có field, một cổng parse, một switch không `default`.

```java
public enum OrderStatus {
    PENDING("Chờ xác nhận"), SHIPPED("Đang giao"), DELIVERED("Đã giao"), CANCELLED("Đã huỷ");
    private final String label;
    OrderStatus(String label) { this.label = label; }            // ngầm private
    private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
    static { for (OrderStatus s : values()) BY_NAME.put(s.name(), s); }   // đặt SAU các hằng

    public static Optional<OrderStatus> parse(String raw) {        // cổng ở biên: không ném
        if (raw == null) return Optional.empty();
        return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
    }
}

static boolean countsAsRevenue(OrderStatus s) {
    return switch (s) {          // không default: thêm hằng là lỗi biên dịch ở đây
        case DELIVERED -> true;
        case PENDING, SHIPPED, CANCELLED -> false;
    };
}
// parse("shipped") -> Optional[SHIPPED]; parse("SHIPED") -> Optional.empty
```

Ngôn ngữ khác: TypeScript dùng union chuỗi và kiểm `never`; Go dùng `iota` cộng linter `exhaustive`; enum của C# là số nguyên nên `(Status)99` vẫn hợp lệ.

::::deep[Thứ tự khởi tạo và sealed interface + record]
Các hằng được tạo **trước** mọi static field khác. Constructor chạm trực tiếp static field của enum là lỗi biên dịch; chạm qua một static method thì biên dịch được nhưng lúc chạy gặp `null`. Vì vậy bảng tra dựng trong `static {}` đặt sau các hằng.

Khi mỗi trường hợp mang dữ liệu khác (thẻ cần 4 số cuối, ví cần nhà cung cấp), dùng **sealed interface** (Java 17) cộng **record**, rẽ nhánh bằng pattern switch (Java 21):

```java
sealed interface Payment permits Card, Wallet {}
record Card(String last4) implements Payment {}
record Wallet(String provider) implements Payment {}

String describe(Payment p) {
    return switch (p) {
        case Card(String last4) -> "Thẻ ****" + last4;
        case Wallet(String provider) -> "Ví " + provider;
    };
}
```

Giá: lưu DB và JSON cần discriminator (`@JsonTypeInfo`), không có sẵn `values()`.
::::

## 4. Làm việc với AI

**Giao cho AI:** đổi hằng `String` sang enum trên cả repo, viết bảng chuyển trạng thái, viết test `@EnumSource` chạy qua mọi hằng.

**Tự kiểm trong code AI viết:**

- [ ] Switch trên enum của service không có `default`; enum từ thư viện ngoài thì `default` phải ồn ào (log kèm giá trị, metric).
- [ ] Không có `valueOf` trên input người dùng; parse qua `Map`, `Locale.ROOT`, trả `Optional`, sai thì 400.
- [ ] Constructor không chạm static field của enum, trực tiếp hay qua static method.
- [ ] Không dùng `ordinal()` cho nghiệp vụ hay lưu trữ.
- [ ] Field của hằng là `final`; enum không gọi `ApplicationContext.getBean`.

## 5. Bài tập

### Bài 1: Duyệt registry "tự đăng ký"

AI mô tả: "Mỗi hằng tự đăng ký vào map trong constructor, khỏi nhớ cập nhật bảng tra. Biên dịch không lỗi." Chạy thì sao, sửa thế nào?

```java
enum Currency {
    VND("704"), USD("840");
    private static final Map<String, Currency> BY_CODE = new HashMap<>();
    private final String code;
    Currency(String code) { this.code = code; register(this); }
    private static void register(Currency c) { BY_CODE.put(c.code, c); }
}
```

::::deep[Lời giải Bài 1]
Biên dịch được vì constructor gọi method chứ không chạm trực tiếp `BY_CODE`. Lúc chạy, `VND`, `USD` được tạo **trước** dòng khởi tạo `BY_CODE`, nên `register` gặp map `null`.

Lần đầu chạm `Currency` ném `ExceptionInInitializerError` (bên trong là `NullPointerException`). Mọi lần sau là `NoClassDefFoundError: Could not initialize class Currency`, nên log từ request thứ hai không còn chỉ ra gốc lỗi.

Sửa: bỏ `register`, dựng map ở dòng khai báo bằng `Arrays.stream(values()).collect(...)` hoặc trong `static {}` sau các hằng. Thêm một test chạm `Currency.values()`.
::::

### Bài 2: Đọc sự cố `MatchException`

Từ 10:20, 0,4% request `GET /payments/{id}` trả 500, log `java.lang.MatchException` tại `PaymentLabels.label`. Dependabot vừa nâng SDK thanh toán 3.4 → 3.5, thêm hằng `PaymentStatus.ON_HOLD`. `PaymentLabels` nằm trong jar dùng chung build tháng trước với SDK 3.4, switch không `default`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** kiểm tra đủ trường hợp chỉ chạy lúc **biên dịch**. Jar dùng chung biên dịch với SDK 3.4; lúc chạy gặp `ON_HOLD`, không nhánh nào khớp, Java 21 ném `MatchException`. 0,4% là tỉ lệ thanh toán đang bị giữ.
- **15 phút:** ghim SDK về 3.4 rồi deploy lại; kiểm các service khác dùng cùng jar.
- **Sửa gốc:** enum của bên thứ ba không phải tập đóng của bạn. Ở biên, map nó sang enum của service có hằng `UNKNOWN`, nhánh lạ thì log và tăng metric. Build lại jar dùng chung và nâng SDK cùng lúc ở mọi module.
::::

## Tóm tắt

- Enum là tập đóng: lỗi lộ lúc build thay vì lúc chạy.
- Mỗi hằng là một object duy nhất; field luôn `final`.
- Ở biên parse qua `Map` + `Optional`, sai thì 400; không `valueOf` trên input.
- Switch không `default` trên enum của mình; enum của thư viện ngoài thì map ở biên.
- Mỗi trường hợp mang dữ liệu khác: sealed interface + record.

Đọc thêm: [Phần 2: Enum ở production](/posts/enum-trong-database-va-api).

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
