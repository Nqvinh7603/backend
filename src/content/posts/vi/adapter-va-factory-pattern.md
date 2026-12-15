---
title: "Adapter và Factory: tích hợp cổng thanh toán và chọn đúng implementation"
description: "Review một Adapter cho cổng thanh toán nhận VND (ép kiểu mất tiền lẻ, double cho tiền, tràn int) và viết lại với Money, sealed result, làm tròn theo tiền tệ. Phân biệt simple factory, Factory Method, Abstract Factory, registry bean trong Spring, và hai bẫy wiring: @RequiredArgsConstructor với field không final, inject theo class cha."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [adapter-pattern, abstract-factory, money-rounding, lombok, spring-dependency-injection]
---

> Cụm bài **Design pattern qua refactor**: [1. Strategy](/posts/design-pattern-qua-refactor) · [2. Template Method và composition](/posts/template-method-va-composition) · [3. Observer và Spring event](/posts/observer-pattern-va-spring-event) · **4. Adapter và Factory**

:::summary
```mermaid
flowchart LR
  A["Code nghiệp vụ"] --> AD["Adapter"]
  AD -->|"dịch kiểu, đơn vị, lỗi"| PG["SDK cổng thanh toán"]
  F{"Factory nào?"} -->|chọn theo key| S["Simple factory / registry"]
  F -->|lớp con chọn| FM["Factory Method"]
  F -->|họ object khớp nhau| AF["Abstract Factory"]
```

- **Adapter** dịch cả "ngôn ngữ" của bên thứ ba: kiểu, đơn vị, mã lỗi, exception.
- `(int) amount * 26000` ép kiểu trước khi nhân: 0,99 USD thành 0 đồng.
- Tiền dùng `BigDecimal` từ chuỗi hoặc `long` theo đơn vị nhỏ nhất; đổi tiền một lần.
- Factory có ba nghĩa: chọn bằng `switch`, lớp con chọn, tạo một họ object; trong Spring thường chỉ cần **chọn** bean.
- Timeout khi gọi cổng thanh toán là "chưa biết", không phải thất bại.

**Đọc tiếp nếu:** bạn đang tích hợp SDK bên thứ ba, hoặc duyệt một "factory" AI viết trong Spring.
:::

::::sheet
### Adapter là gì
**Adapter** chuyển interface của một class (thường là SDK bên thứ ba) thành interface code mình cần, hai bên không phải sửa. Như ổ cắm chuyển đổi khi đi nước ngoài.

```mermaid
flowchart TD
  O["OrderService"] --> P["PaymentGateway (port)"]
  P --> A["LocalPayAdapter"]
  A -->|"đổi đơn vị, dịch mã lỗi"| S["SDK nhận VND"]
```

### Adapter tốt dịch những gì
Không chỉ đổi tên method: adapter **dịch cả ngôn ngữ** của bên thứ ba, nên chi tiết SDK không lọt ra ngoài.

| SDK nói | Code mình nói |
| --- | --- |
| `long` VND, `double` | `Money(BigDecimal, Currency)` |
| mã `"00"`, `"51"` | `Paid`, `Declined` (sealed) |
| `SocketTimeoutException` | `Unknown`: chưa biết |

### Tiền không dùng double
`(int) amount * 26000` ép kiểu **trước** khi nhân: 0,99 USD thành 0 đồng, 99.999 USD tràn `int` ra số âm.

```java
// sai: 19.99 * 26000 = 519739.99999999994
BigDecimal vnd = new BigDecimal("19.99")
    .multiply(rate)
    .setScale(VND.getDefaultFractionDigits(),
              RoundingMode.HALF_UP);
```

### Ba thứ tên factory
**Simple factory** chọn bằng `switch`, **Factory Method** để lớp con chọn, **Abstract Factory** tạo một họ object phải khớp nhau.

| Loại | Ví dụ |
| --- | --- |
| Simple factory | chọn booking service theo loại chỗ |
| Factory Method | `ReceiptSender` email hoặc SMS |
| Abstract Factory | URL builder + verifier cùng cổng |

### Trong Spring: chọn, không tạo
Container đã tạo bean, code thường chỉ cần **chọn**. Ít loại thì switch không `default`; nhiều loại thì **registry** từ `List<Handler>`.

- Switch expression trên enum: quên loại là lỗi biên dịch
- Registry: thiếu hoặc trùng handler là lỗi khởi động
- Thêm loại với registry: chỉ thêm bean, factory không đổi

### Ghi nhớ
- Đổi tiền một lần, lưu tỷ giá trên giao dịch.
- `BigDecimal` tạo từ chuỗi, không từ `double`.
- Chọn object adapter (giữ field), gần như không kế thừa SDK.
- Adapter đổi interface, Decorator giữ nguyên và thêm hành vi.
### Điểm phỏng vấn
- Timeout khi gọi cổng thanh toán? → Trạng thái "chưa biết", đối soát bằng cùng key.
- Factory Method khác Abstract Factory? → Một object do lớp con chọn, so với một họ.
- Switch factory có `default`? → Bỏ `default` để loại mới vỡ build.
### Lỗi thường gặp
- `@RequiredArgsConstructor` với field không `final`: field `null`, NPE ở request đầu.
- Coi timeout là thất bại rồi retry key mới: trừ tiền hai lần.
- Gọi simple factory là "Abstract Factory": người đọc tìm họ object không có.
::::

## 1. Vấn đề

`OrderService` tính bằng USD, SDK cổng thanh toán nhận VND. Adapter đầu tiên viết `(int) amount * 26000`: đơn 12,99 USD thu 312.000đ (thiếu 25.740đ), đơn 0,99 USD thu 0đ, đơn 99.999 USD ra số âm vì tràn `int`.

## 2. Ý chính

**Adapter** đổi interface của thứ mình không sửa được thành interface mình cần. Code nghiệp vụ chỉ biết port của mình (`PaymentGateway`, `Money`, `Paid`/`Declined`), không biết mã `"00"`/`"51"` của SDK. **Factory** là nơi tạo hoặc chọn đúng implementation.

| | Simple factory | Factory Method | Abstract Factory |
| --- | --- | --- | --- |
| Hình dạng | `switch` hoặc bảng tra | method trừu tượng, lớp con cài | interface có nhiều method tạo |
| Tạo ra | một object trong nhiều loại | một object, lớp con chọn loại | một **họ** object khớp nhau |
| Ví dụ | booking service theo loại chỗ ở | `ReceiptSender` email/SMS | URL builder + verifier của cùng một cổng |

### 2.1 Khi nào dùng?

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Adapter | SDK, API ngoài có kiểu, đơn vị, lỗi khác mình | hai bên đã cùng interface (cần thêm hành vi thì là Decorator) |
| `switch` trên enum | dưới năm loại, ít đổi | nhiều team cùng thêm loại |
| Registry `Map<Type, Bean>` | nhiều loại, implementation ở module khác | chỉ một hai loại |
| Abstract Factory | các object phải dùng chung secret, thuật toán | chỉ chọn một object |

### 2.2 Bẫy nào hay gặp?

- **`default` trong `switch` enum**: thêm `RESORT` thì resort lặng lẽ đi luồng mặc định. Bỏ `default` để compiler báo thiếu nhánh.
- **`@RequiredArgsConstructor` chỉ inject field `final`**: quên `final` thì field giữ `null`, app vẫn khởi động, NPE ở request đầu tiên.
- **Timeout là "chưa biết"**: cổng có thể đã trừ tiền. Coi là thất bại rồi cho thử lại với key mới là trừ hai lần.

## 3. Trong Java

```java
record Money(BigDecimal amount, Currency currency) { }
sealed interface PaymentResult permits Paid, Declined, Unknown { }

final class LocalPayAdapter implements PaymentGateway {
    private final LocalPayClient sdk;     // inject, không tự new
    private final FxRates fx;             // tỷ giá không viết cứng

    public PaymentResult charge(String ref, Money price) {
        BigDecimal vnd = fx.toVnd(price)                     // 12.99 USD -> 337746.495
            .setScale(0, RoundingMode.HALF_UP);              // 337746, theo Currency VND
        String code = sdk.charge(vnd.longValueExact(), ref); // tràn long thì ném, không lặng lẽ sai
        return switch (code) {
            case "00" -> new Paid(ref, new Money(vnd, VND));
            case "51" -> new Declined(ref, Reason.INSUFFICIENT_FUNDS);
            default   -> new Declined(ref, Reason.UNKNOWN_CODE);
        };
    }
}
```

`new BigDecimal("19.99")`, không phải `new BigDecimal(19.99)`. `Currency.getDefaultFractionDigits()` cho biết VND 0 chữ số lẻ, USD 2.

Ngôn ngữ khác: Go và TypeScript làm adapter bằng một struct/class bọc client, cùng quy tắc tiền là số nguyên đơn vị nhỏ nhất.

::::deep[Registry trong Spring: simple factory mà container lắp giúp]
Mỗi bean khai báo `type()`; inject `List<BookingHandler>` rồi dựng `EnumMap`. Thiếu hoặc trùng loại thì ném lỗi trong constructor, app không khởi động được (fail fast).

```java
BookingHandlerRegistry(List<BookingHandler> handlers) {
    for (BookingHandler h : handlers)
        if (byType.putIfAbsent(h.type(), h) != null) throw new IllegalStateException("two handlers for " + h.type());
    var missing = EnumSet.complementOf(EnumSet.copyOf(byType.keySet()));
    if (!missing.isEmpty()) throw new IllegalStateException("no handler for " + missing);
}
```

Inject theo lớp cha `BaseBookingService` khi các lớp con cũng là bean thì Spring phải đoán theo **tên tham số**. Đừng để wiring phụ thuộc tên biến: dùng registry hoặc `@Qualifier`.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh adapter từ tài liệu SDK, bảng ánh xạ mã lỗi sang enum, test đổi tiền với nhiều giá trị.

**Tự kiểm trong code AI viết:**

- [ ] Tiền không đi qua `double` hay `int`; có test với số lẻ, số nhỏ hơn 1 và số lớn.
- [ ] Không có kiểu, mã lỗi hay exception của SDK lọt ra ngoài adapter.
- [ ] Timeout và lỗi mạng ra kết quả "chưa biết" (`Unknown`, `PAYMENT_PENDING`), không ra "thất bại".
- [ ] Mọi dependency trong `@Service` là `private final`.
- [ ] Class tên "Abstract Factory" thật sự tạo một họ object; chỉ chọn bean thì đổi tên thành `…Registry`.

## 5. Bài tập

### Bài 1: Duyệt adapter ví điện tử

SDK ví có `debit(account, amount, key)`, ném `WalletDeclinedException` khi bị từ chối và `IOException` (kể cả `SocketTimeoutException`) khi lỗi mạng. AI viết adapter, ghi "xử lý đủ mọi lỗi":

```java
try {
    return new Charged(sdk.debit(account, amountVnd, key));
} catch (WalletDeclinedException e) {
    return new Rejected(e.reason());
} catch (Exception e) {
    return new Rejected("NETWORK_ERROR");   // khách bấm "thử lại" với key mới
}
```

::::deep[Lời giải Bài 1]
Hai lỗi:

- Timeout khi đọc response thì ví có thể **đã** trừ tiền. Trả `Rejected` rồi cho thử lại với key mới là trừ hai lần. Thêm `Unknown(key, cause)`: đơn ở `PAYMENT_PENDING`, truy vấn trạng thái với **cùng** idempotency key hoặc chờ callback.
- `catch (Exception e)` nuốt cả lỗi lập trình (`IllegalArgumentException` khi số tiền âm). Chỉ bắt `IOException`; bug phải nổi lên.

Test: SDK giả ném `SocketTimeoutException` sau khi đã ghi giao dịch; khẳng định kết quả là `Unknown` và không có lần trừ thứ hai.
::::

### Bài 2: "Abstract Factory" trong PR

AI thêm class dưới, mô tả "Abstract Factory chọn service theo loại chỗ ở". Request đầu tiên đặt homestay ném NPE. Chỉ ra lỗi và cách sửa.

```java
@Service @RequiredArgsConstructor
public class BookingFactory {
    private final VillaBookingService villaBookingService;
    private HomestayService homestayService;
    private BaseBookingService baseBookingService;
}
```

::::deep[Lời giải Bài 2]
- Lombok chỉ đưa field `final` vào constructor; `homestayService` và `baseBookingService` giữ `null`. Thêm `final`.
- Sau khi thêm `final`, `BaseBookingService` có nhiều bean khớp kiểu, Spring phải dựa vào tên tham số. Inject `List<BookingHandler>` vào registry.
- Tên sai: class chỉ chọn bean có sẵn, đó là simple factory. Đổi thành `BookingHandlerRegistry`.
- Thêm một test khởi động context gọi qua mỗi loại chỗ ở.
::::

## Tóm tắt

- Adapter dịch kiểu, đơn vị, mã lỗi và exception; code nghiệp vụ không thấy SDK.
- Tiền dùng `BigDecimal` từ chuỗi hoặc `long`; làm tròn theo `Currency`, đổi một lần, lưu tỷ giá.
- Timeout là "chưa biết": đối soát với cùng idempotency key.
- Simple factory chọn, Factory Method để lớp con chọn, Abstract Factory tạo một họ object.
- `@RequiredArgsConstructor` chỉ inject field `final`.

Đọc thêm: [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| adapter / adaptee | /əˈdæptə ˌædæpˈtiː/ | lớp bọc / lớp được bọc | "The adapter translates the adaptee's error codes into our own result type." |
| anti-corruption layer | /ˌænti kəˈrʌpʃn ˈleɪə/ | lớp biên chặn model bên ngoài | "Each payment provider sits behind an anti-corruption layer." |
| rounding mode | /ˈraʊndɪŋ məʊd/ | cách làm tròn | "We agreed on HALF_UP for charging and store the rate with the transaction." |
| minor unit | /ˈmaɪnə ˈjuːnɪt/ | đơn vị tiền nhỏ nhất (cent, đồng) | "Amounts are stored as longs in minor units." |
| simple factory | /ˈsɪmpl ˈfæktəri/ | hàm chọn implementation | "That class isn't an abstract factory, it's a simple factory that picks a bean." |
| product family | /ˈprɒdʌkt ˈfæməli/ | họ object phải đi cùng nhau | "An abstract factory guarantees the URL builder and the verifier come from the same family." |
| constant-time comparison | /ˈkɒnstənt taɪm kəmˈpærɪsn/ | so sánh không lộ thông tin qua thời gian | "Signatures are checked with a constant-time comparison." |
| fail fast | /feɪl fɑːst/ | lỗi sớm, ngay khi khởi động | "The registry fails fast at startup if a listing type has no handler." |
| exhaustive switch | /ɪɡˈzɔːstɪv swɪtʃ/ | switch phủ hết mọi giá trị | "An exhaustive switch turns a missing case into a compile error." |
