---
title: "Adapter và Factory: tích hợp cổng thanh toán và chọn đúng implementation"
description: "Đơn 12,99 USD mà khách chỉ bị thu 312.000 đồng, thiếu gần 26 nghìn. Sửa lớp nối với cổng thanh toán cho đúng tiền, đúng lỗi, đúng cả lúc timeout, rồi xem cách chọn implementation trong Spring để không sót loại nào."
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
Adapter đứng giữa code của bạn và SDK bên ngoài, đổi kiểu tiền, mã lỗi và exception của họ sang thứ code bạn hiểu. Gặp timeout thì nó phải trả lời là chưa biết, vì tiền có thể đã bị trừ. Còn factory trong Spring phần lớn chỉ là chọn đúng bean, nên hãy chọn theo cách mà thiếu một loại là app không khởi động.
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

`OrderService` tính tiền bằng USD, còn SDK của cổng thanh toán chỉ nhận VND kiểu `long`. Người viết lớp nối lấy tỷ giá 26.000 và gõ một dòng:

```java
long vnd = (int) amount * 26000;
```

Đơn 12,99 USD thu 312.000 đồng, thiếu 25.740. Đơn 0,99 USD thu 0 đồng. Đơn 99.999 USD ra số âm. `(int)` được áp trước phép nhân nên phần lẻ mất ngay từ đầu, sau đó hai số `int` nhân nhau thì tràn. Cả ba ca đều biên dịch được, chạy không báo lỗi gì, và người phát hiện ra là kế toán.

## Dịch cả tiền lẫn mã lỗi

Class đứng giữa để đổi giao diện của bên kia sang giao diện mình cần gọi là adapter. Đổi tên method thì ai cũng nhớ. Hay sót là những thứ đi kèm: tiền kiểu `double`, mã `"00"` với `"51"`, `SocketTimeoutException`. Để chúng lọt ra ngoài thì ít lâu sau `OrderService` sẽ có câu `if (code.equals("51"))`, và đổi cổng thanh toán là đi sửa khắp repo.

Vì vậy mình viết ra trước thứ mình muốn nhận: `Money` cho tiền, và một `PaymentResult` có ba kết cục. Adapter lo phần còn lại.

```java
record Money(BigDecimal amount, Currency currency) { }
sealed interface PaymentResult permits Paid, Declined, Unknown { }

final class LocalPayAdapter implements PaymentGateway {
    private final LocalPayClient sdk;     // inject, không tự new
    private final FxRates fx;             // tỷ giá không viết cứng

    public PaymentResult charge(String ref, Money price) {
        BigDecimal vnd = fx.toVnd(price)                     // 12.99 USD -> 337746.495
            .setScale(0, RoundingMode.HALF_UP);              // 337746, theo Currency VND
        try {
            String code = sdk.charge(vnd.longValueExact(), ref); // tràn long thì ném, không lặng lẽ sai
            return switch (code) {
                case "00" -> new Paid(ref, new Money(vnd, VND));
                case "51" -> new Declined(ref, Reason.INSUFFICIENT_FUNDS);
                default   -> new Unknown(ref);               // mã lạ: ghi log rồi đi hỏi lại
            };
        } catch (IOException e) {                            // gồm cả SocketTimeoutException
            return new Unknown(ref);                         // có thể đã trừ tiền
        }
    }
}
```

Tỷ giá trong ví dụ là 26.000,5 nên mới có phần lẻ .495. Tiền được làm tròn đúng một lần, ở đây, theo số chữ số lẻ của từng loại tiền (`Currency.getDefaultFractionDigits()` trả 0 cho VND và 2 cho USD). Lưu luôn tỷ giá đã dùng vào giao dịch, sau này hoàn tiền còn có cái để tính. Và nhớ viết `new BigDecimal("19.99")` với dấu nháy. Đưa số `double` vào là đưa luôn cả phần sai của nó.

## Cổng im lặng thì chưa biết

Nhánh `catch` trả `Unknown` là chỗ mình xem đầu tiên khi duyệt một adapter thanh toán. Hết giờ chờ chỉ có nghĩa là bạn chưa nghe câu trả lời. Cổng có thể đã trừ tiền xong. Báo "thất bại" thì khách bấm thanh toán lần nữa, hệ thống tạo mã mới, và khách mất tiền hai lần.

Với `Unknown`, đơn nằm ở trạng thái `PAYMENT_PENDING`. Một job hỏi lại cổng bằng đúng `ref` cũ, hoặc chờ cổng gọi về. Cách hỏi lại cho an toàn có ở [câu về timeout khi gọi ra ngoài](https://steelreed.com/interview/microservices/idempotency-key-external-call-timeout/).

## Mỗi loại chỗ ở một handler

Sàn đặt phòng có villa, homestay, resort, mỗi loại một cách xử lý. Phải có chỗ nhận vào loại chỗ ở rồi đưa ra đúng handler, và người ta hay gọi chỗ đó là factory.

Dưới năm loại thì một `switch` trên enum là đủ, miễn là đừng viết `default`. Thêm `RESORT` mà quên nhánh thì compiler báo ngay. Có `default` thì resort lặng lẽ đi theo luồng của loại khác. Khi nhiều team cùng thêm loại, hoặc handler nằm rải ở nhiều module, mình để Spring gom giúp. Mỗi handler là một bean tự khai `type()`, còn registry nhận cả danh sách:

```java
BookingHandlerRegistry(List<BookingHandler> handlers) {
    for (BookingHandler h : handlers)
        if (byType.putIfAbsent(h.type(), h) != null) throw new IllegalStateException("two handlers for " + h.type());
    var missing = EnumSet.complementOf(EnumSet.copyOf(byType.keySet()));
    if (!missing.isEmpty()) throw new IllegalStateException("no handler for " + missing);
}
```

Thiếu hay trùng thì app không lên được, bạn biết ngay lúc deploy, trước khi có khách nào đặt homestay. Cái giá là không còn một chỗ duy nhất để đọc ra có những loại nào.

Cả hai cách trên chỉ chọn một object có sẵn, tên đúng là simple factory. Factory Method thì có một method trừu tượng để lớp con quyết định tạo gì. Abstract Factory tạo cả một bộ phải đi cùng nhau, ví dụ phần dựng URL và phần kiểm chữ ký của cùng một cổng, vì chúng chung secret. Thấy class tên Abstract Factory mà chỉ trả về một bean thì nên đổi tên, kẻo người sau đi tìm cái bộ không có thật.

## Bài tập

### Bài 1: Duyệt adapter ví điện tử

SDK của ví có `debit(account, amount, key)`. Nó ném `WalletDeclinedException` khi bị từ chối và `IOException` (kể cả `SocketTimeoutException`) khi lỗi mạng. AI viết adapter này và ghi "xử lý đủ mọi lỗi". Bạn có cho qua không?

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
Không. Timeout lúc đọc response thì ví có thể đã trừ tiền rồi. Trả `Rejected` và cho khách thử lại với key mới là trừ hai lần. Thêm kết quả `Unknown(key, cause)`, để đơn ở `PAYMENT_PENDING`, rồi hỏi trạng thái bằng cùng idempotency key hoặc chờ callback.

`catch (Exception e)` còn nuốt cả lỗi lập trình, như `IllegalArgumentException` khi số tiền âm. Chỉ bắt `IOException`, bug thì để nó nổi lên.

Test: SDK giả ghi nhận giao dịch xong rồi mới ném `SocketTimeoutException`. Kiểm kết quả là `Unknown` và không có lần trừ thứ hai.
::::

### Bài 2: "Abstract Factory" trong PR

AI thêm class dưới đây, mô tả là "Abstract Factory chọn service theo loại chỗ ở". Request đặt homestay đầu tiên ném NPE. Lỗi ở đâu và sửa thế nào?

```java
@Service @RequiredArgsConstructor
public class BookingFactory {
    private final VillaBookingService villaBookingService;
    private HomestayService homestayService;
    private BaseBookingService baseBookingService;
}
```

::::deep[Lời giải Bài 2]
`@RequiredArgsConstructor` của Lombok chỉ đưa field `final` vào constructor. `homestayService` và `baseBookingService` thiếu `final` nên giữ `null`, app vẫn khởi động bình thường và chỉ nổ khi có request.

Thêm `final` thì lộ ra lỗi tiếp theo: các lớp con của `BaseBookingService` cũng là bean, nhiều bean cùng khớp một kiểu, Spring phải đoán theo tên tham số. Đừng để việc nối dây phụ thuộc vào tên biến. Inject `List<BookingHandler>` vào registry như trong bài. Spring tìm bean theo kiểu ra sao thì xem [IoC và Dependency Injection](https://steelreed.com/posts/ioc-va-dependency-injection/).

Class này chỉ chọn bean có sẵn, nên tên hợp hơn là `BookingHandlerRegistry`. Thêm một test khởi động context rồi gọi qua từng loại chỗ ở.
::::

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
