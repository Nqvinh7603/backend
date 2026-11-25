---
title: "Adapter và Factory: tích hợp cổng thanh toán và chọn đúng implementation"
description: "Review một Adapter cho cổng thanh toán nhận VND (ép kiểu mất tiền lẻ, double cho tiền, tràn int) và viết lại với Money, sealed result, làm tròn theo tiền tệ. Phân biệt simple factory, Factory Method, Abstract Factory, registry bean trong Spring, và hai bẫy wiring: @RequiredArgsConstructor với field không final, inject theo class cha."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [adapter-pattern, abstract-factory, money-rounding, lombok, spring-dependency-injection]
---

> Cụm bài **Design pattern qua refactor**: [1. Strategy](/posts/design-pattern-qua-refactor) · [2. Template Method và composition](/posts/template-method-va-composition) · [3. Observer và Spring event](/posts/observer-pattern-va-spring-event) · **4. Adapter và Factory**

Khi tích hợp với bên ngoài, **Adapter** giữ chi tiết SDK bên thứ ba khỏi code nghiệp vụ, còn **Factory** tạo hoặc chọn đúng implementation. Bài này review một adapter USD sang VND có bốn lỗi trong một dòng và một "factory" bị gọi nhầm tên, không được inject, rồi viết lại (JDK 21, Lombok 1.18.42). Nên đọc trước [IoC và Dependency Injection](/posts/ioc-va-dependency-injection) và [bài 2: Template Method](/posts/template-method-va-composition).

:::summary
- Adapter **dịch cả ngôn ngữ** bên thứ ba: kiểu, đơn vị, mã lỗi, exception.
- `(int) amount * 26000` ép kiểu trước khi nhân: 0,99 USD thành 0 đồng.
- Tiền dùng `BigDecimal` từ chuỗi hoặc `long` theo đơn vị nhỏ nhất; đổi tiền một lần.
- Simple factory chọn bằng `switch`, Factory Method để lớp con chọn, Abstract Factory tạo một họ object.
- Bẫy số 1: `@RequiredArgsConstructor` chỉ inject field `final`; quên thì NPE ở request đầu.
- Timeout khi gọi cổng thanh toán là "chưa biết", không phải thất bại.

**Hình dung:** adapter là ổ cắm chuyển đổi khi đi nước ngoài: thiết bị và ổ điện giữ nguyên, chỉ có cục chuyển ở giữa.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  A[Code của mình] --> AD[Adapter]
  AD -->|"dịch kiểu, đơn vị, lỗi"| PG[Cổng thanh toán]
  AD -.-> M["Tiền: BigDecimal/long"]
  AD -.-> T["Timeout = chưa biết"]
  F{Cần factory nào?} -->|chọn theo key| S[Simple factory]
  F -->|lớp con chọn| FM[Factory Method]
  F -->|họ object khớp nhau| AF[Abstract Factory]
  F -->|Spring| R[Registry chọn bean]
```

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

## 1. Adapter: tích hợp cổng thanh toán nhận VND

**Ý chính:** Adapter đổi interface của SDK thành interface mình cần, kèm đổi đơn vị, kiểu tiền và mã lỗi.

### 1.1. v1 và v2 của repo

`OrderService` tính bằng USD, SDK (không sửa được) nhận VND; v1 gọi thẳng nên mua 12 USD bị trừ 12 đồng ("failed integration"). v2 thêm `PaymentGateway` và `PaymentAdapter` đổi USD sang VND, `OrderService` không biết SDK tồn tại.

```java
private int convertToVND(double amount) {
    return (int) amount * 26000; // USD = 26000 VND
}
```

### 1.2. Review adapter: bốn lỗi trong một dòng

```java
static int buggyConvert(double usd) { return (int) usd * 26000; }

System.out.println("buggy 12.99 USD -> " + buggyConvert(12.99) + " VND");
System.out.println("buggy  0.99 USD -> " + buggyConvert(0.99) + " VND");
System.out.println("buggy 99999 USD -> " + buggyConvert(99_999) + " VND (int overflow)");
System.out.println("double 19.99*26000 = " + (19.99 * 26000) + ", cast to long = " + (long) (19.99 * 26000));
```

```
buggy 12.99 USD -> 312000 VND
buggy  0.99 USD -> 0 VND
buggy 99999 USD -> -1694993296 VND (int overflow)
double 19.99*26000 = 519739.99999999994, cast to long = 519739
```

:::pitfall[(int) amount * 26000 ép kiểu trước khi nhân nên mất phần lẻ]{level=mid}
Ép kiểu ưu tiên hơn phép nhân, nên đây là `((int) amount) * 26000`: 0,99 USD thành **0 đồng**. Viết `(int) (amount * 26000)` vẫn tràn `int` và cắt thay vì làm tròn.
:::

:::pitfall[double cho tiền: 19,99 × 26000 ra 519739,99999999994]{level=mid}
Nhân rồi cắt ra 519.739 thay vì 519.740. Dùng `BigDecimal` từ **chuỗi** (`new BigDecimal("19.99")`, không phải `new BigDecimal(19.99)`) hoặc `long` theo đơn vị nhỏ nhất, làm tròn bằng `setScale` với `RoundingMode` đã chốt.
:::

| Lỗi thiết kế | Hậu quả |
| --- | --- |
| Tỷ giá 26.000 viết cứng | Sửa code khi tỷ giá đổi |
| Adapter tự `new` SDK, `OrderServiceV2` tự `new` adapter | Không thay được khi test |
| Trả nguyên chuỗi kết quả của SDK | Chi tiết bên thứ ba rò sang code mình |

::::deep[Con số của các lỗi đổi tiền]
- 12,99 USD bị ép thành 12, khách trả thiếu 25.740đ.
- `int` tràn ở khoảng 82.600 USD: 99.999 USD ra số âm.
- `double` lưu số nhị phân nên 19,99 không chính xác. Lệch một đồng mỗi giao dịch là lệch khi đối soát.
- Đơn vị nhỏ nhất là cent, đồng. Test đổi tiền phải có số lẻ, số nhỏ hơn 1 và số lớn.
::::

### 1.3. Adapter làm đúng

Tiền là `Money` (số + mã tiền tệ), kết quả là `Paid`/`Declined` thay vì mã `"00"`/`"51"`, tỷ giá đến từ `FxRates` được inject.

```java
// adaptee: SDK của bên thứ ba
static final class LocalPayClient {
    /** Số tiền VND (đồng chẵn). Trả "00" nếu thành công, mã khác nếu lỗi. */
    String charge(long amountVnd, String orderRef) {

        if (amountVnd > 50_000_000) return "51";             // không đủ tiền
        return "00";
    }
}

// port: thứ ứng dụng muốn nói chuyện cùng
record Money(BigDecimal amount, Currency currency) {
    Money {
        if (amount.scale() > currency.getDefaultFractionDigits())
            throw new IllegalArgumentException("too many decimals for " + currency + ": " + amount);
    }
    static Money of(String amount, String code) { return new Money(new BigDecimal(amount), Currency.getInstance(code)); }
}

sealed interface PaymentResult permits Paid, Declined {}
record Paid(String orderRef, Money charged) implements PaymentResult {}
record Declined(String orderRef, String reason) implements PaymentResult {}

interface PaymentGateway { PaymentResult pay(String orderRef, Money amount); }
interface FxRates { BigDecimal rate(Currency from, Currency to); }

// adapter
static final class LocalPayAdapter implements PaymentGateway {
    private static final Currency VND = Currency.getInstance("VND");
    private static final Map<String, String> REASONS = Map.of("51", "INSUFFICIENT_FUNDS", "24", "CANCELLED_BY_USER");
    private final LocalPayClient client;
    private final FxRates fx;

    LocalPayAdapter(LocalPayClient client, FxRates fx) { this.client = client; this.fx = fx; }

    @Override
    public PaymentResult pay(String orderRef, Money amount) {
        Money vnd = toVnd(amount);
        String code = client.charge(vnd.amount().longValueExact(), orderRef);
        return "00".equals(code)
                ? new Paid(orderRef, vnd)
                : new Declined(orderRef, REASONS.getOrDefault(code, "UNKNOWN_" + code));
    }

    private Money toVnd(Money m) {
        if (m.currency().equals(VND)) return m;
        BigDecimal converted = m.amount()
                .multiply(fx.rate(m.currency(), VND))
                .setScale(VND.getDefaultFractionDigits(), RoundingMode.HALF_UP);
        return new Money(converted, VND);
    }
}
```

::::deep[Output với tỷ giá giả và switch trên sealed result]
Với tỷ giá giả 26.000,50 cho demo:

```
Paid[orderRef=ORD-1, charged=Money[amount=337746, currency=VND]]
Paid[orderRef=ORD-2, charged=Money[amount=519750, currency=VND]]
Declined[orderRef=ORD-3, reason=INSUFFICIENT_FUNDS]
Paid[orderRef=ORD-4, charged=Money[amount=150000, currency=VND]]
rejected: too many decimals for VND: 1.5
declined: INSUFFICIENT_FUNDS
```

Dòng cuối đến từ một `switch` trên `PaymentResult`. Vì interface là `sealed` (chỉ các class trong `permits` được implement), switch không cần `default` và compiler bắt xử lý đủ mọi kết quả. Thêm `Pending` vào `permits` mà quên chỗ xử lý là lỗi biên dịch.
::::

:::til[Currency.getDefaultFractionDigits cho biết tiền tệ có bao nhiêu chữ số lẻ]{level=junior}
ISO 4217: VND 0, JPY 0, USD 2, BHD 3. Dùng nó kiểm tra input (`1.5 VND` là sai) và làm tròn, thay vì `setScale(2)`.
:::

:::tradeoff[Làm tròn khi đổi tiền: ai chịu phần lẻ]{level=senior}
| Mode | Hợp với | Đặc điểm |
| --- | --- | --- |
| **HALF_UP** | Hiển thị, thu tiền | Cộng nhiều dòng lệch lên trên |
| **HALF_EVEN** (banker's rounding) | Kế toán, báo cáo tổng | Trung bình không lệch |
| **DOWN/FLOOR** | Không thu quá số khách đồng ý | Doanh nghiệp chịu phần lẻ |

Quan trọng hơn: đổi tiền **một lần**, lưu số gốc, số đã đổi, tỷ giá và thời điểm trên giao dịch.
:::

::::deep[Quy ước của cổng và hoàn tiền]
- HALF_EVEN là làm tròn về số chẵn. `java.util.Currency` biết số chữ số lẻ của mỗi mã; BHD là dinar Bahrain.
- Cổng thanh toán có thể có quy ước riêng (có cổng nhận số tiền nhân 100 kể cả với VND); adapter là nơi giữ quy ước đó.
- HALF_UP quen với người dùng.
- Hoàn tiền tính lại theo tỷ giá hôm nay là nguồn lệch kinh điển.
- Bài clean code (link dưới) bàn cách test boundary mà không mock quá tay và dịch exception của SDK ngay tại boundary.
::::

### 1.4. Adapter khác Facade, Decorator và anti-corruption layer thế nào

| Pattern | Interface so với thứ được bọc | Mục đích |
| --- | --- | --- |
| Adapter | **khác** | cho hai interface không khớp làm việc với nhau |
| Facade | **đơn giản hơn** | giấu sự phức tạp của một subsystem |
| Decorator | **giống hệt** | thêm hành vi (log, retry, cache) |
| Proxy | **giống hệt** | kiểm soát truy cập (lazy, bảo mật, remote, transaction) |
| Anti-corruption layer | tập adapter + translator ở biên | giữ model bounded context mình khỏi bị "nhiễm" |

::::deep[Object adapter hay class adapter]
**Object adapter** giữ adaptee làm field (như ở trên). **Class adapter** kế thừa adaptee và implement target. Java chỉ cho kế thừa một class, và kế thừa SDK là phụ thuộc cả những gì mình không dùng, nên gần như luôn chọn object adapter.
::::

Bọc SDK sau interface của mình là quy tắc boundary trong [Clean code: xử lý lỗi, boundary và refactor](/posts/clean-code-loi-boundary-va-refactor).

## 2. Factory: ba thứ khác nhau cùng mang tên factory

**Ý chính:** "factory" là ba thứ khác nhau; trong Spring container đã tạo bean, nên code thường chỉ cần **chọn**.

`BookingFactory` ở [bài 2](/posts/template-method-va-composition) ghi comment "Abstract Factory" nhưng chỉ chọn một trong ba service có sẵn theo loại chỗ ở.

| | Simple factory | Factory Method | Abstract Factory |
| --- | --- | --- | --- |
| Hình dạng | `switch` hoặc bảng tra | method trừu tượng, lớp con cài | interface nhiều method tạo |
| Tạo ra | một object trong nhiều loại | một object, lớp con chọn loại | một **họ** object khớp nhau |
| Cơ chế | điều kiện, tra bảng | kế thừa | composition |
| Ví dụ | booking service theo loại chỗ | `ReceiptSender` email/SMS | URL builder + verifier của cổng |

### 2.1. Simple factory: một hàm chọn implementation

Không có trong sách GoF nhưng hay gặp nhất; đủ tốt khi ít loại và cùng module.

```java
static BookingHandler simpleFactory(ListingType type, BookingHandler apartment, BookingHandler villa, BookingHandler base) {
    return switch (type) {             // không có default: thêm hằng mới thì vỡ build ở đây
        case APARTMENT -> apartment;
        case VILLA -> villa;
        case HOMESTAY -> base;
    };
}
```

:::pitfall[Nhánh default trong switch theo enum che mất loại mới]{level=mid}
Mẫu viết `case APARTMENT -> ...; case VILLA -> ...; default -> baseBookingService;`: thêm `RESORT` thì resort lặng lẽ đi luồng mặc định. Bỏ `default`: switch expression trên enum (Java 14+) báo lỗi biên dịch `the switch expression does not cover all possible input values`. Chỉ giữ `default` khi đó là quyết định nghiệp vụ ghi rõ.
:::

### 2.2. Registry: simple factory mà Spring lắp giúp

Mỗi bean khai báo `type()`, inject cả danh sách rồi dựng bảng tra; thiếu hoặc trùng là lỗi khởi động (fail fast).

```java
static final class BookingHandlerRegistry {
    private final Map<ListingType, BookingHandler> byType = new EnumMap<>(ListingType.class);

    BookingHandlerRegistry(List<BookingHandler> handlers) {     // Spring inject mọi bean BookingHandler
        for (BookingHandler h : handlers) {
            BookingHandler previous = byType.putIfAbsent(h.type(), h);
            if (previous != null) throw new IllegalStateException("two handlers for " + h.type());
        }
        EnumSet<ListingType> missing = EnumSet.complementOf(EnumSet.copyOf(byType.keySet()));
        if (!missing.isEmpty()) throw new IllegalStateException("no handler for " + missing);
    }

    BookingHandler forType(ListingType t) { return byType.get(t); }
}
```

```
APARTMENT booking for homestay 8
startup: no handler for [HOMESTAY]
startup: two handlers for VILLA
```

:::tradeoff[Simple factory bằng switch hay registry Map từ loại tới bean]{level=mid}
| | switch expression trên enum | Registry từ `List<Handler>` |
| --- | --- | --- |
| Được | Mọi lựa chọn một chỗ, compiler bắt phủ đủ | Thêm loại là thêm bean; sai cấu hình là lỗi khởi động |
| Mất | Inject mọi implementation, thêm loại là sửa factory | Muốn biết ai xử lý loại X phải tìm `type()` |
| Hợp khi | Dưới năm loại, ít đổi | Nhiều loại, nhiều team, implementation ở module khác |
:::

### 2.3. Factory Method: lớp con quyết định tạo object nào

Method trừu tượng trả về object, **lớp con** chọn class cụ thể; thực chất là Template Method có bước "tạo object".

```java
interface Receipt { String render(String bookingId); }

static abstract class ReceiptSender {
    protected abstract Receipt createReceipt();               // factory method
    final String send(String bookingId) { return "sent: " + createReceipt().render(bookingId); }
}
static final class EmailReceiptSender extends ReceiptSender {
    protected Receipt createReceipt() { return id -> "<html>booking " + id + "</html>"; }
}
static final class SmsReceiptSender extends ReceiptSender {
    protected Receipt createReceipt() { return id -> "Booking " + id + " confirmed"; }
}
```

```
sent: <html>booking B-42</html>
sent: Booking B-42 confirmed
```

### 2.4. Abstract Factory: một họ object phải khớp nhau

Mỗi cổng cần URL builder và verifier callback dùng **cùng** thuật toán, secret; một `PaymentProvider` trả cả hai nên không trộn được cổng A với B.

::::deep[Code PaymentProvider với HMAC và so sánh thời gian hằng]
```java
interface PaymentUrlBuilder { String build(String orderRef, long amount); }
interface CallbackVerifier { boolean verify(String query, String signature); }
interface PaymentProvider {                                   // abstract factory
    PaymentUrlBuilder urlBuilder();
    CallbackVerifier callbackVerifier();
}

record HmacProvider(String name, String algorithm, String secret) implements PaymentProvider {
    public PaymentUrlBuilder urlBuilder() {
        return (ref, amount) -> {
            String query = "amount=" + amount + "&ref=" + ref;
            return "https://pay." + name + ".example/?" + query + "&sig=" + hmacHex(algorithm, secret, query);
        };
    }
    public CallbackVerifier callbackVerifier() {
        return (query, sig) -> MessageDigest.isEqual(          // so sánh thời gian hằng
                hmacHex(algorithm, secret, query).getBytes(StandardCharsets.US_ASCII),
                sig.getBytes(StandardCharsets.US_ASCII));
    }
}
```

```
url length 186, verify own callback = true
verify with another provider's verifier = false
verify tampered amount = false
```

`MessageDigest.isEqual` so sánh hết các byte bất kể khác ở đâu. `String.equals` dừng ở byte khác đầu tiên, nên kẻ tấn công có thể đo thời gian phản hồi để đoán dần chữ ký (timing attack).
::::

:::pitfall[Gọi simple factory là Abstract Factory làm người đọc đi tìm một họ object không tồn tại]{level=mid}
`BookingFactory` chỉ chọn bean có sẵn; tên rõ hơn là `BookingServiceSelector` hoặc `BookingHandlerRegistry`.
:::

### 2.5. Spring đã là factory, và bẫy @RequiredArgsConstructor

Container tạo bean, quyết định scope, lắp dependency; code mình chỉ **chọn** bean hoặc tạo theo dữ liệu runtime (`ObjectProvider<T>`, factory bean nhận tham số). Luồng đặt phòng v2: `BookingV2Controller`, `BookingFactory`, `BaseBookingService` có `@RequiredArgsConstructor` nhưng field dependency (hoặc phần lớn) **không `final`**:

```java
@Service
@RequiredArgsConstructor
public class BookingFactory {   // Abstract Factory
    private final VillaBookingService villaBookingService;
    private HomestayService homestayService;
    private BaseBookingService baseBookingService;
    private ApartmentBookingService apartmentBookingService;
```

::::deep[Thí nghiệm Lombok 1.18.42: constructor được sinh ra và NPE]
Mình viết hai class rút gọn cùng kiểu khai báo (một class có một field `final` và một field thường, một class không có field `final` nào), biên dịch với Lombok 1.18.42 rồi in constructor bằng reflection:

```
BookingFactory constructor params: [class Probe$PricingService]
BaseBookingService constructor params: []
```

Lombok chỉ đưa field `final` (và field `@NonNull` chưa khởi tạo) vào constructor. Field thường không được inject, giữ `null`, và lỗi chỉ lộ ra khi gọi method:

```
NPE: Cannot invoke "FactoryDemo$PricingService.price(long)" because "this.pricingService" is null
```
::::

:::pitfall[@RequiredArgsConstructor chỉ inject field final]{level=mid}
Quên `final`: field không vào constructor, giữ `null`, app vẫn khởi động, `NullPointerException` ở request đầu tiên. Luôn khai báo dependency là `private final`.
:::

:::pitfall[Inject theo class cha khi các lớp con cũng là bean thì phải dựa vào tên tham số]{level=senior}
Sửa `final` xong, factory inject `BaseBookingService` theo **kiểu**, mà `ApartmentBookingService`, `VillaBookingService` cũng là bean khớp kiểu. Spring thử `@Primary`, `@Qualifier`, rồi so **tên tham số** với tên bean (`baseBookingService`), cần cờ `-parameters`. Đừng để wiring phụ thuộc tên biến: inject theo interface vào registry (mục 2.2) hoặc ghi `@Qualifier`.
:::

::::deep[Phòng bẫy wiring và cờ -parameters]
- Bật cảnh báo IDE hoặc rule ArchUnit "field trong `@Service` phải final".
- Có ít nhất một test khởi động context (`@SpringBootTest` hay test slice) gọi qua mỗi endpoint chính.

Spring Framework 6.1 đã bỏ việc đọc tên tham số từ debug info. Plugin Maven/Gradle của Spring Boot bật `-parameters` giúp bạn, nhưng module build theo cách khác sẽ gặp `NoUniqueBeanDefinitionException` vì ba bean khớp kiểu.
::::

### 2.6. Ba khái niệm hay bị lẫn: Dependency Inversion, IoC, DI

| Khái niệm | Nghĩa | Ví dụ |
| --- | --- | --- |
| **Dependency Inversion** (D trong SOLID) | Phụ thuộc interface, không class cụ thể | `PaymentGateway`, không `LocalPayClient` |
| **Inversion of Control** | Framework gọi code mình | Template Method ([bài 2](/posts/template-method-va-composition)), Spring |
| **Dependency Injection** | Container ráp sẵn bean rồi đưa cho bạn | Spring container |

::::deep[Hai hình ảnh dễ nhớ: pizza và xe đạp]
- Adapter ở mục 1 tồn tại để giữ hướng Dependency Inversion. IoC còn gọi là "đừng gọi chúng tôi, chúng tôi sẽ gọi bạn": Template Method là IoC ở mức một class, Spring ở mức cả ứng dụng.
- Áp Dependency Inversion cho cả codebase: interface `PaymentGateway` nằm ở lõi nghiệp vụ, adapter VNPay nằm ở rìa và phụ thuộc hướng vào trong. [Kiến trúc codebase: layered, hexagonal, clean](/posts/kien-truc-layered-hexagonal-clean).
- **Dependency Inversion**: ông chủ muốn ăn pizza. Không đảo ngược, ông chủ phụ thuộc trực tiếp vào từng loại pizza (thịt, chay, phô mai). Có đảo ngược, ông chủ chỉ phụ thuộc vào "nhân viên làm pizza" (một interface), và các loại pizza cụ thể implement interface đó.
- **Dependency Injection**: tự lắp xe đạp là đi mua từng linh kiện ở từng cửa hàng rồi tự ráp, rất cực. Với DI, bạn đăng ký với một nhà máy (IoC container) loại xe mình muốn, nhà máy ráp xong (bean) và giao tận tay.
::::

Áp cho cả codebase là [kiến trúc hexagonal hay clean](/posts/kien-truc-layered-hexagonal-clean); container và scope ở [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

## Bài tập

### Bài 1: Adapter cho SDK ném exception, và timeout không phải là thất bại

**Đề:** SDK ví có `debit(account, amount, idempotencyKey)` trả mã giao dịch, ném `WalletDeclinedException` khi bị từ chối, `IOException` (kể cả `SocketTimeoutException`) khi lỗi mạng. Viết adapter về port của mình với kết quả tường minh, xử lý đúng timeout.

::::deep[Lời giải Bài 1: kết quả Unknown cho timeout]
```java
sealed interface ChargeResult permits Charged, Rejected, Unknown {}
record Charged(String providerTxId) implements ChargeResult {}
record Rejected(String reason) implements ChargeResult {}
/** Không phải thành công cũng không phải thất bại: đối soát sau với cùng key, không retry với key mới. */
record Unknown(String idempotencyKey, String cause) implements ChargeResult {}

static final class WalletAdapter implements ChargePort {
    private final WalletSdk sdk;
    WalletAdapter(WalletSdk sdk) { this.sdk = sdk; }

    @Override
    public ChargeResult charge(String account, long amountVnd, String key) {
        try {
            return new Charged(sdk.debit(account, amountVnd, key));
        } catch (WalletDeclinedException e) {
            return new Rejected(e.getMessage());
        } catch (SocketTimeoutException e) {
            return new Unknown(key, "timeout");
        } catch (IOException e) {
            return new Unknown(key, e.getClass().getSimpleName());
        }
        // IllegalArgumentException là bug của mình: để nó đi lên
    }
}
```

```
ACC-1: mark order PAID (TX-1)
LOCKED-2: mark order PAYMENT_FAILED (ACCOUNT_LOCKED)
ACC-3: mark order PAYMENT_PENDING, schedule status query for order-ACC-3
ACC-4: bug, propagated: amount must be positive
```

Khi đọc response bị timeout, ví có thể **đã** trừ tiền. Coi là thất bại rồi cho khách thử lại với key mới là trừ hai lần; coi là thành công là giao hàng chưa thu tiền. Trạng thái đúng là "chưa biết": đơn ở `PAYMENT_PENDING`, truy vấn trạng thái với cùng idempotency key (khoá chống trùng: gửi lại cùng key thì cổng không trừ lần hai), hoặc chờ callback. Lỗi lập trình (`IllegalArgumentException`) không bị dịch thành kết quả nghiệp vụ, vì giấu nó là giấu bug.
::::

### Bài 2: Thêm một cổng thanh toán vào Abstract Factory

**Đề:** thêm cổng thứ ba ký bằng HMAC-SHA256, dùng tên tham số chữ ký khác. Cần sửa gì?

::::deep[Lời giải Bài 2]
Thêm một implementation `PaymentProvider` mới (ở demo chỉ là `new HmacProvider("otherpay", "HmacSHA256", secret)`; cổng có định dạng khác thì là một class riêng cài cả hai method). Code thanh toán không đổi vì chỉ nhận `PaymentProvider`. Kết hợp với registry ở mục 2.2 (key là mã cổng) để chọn provider theo đơn hàng. Secret lấy từ secret manager, không nằm trong code hay `application.yml` trong git.
::::

## Ghi nhớ

- [ ] `(int) amount * 26000` ép trước khi nhân; tiền dùng `BigDecimal` từ chuỗi.
- [ ] Adapter dịch kiểu, đơn vị, mã lỗi, exception; timeout là "chưa biết".
- [ ] Làm tròn theo `Currency`, đổi tiền một lần, lưu tỷ giá trên giao dịch.
- [ ] Simple factory, Factory Method, Abstract Factory: chọn, lớp con chọn, một họ.
- [ ] Ít loại dùng switch không `default`; nhiều loại dùng registry bean.
- [ ] Dependency luôn `private final`; đừng inject theo class cha.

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
