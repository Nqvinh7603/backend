---
title: "Adapter và Factory: tích hợp cổng thanh toán và chọn đúng implementation"
description: "Review một Adapter cho cổng thanh toán nhận VND (ép kiểu làm mất tiền lẻ, double cho tiền, tràn int) và viết lại với Money, sealed result và làm tròn theo tiền tệ. Sau đó phân biệt simple factory, Factory Method và Abstract Factory, registry bean trong Spring, và hai bẫy wiring: @RequiredArgsConstructor với field không final và inject theo class cha."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [adapter-pattern, abstract-factory, money-rounding, lombok, spring-dependency-injection]
---

> Cụm bài **Design pattern qua refactor**: [1. Strategy](/posts/design-pattern-qua-refactor) · [2. Template Method và composition](/posts/template-method-va-composition) · [3. Observer và Spring event](/posts/observer-pattern-va-spring-event) · **4. Adapter và Factory**

Hai pattern hay gặp nhất khi tích hợp với thế giới bên ngoài: **Adapter**, để nói chuyện với một SDK có interface khác mình mà không để chi tiết của nó lọt vào code nghiệp vụ, và **Factory**, để tạo hoặc chọn đúng implementation. Bài này review hai đoạn code mẫu của khoá học: một adapter cho cổng thanh toán nhận VND (có bốn lỗi trong một dòng), và một "factory" chọn service đặt phòng theo loại chỗ ở (bị gọi nhầm tên và không bao giờ được inject). Code viết lại chạy được với JDK 21; phần Lombok được kiểm tra bằng Lombok 1.18.42.

Đọc được độc lập. Phần Spring dựa vào [IoC và Dependency Injection](/posts/ioc-va-dependency-injection); luồng đặt phòng nhắc tới ở mục 2 được giải thích ở [bài 2: Template Method](/posts/template-method-va-composition).

## 1. Adapter: tích hợp cổng thanh toán nhận VND

### 1.1. v1 và v2 của repo

Tình huống: `OrderService` tính tiền bằng USD, còn cổng thanh toán bên thứ ba (một SDK không sửa được) nhận số tiền VND. Bản v1 gọi thẳng SDK với số USD, comment ghi "failed integration": khách mua 12 USD bị trừ 12 đồng. Bản v2 thêm một interface `PaymentGateway` (nhận USD) mà `OrderService` dùng, và một `PaymentAdapter` implement interface đó: đổi USD sang VND rồi gọi SDK. `OrderService` không biết SDK tồn tại. Đó đúng là Adapter: **chuyển interface của một class thành interface mà client mong đợi**, để hai bên không phải sửa.

Phần đổi tiền trong adapter của repo:

```java
private int convertToVND(double amount) {
    return (int) amount * 26000; // USD = 26000 VND
}
```

### 1.2. Review adapter: bốn lỗi trong một dòng

Chạy thử chính công thức đó:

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
Trong Java, ép kiểu có độ ưu tiên cao hơn phép nhân, nên `(int) amount * 26000` là `((int) amount) * 26000`: 12,99 USD thành 12 rồi mới nhân, khách trả thiếu 25.740đ; đơn 0,99 USD thành **0 đồng**. Viết `(int) (amount * 26000)` thì đỡ phần ưu tiên nhưng vẫn còn hai lỗi: `int` tràn ở khoảng 82.600 USD (99.999 USD ra số âm), và cắt phần thập phân thay vì làm tròn. Code chuyển đổi tiền phải có test với số lẻ, số nhỏ hơn 1 và số lớn.
:::

:::pitfall[double cho tiền: 19,99 × 26000 ra 519739,99999999994]{level=mid}
`double` lưu số nhị phân nên 19,99 không biểu diễn chính xác; nhân lên rồi ép kiểu (cắt) ra 519.739 thay vì 519.740. Sai một đồng mỗi giao dịch là lệch khi đối soát với cổng thanh toán. Tiền luôn dùng `BigDecimal` tạo từ **chuỗi** (`new BigDecimal("19.99")`, không phải `new BigDecimal(19.99)`) hoặc số nguyên theo đơn vị nhỏ nhất (cent, đồng), làm tròn tường minh bằng `setScale` với `RoundingMode` đã chốt.
:::

Ngoài phép tính: tỷ giá viết cứng (26.000) trong code; adapter tự `new` SDK và `OrderServiceV2` tự `new` adapter nên không thay được khi test; và adapter trả về nguyên chuỗi kết quả của SDK cho client, tức là chi tiết của bên thứ ba vẫn rò sang code của mình.

### 1.3. Adapter làm đúng

Adapter tốt không chỉ đổi tên method. Nó **dịch toàn bộ ngôn ngữ** của bên thứ ba sang ngôn ngữ của mình: kiểu dữ liệu, đơn vị, mã lỗi, exception.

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

Với tỷ giá giả 26.000,50 cho demo:

```
Paid[orderRef=ORD-1, charged=Money[amount=337746, currency=VND]]
Paid[orderRef=ORD-2, charged=Money[amount=519750, currency=VND]]
Declined[orderRef=ORD-3, reason=INSUFFICIENT_FUNDS]
Paid[orderRef=ORD-4, charged=Money[amount=150000, currency=VND]]
rejected: too many decimals for VND: 1.5
declined: INSUFFICIENT_FUNDS
```

Dòng cuối đến từ một `switch` trên `PaymentResult`. Vì interface là `sealed`, switch không cần `default` và compiler bắt phải xử lý đủ mọi kết quả: thêm `Pending` vào `permits` mà quên chỗ xử lý là lỗi biên dịch.

:::til[Currency.getDefaultFractionDigits cho biết tiền tệ có bao nhiêu chữ số lẻ]{level=junior}
`java.util.Currency` biết số chữ số thập phân chuẩn của từng mã ISO 4217: VND 0, JPY 0, USD 2, BHD (dinar Bahrain) 3. Dùng nó để kiểm tra input (`1.5 VND` là dữ liệu sai) và để làm tròn khi đổi tiền, thay vì viết cứng `setScale(2)` cho mọi loại tiền. Lưu ý cổng thanh toán có thể có quy ước riêng (một số cổng nhận số tiền nhân 100 kể cả với VND), và adapter là nơi giữ quy ước đó.
:::

:::tradeoff[Làm tròn khi đổi tiền: ai chịu phần lẻ]{level=senior}
- **HALF_UP**: quen thuộc với người dùng, thường dùng khi hiển thị và thu tiền khách. Lệch có hệ thống về phía làm tròn lên khi cộng nhiều dòng.
- **HALF_EVEN** (banker's rounding): trung bình không lệch khi cộng nhiều giá trị, hay dùng trong kế toán và báo cáo tổng.
- **DOWN/FLOOR**: không bao giờ thu quá số khách đồng ý trả, đổi lại doanh nghiệp chịu phần lẻ.
Quan trọng hơn chọn mode nào: chỉ đổi tiền **một lần**, lưu cả số tiền gốc, số tiền đã đổi, tỷ giá và thời điểm lấy tỷ giá trên giao dịch, để đối soát và hoàn tiền dùng đúng con số đã thu. Hoàn tiền tính lại theo tỷ giá hôm nay là nguồn lệch kinh điển.
:::

### 1.4. Adapter khác Facade, Decorator và anti-corruption layer thế nào

| Pattern | Interface đầu ra so với thứ được bọc | Mục đích |
| --- | --- | --- |
| Adapter | **khác**: đúng interface client cần | cho hai interface không khớp làm việc với nhau |
| Facade | **đơn giản hơn**: gộp nhiều lời gọi thành vài method | giấu sự phức tạp của một subsystem |
| Decorator | **giống hệt** | thêm hành vi (log, retry, cache) mà không đổi interface |
| Proxy | **giống hệt** | kiểm soát truy cập (lazy, bảo mật, remote, transaction của Spring) |
| Anti-corruption layer | một tập adapter + translator ở biên | giữ model của bounded context mình khỏi bị model bên ngoài "nhiễm" |

Hai cách cài Adapter: **object adapter** (giữ adaptee làm field, như ở trên) và **class adapter** (kế thừa adaptee và implement target). Java chỉ cho kế thừa một class, và kế thừa SDK là phụ thuộc vào cả những gì mình không dùng, nên gần như luôn chọn object adapter.

Bọc SDK bên thứ ba sau interface của mình là một trường hợp của quy tắc boundary trong clean code; bài [Clean code: xử lý lỗi, boundary và refactor](/posts/clean-code-loi-boundary-va-refactor) bàn thêm cách test boundary đó mà không mock quá tay và cách dịch exception của SDK ngay tại đó.

## 2. Factory: ba thứ khác nhau cùng mang tên factory

Từ "factory" bị dùng cho ít nhất ba thứ. [Bài 2](/posts/template-method-va-composition) đã cho thấy chuyện gọi nhầm tên: `BookingFactory` của luồng đặt phòng v2 có comment "Abstract Factory", nhưng thứ nó làm là chọn một trong ba service có sẵn theo loại chỗ ở.

### 2.1. Simple factory: một hàm chọn implementation

```java
static BookingHandler simpleFactory(ListingType type, BookingHandler apartment, BookingHandler villa, BookingHandler base) {
    return switch (type) {             // không có default: thêm hằng mới thì vỡ build ở đây
        case APARTMENT -> apartment;
        case VILLA -> villa;
        case HOMESTAY -> base;
    };
}
```

Không phải pattern trong sách của GoF, nhưng là thứ hay gặp nhất. Đủ tốt khi số loại ít và nằm cùng module.

:::pitfall[Nhánh default trong switch theo enum che mất loại mới]{level=mid}
`BookingFactory` trong code mẫu viết `case APARTMENT -> ...; case VILLA -> ...; default -> baseBookingService;`. Khi ai đó thêm `RESORT` vào enum, code vẫn biên dịch và resort đi theo luồng mặc định, không ai được nhắc. Bỏ `default` đi: với **switch expression** trên enum (Java 14+), compiler bắt phải phủ hết các hằng, nên thêm `RESORT` mà quên factory là lỗi biên dịch: `the switch expression does not cover all possible input values`. Chỉ dùng `default` khi "mọi loại khác đi luồng chung" là quyết định nghiệp vụ có chủ ý, và ghi rõ điều đó.
:::

### 2.2. Registry: simple factory mà Spring lắp giúp

Khi mỗi implementation là một bean, cách gọn hơn là để mỗi bean tự nói nó phục vụ loại nào, inject cả danh sách, rồi dựng bảng tra:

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
- **switch expression trên enum**: mọi lựa chọn đọc được ở một chỗ; compiler bắt phủ đủ các hằng. Nhưng factory phải biết (và inject) mọi implementation, và thêm loại là sửa factory.
- **Registry dựng từ `List<Handler>`**: thêm loại là thêm một bean, factory không đổi; kiểm tra trùng và thiếu ngay trong constructor nên sai cấu hình là lỗi khởi động. Nhưng muốn biết loại X do ai xử lý phải tìm class có `type()` trả về X.
Dưới năm loại và ít đổi: switch. Nhiều loại, nhiều team, hoặc implementation nằm ở module khác: registry.
:::

### 2.3. Factory Method: lớp con quyết định tạo object nào

Factory Method (GoF) là một method trừu tượng trả về object, để **lớp con** quyết định class cụ thể; phần còn lại của lớp cha dùng object đó mà không biết nó là gì:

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

Để ý: đây là Template Method mà một bước của nó là "tạo object". Hai pattern thường đi cùng nhau.

### 2.4. Abstract Factory: một họ object phải khớp nhau

Abstract Factory tạo **nhiều loại object liên quan** sao cho chúng luôn cùng một "họ". Ví dụ thật: tích hợp nhiều cổng thanh toán. Mỗi cổng cần một bộ dựng URL thanh toán (ký bằng secret) và một bộ xác minh callback (kiểm chữ ký bằng **cùng** thuật toán và secret). Dùng bộ dựng URL của cổng A với bộ xác minh của cổng B là bug, và Abstract Factory làm cho việc trộn đó không xảy ra được:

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

`MessageDigest.isEqual` so sánh hết các byte bất kể khác ở đâu, để kẻ tấn công không đo thời gian phản hồi mà đoán dần chữ ký (timing attack); `String.equals` dừng ở byte khác đầu tiên.

| | Simple factory | Factory Method | Abstract Factory |
| --- | --- | --- | --- |
| Hình dạng | một hàm/class có `switch` hoặc bảng tra | một method trừu tượng, lớp con cài | một interface có nhiều method tạo |
| Tạo ra | một object trong nhiều loại | một object, loại do lớp con chọn | một **họ** object phải khớp nhau |
| Cơ chế | điều kiện hoặc tra bảng | kế thừa | composition (truyền factory vào) |
| Ví dụ | chọn booking service theo loại chỗ ở | `ReceiptSender` email/SMS | cổng thanh toán: URL builder + verifier |

:::pitfall[Gọi simple factory là Abstract Factory làm người đọc đi tìm một họ object không tồn tại]{level=mid}
Tên pattern là một phần của tài liệu: người đọc thấy "Abstract Factory" sẽ tìm interface có nhiều method tạo và các họ implementation, rồi mất thời gian tự hỏi mình hiểu sai chỗ nào. `BookingFactory` của repo chỉ chọn một trong các bean có sẵn, nên là simple factory hay selector; tên rõ hơn là `BookingServiceSelector` hoặc `BookingHandlerRegistry`. Nó cũng không "tạo" gì: Spring đã tạo các bean, factory chỉ chọn.
:::

### 2.5. Spring đã là factory, và bẫy @RequiredArgsConstructor

IoC container là một factory lớn: nó tạo object (bean), quyết định tạo bao nhiêu (scope) và lắp dependency. Code của mình thường không cần factory tạo object; nó cần **chọn** trong các bean (registry) hoặc tạo object theo dữ liệu runtime (dùng `ObjectProvider<T>` hay một factory bean nhận tham số).

Chính vì container lo việc lắp ráp, lỗi lắp ráp rất khó thấy khi đọc code. Luồng đặt phòng v2 có đúng lỗi đó ở ba class: `BookingV2Controller`, `BookingFactory` và `BaseBookingService` đều có `@RequiredArgsConstructor`, nhưng các field dependency (hoặc phần lớn) **không `final`**:

```java
@Service
@RequiredArgsConstructor
public class BookingFactory {   // Abstract Factory
    private final VillaBookingService villaBookingService;
    private HomestayService homestayService;
    private BaseBookingService baseBookingService;
    private ApartmentBookingService apartmentBookingService;
```

Mình viết hai class rút gọn cùng kiểu khai báo (một class có một field `final` và một field thường, một class không có field `final` nào), biên dịch với Lombok 1.18.42 rồi in constructor được sinh ra bằng reflection:

```
BookingFactory constructor params: [class Probe$PricingService]
BaseBookingService constructor params: []
```

Lombok chỉ đưa field `final` (và field `@NonNull` chưa khởi tạo) vào constructor. Field thường không được inject, giữ giá trị `null`, và lỗi chỉ lộ ra khi gọi method:

```
NPE: Cannot invoke "FactoryDemo$PricingService.price(long)" because "this.pricingService" is null
```

:::pitfall[@RequiredArgsConstructor chỉ inject field final]{level=mid}
`@RequiredArgsConstructor` sinh constructor nhận các field `final` (và `@NonNull` chưa gán). Quên `final` ở một field thì field đó không có trong constructor, Spring không inject, app vẫn khởi động bình thường, và `NullPointerException` xuất hiện ở request đầu tiên đi qua nhánh dùng field đó. Phòng: luôn khai báo dependency là `private final`; bật cảnh báo của IDE hoặc một rule ArchUnit "field trong `@Service` phải final"; có ít nhất một test khởi động context (`@SpringBootTest` hay test slice) gọi qua mỗi endpoint chính.
:::

Còn một bẫy nữa trong cùng factory đó, sẽ lộ ra ngay sau khi sửa `final`: factory inject `BaseBookingService` theo **kiểu**, mà `ApartmentBookingService` và `VillaBookingService` đều là lớp con của nó và đều là bean. Có ba bean khớp kiểu `BaseBookingService`.

:::pitfall[Inject theo class cha khi các lớp con cũng là bean thì phải dựa vào tên tham số]{level=senior}
Khi có nhiều bean khớp kiểu, Spring thử dùng `@Primary`, `@Qualifier`, rồi so **tên tham số** constructor với tên bean (`baseBookingService`). Cách cuối chỉ hoạt động nếu class được biên dịch với cờ `-parameters`: Spring Framework 6.1 đã bỏ cơ chế đọc tên từ debug info, và plugin Maven/Gradle của Spring Boot bật cờ này giúp bạn, nhưng một module build theo cách khác sẽ gặp `NoUniqueBeanDefinitionException`. Đừng để wiring phụ thuộc tên biến: inject theo interface vào một registry (mục 2.2), hoặc ghi `@Qualifier` tường minh.
:::

### 2.6. Ba khái niệm hay bị lẫn: Dependency Inversion, IoC, DI

Khoá học giải thích ba khái niệm này bằng hai hình ảnh, mình kể lại:

- **Dependency Inversion** (chữ D trong SOLID): ông chủ muốn ăn pizza. Không có đảo ngược, ông chủ phụ thuộc trực tiếp vào từng loại pizza cụ thể (pizza thịt, pizza chay, pizza phô mai). Có đảo ngược, ông chủ chỉ phụ thuộc vào "nhân viên làm pizza" (một interface), và các loại pizza cụ thể implement interface đó. Trong code: service phụ thuộc `PaymentGateway`, không phụ thuộc `LocalPayClient`. Adapter ở mục 1 tồn tại chính là để giữ được hướng phụ thuộc này.
- **Inversion of Control**: luồng điều khiển bị đảo. Bình thường code của mình gọi thư viện; với framework, framework khởi động ứng dụng và gọi code của mình ("đừng gọi chúng tôi, chúng tôi sẽ gọi bạn"). Template Method ở [bài 2](/posts/template-method-va-composition) là IoC ở mức một class; Spring là IoC ở mức cả ứng dụng.
- **Dependency Injection**: tự lắp một chiếc xe đạp là đi mua từng linh kiện ở từng cửa hàng rồi tự ráp, rất cực. Với DI, bạn đăng ký với một nhà máy (IoC container) loại xe mình muốn, nhà máy ráp xong (bean) và giao tận tay. DI là một cách cụ thể để thực hiện IoC cho việc tạo và lắp dependency.

Áp Dependency Inversion cho cả codebase thì thành kiến trúc hexagonal hay clean: interface `PaymentGateway` nằm ở lõi nghiệp vụ, adapter VNPay nằm ở rìa và phụ thuộc hướng vào trong; xem [Kiến trúc codebase: layered, hexagonal, clean](/posts/kien-truc-layered-hexagonal-clean).

Chi tiết về container, scope và các kiểu injection nằm ở bài [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

## Bài tập

### Bài 1: Adapter cho SDK ném exception, và timeout không phải là thất bại

Đề: một SDK ví điện tử có method `debit(account, amount, idempotencyKey)` trả về mã giao dịch, ném `WalletDeclinedException` khi bị từ chối và `IOException` (kể cả `SocketTimeoutException`) khi lỗi mạng. Viết adapter về một port của mình với kết quả tường minh, và xử lý đúng trường hợp timeout.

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

Giải thích: khi đọc response bị timeout, request có thể **đã** trừ tiền ở phía ví. Coi timeout là thất bại rồi cho khách thử lại với key mới là trừ tiền hai lần; coi là thành công là giao hàng chưa thu tiền. Trạng thái đúng là "chưa biết": lưu đơn ở `PAYMENT_PENDING`, gọi API truy vấn trạng thái với cùng idempotency key, hoặc chờ callback. Lỗi lập trình (`IllegalArgumentException`) không bị dịch thành kết quả nghiệp vụ, vì giấu nó đi là giấu bug.

### Bài 2: Thêm một cổng thanh toán vào Abstract Factory

Đề: thêm cổng thứ ba ký bằng HMAC-SHA256 và dùng tên tham số chữ ký khác. Cần sửa gì?

Lời giải: thêm một implementation `PaymentProvider` mới (ở demo chỉ là `new HmacProvider("otherpay", "HmacSHA256", secret)`; với cổng có định dạng khác thì là một class riêng cài cả hai method). Code thanh toán không đổi vì nó chỉ nhận một `PaymentProvider`. Kết hợp với registry ở mục 2.2 (key là mã cổng) để chọn provider theo đơn hàng. Secret lấy từ secret manager, không nằm trong code hay `application.yml` trong git.

## Câu hỏi phỏng vấn

### Junior

:::interview[Adapter pattern là gì? Cho ví dụ.]{level=junior}
Adapter bọc một class có interface không khớp (thường là SDK bên thứ ba) để nó trông như interface mà code của mình cần. Ví dụ: service dùng interface `PaymentGateway` nhận `Money`, còn SDK nhận số nguyên VND và trả mã chuỗi; adapter đổi đơn vị, gọi SDK và dịch mã lỗi thành kết quả của mình.
:::

:::interview[Factory Method khác Abstract Factory thế nào?]{level=junior}
Factory Method là một method (thường trừu tượng) tạo **một** object, lớp con quyết định loại cụ thể. Abstract Factory là một interface có **nhiều** method tạo các object liên quan, mỗi implementation tạo ra một họ object khớp nhau. Còn simple factory chỉ là một hàm `switch` chọn implementation, không phải pattern của GoF.
:::

### Mid

:::interview[Vì sao không dùng double cho tiền? Dùng gì thay?]{level=mid}
`double` là số nhị phân nên nhiều số thập phân như 19,99 không biểu diễn chính xác; nhân và cắt ra kết quả lệch (519.739 thay vì 519.740). Dùng `BigDecimal` tạo từ chuỗi, hoặc `long` theo đơn vị nhỏ nhất, làm tròn tường minh với `RoundingMode` đã thống nhất và đúng số chữ số của tiền tệ.
:::

:::interview[@RequiredArgsConstructor có field không final thì chuyện gì xảy ra?]{level=mid}
Field đó không có trong constructor Lombok sinh ra, nên Spring không inject và nó giữ `null`. App vẫn khởi động, NPE chỉ xuất hiện khi code dùng field đó chạy. Phòng bằng cách luôn dùng `private final` cho dependency, rule tĩnh (IDE, ArchUnit) và test khởi động context gọi qua các luồng chính.
:::

:::interview[Factory chọn implementation bằng switch có nhánh default. Bạn review thế nào?]{level=mid}
Nhánh `default` làm loại mới thêm vào enum lặng lẽ đi theo luồng mặc định. Đề nghị bỏ `default` để switch expression bắt buộc phủ hết hằng (thêm loại mà quên factory là lỗi biên dịch), hoặc chuyển sang registry dựng từ `List<Handler>` có kiểm tra thiếu và trùng lúc khởi động. Chỉ giữ `default` nếu "mọi loại khác đi luồng chung" là quyết định nghiệp vụ có ghi rõ.
:::

### Senior

:::interview[Gọi cổng thanh toán bị timeout. Adapter nên trả về gì?]{level=senior}
Một trạng thái "chưa biết" tường minh, không phải thất bại. Tiền có thể đã bị trừ; coi là thất bại rồi cho thử lại với key mới là trừ hai lần. Đơn ở trạng thái chờ, hệ thống truy vấn trạng thái giao dịch bằng cùng idempotency key, nhận callback (IPN), và có job đối soát cho các đơn chờ quá lâu.
:::

:::interview[Adapter, Facade, Decorator và anti-corruption layer khác nhau thế nào?]{level=senior}
Adapter đổi interface sang thứ client cần. Facade đưa ra interface đơn giản hơn cho một subsystem phức tạp. Decorator giữ nguyên interface và thêm hành vi (retry, log, cache). Anti-corruption layer là một lớp ở biên bounded context, gồm adapter và translator, để model của bên ngoài (mã lỗi, khái niệm, đơn vị) không lọt vào domain của mình.
:::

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

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
