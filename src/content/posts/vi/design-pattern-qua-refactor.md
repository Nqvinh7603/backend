---
title: "Design pattern qua refactor: Strategy"
description: "Học Strategy bằng cách refactor một bộ đồng bộ dữ liệu đầy if/else: smell ban đầu, từng bước tách interface, strategy bằng lambda và functional interface, chọn strategy trong Spring bằng registry, và các bẫy về state, thread-safety và làm tròn tiền."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [strategy-pattern, open-closed-principle, functional-interface, refactoring]
---

> Cụm bài **Design pattern qua refactor**: **1. Strategy** · [2. Template Method và composition](/posts/template-method-va-composition) · [3. Observer và Spring event](/posts/observer-pattern-va-spring-event) · [4. Adapter và Factory](/posts/adapter-va-factory-pattern)

Học design pattern bằng cách đọc định nghĩa và sơ đồ UML thường để lại một ấn tượng sai: pattern là thứ mình chủ động "áp vào" code. Trong thực tế, pattern xuất hiện **sau** một smell cụ thể: một khối `if/else` cứ dài ra, một method phải sửa mỗi lần thêm loại sản phẩm, một class biết quá nhiều về class khác. Pattern là tên gọi của một cách sửa đã được nhiều người dùng, để cả team nói với nhau ngắn gọn ("chỗ này tách thành strategy đi").

Cụm bài này đi theo cách đó: mỗi pattern bắt đầu từ code v0 có vấn đề, refactor từng bước, rồi ghi lại cái được và cái phải trả. Ví dụ lấy từ code mẫu của khoá học (một bộ đồng bộ dữ liệu cho app mobile, luồng đặt phòng của một dự án kiểu Airbnb viết bằng Spring Boot 3, một adapter cho cổng thanh toán), mình viết lại bằng code riêng chạy được với JDK 21. Bài đầu tiên là Strategy, pattern đơn giản nhất và là nền cho ba bài sau.

Nên đọc trước: [Abstract class và interface](/posts/abstract-class-va-interface) và [IoC và Dependency Injection](/posts/ioc-va-dependency-injection), vì phần Spring dựa vào constructor injection.

## 1. Cách đọc một pattern trong cụm bài này

Mỗi pattern được trình bày theo bốn câu hỏi:

1. **Smell là gì?** Dấu hiệu nào trong code v0 cho thấy có vấn đề.
2. **Refactor thế nào?** Từng bước, mỗi bước code vẫn chạy.
3. **Được gì?** Thường là: thêm biến thể mới không cần sửa code cũ (Open/Closed Principle), test từng phần riêng được.
4. **Mất gì?** Thêm class, thêm tầng gián tiếp, logic bị rải ra nhiều file. Pattern nào cũng có giá.

| Smell | Pattern hay dùng để sửa | Bài |
| --- | --- | --- |
| `if/else` hay `switch` theo "chế độ" lặp lại ở nhiều method | Strategy | bài này |
| Nhiều luồng giống nhau về thứ tự bước, khác nhau ở vài bước | Template Method, hoặc composition | [bài 2](/posts/template-method-va-composition) |
| Một class phải gọi trực tiếp tất cả những class quan tâm đến thay đổi của nó | Observer | [bài 3](/posts/observer-pattern-va-spring-event) |
| Interface của thư viện ngoài không khớp với interface mình cần | Adapter | [bài 4](/posts/adapter-va-factory-pattern) |
| Code tạo object rải rác, `new` cụ thể ở khắp nơi | Factory | [bài 4](/posts/adapter-va-factory-pattern) |

:::pitfall[Áp pattern khi chưa có smell là over-engineering]{level=mid}
Một interface với đúng một implementation, một factory chỉ trả về một loại, một strategy chỉ có hai nhánh không bao giờ đổi: mỗi thứ thêm một file và một tầng gián tiếp mà không mua được gì. Quy tắc thực tế: chờ đến lần thứ hai hoặc thứ ba cùng một kiểu thay đổi (rule of three) rồi mới tách. Khi review, câu hỏi đúng là "biến thể thứ ba sẽ đến từ đâu, khi nào?", không phải "có đúng pattern không?".
:::

## 2. Strategy: bộ đồng bộ dữ liệu online/offline

### 2.1. v0: một cờ boolean, nhánh ở khắp nơi

Bài toán: app mobile đồng bộ dữ liệu người dùng định kỳ. Có mạng thì đẩy lên cloud, mất mạng thì lưu tạm trên máy. Code v0 trong repo mẫu là một class giữ cờ `isOnline` và mỗi method đều rẽ nhánh theo cờ đó. Chính tác giả đã ghi bốn nhược điểm ngay trong comment, mình tóm lại:

- Mỗi lần gọi đều phải kiểm tra lại trạng thái mạng.
- Logic nghiệp vụ dính chặt vào chế độ mạng.
- `if/else` ngày càng phức tạp (đồng bộ, retry, xử lý xung đột, báo tiến độ... đều rẽ nhánh).
- Thêm chế độ mới (ví dụ "chỉ đồng bộ qua Wi-Fi") phải sửa class đang chạy, vi phạm Open/Closed.

```java
static class DataSyncManagerV0 {
    private boolean online;
    DataSyncManagerV0(boolean online) { this.online = online; }
    void setOnline(boolean online) { this.online = online; }

    void sync(String data) {
        if (online) {
            System.out.println("v0 upload to cloud: " + data);
        } else {
            System.out.println("v0 save locally: " + data);
        }
        // ...và cùng cái if (online) đó lặp lại trong retry(), conflict(), progress()...
    }
}
```

Smell ở đây không phải là "có `if`". Smell là **cùng một câu hỏi** (`online?`) được hỏi lại ở nhiều nơi, và mỗi chế độ là một khối hành vi đủ lớn để sống riêng.

### 2.2. Refactor: phần thay đổi thành một interface

Strategy tách "cách làm" ra thành một interface, mỗi cách là một class, và object dùng nó (context) chỉ giữ một tham chiếu:

```java
interface SyncStrategy {
    void sync(String data);
}

static final class CloudSync implements SyncStrategy {
    public void sync(String data) { System.out.println("upload to cloud: " + data); }
}

static final class LocalSync implements SyncStrategy {
    private final List<String> pending = new java.util.ArrayList<>();
    public void sync(String data) {
        pending.add(data);
        System.out.println("queued locally (" + pending.size() + " pending): " + data);
    }
}

static final class DataSyncManager {
    private volatile SyncStrategy strategy;            // có thể bị thread khác đổi lúc chạy
    DataSyncManager(SyncStrategy initial) { this.strategy = initial; }
    void use(SyncStrategy next) { this.strategy = next; }
    void sync(String data) { strategy.sync(data); }   // không còn if/else
}
```

```java
var manager = new DataSyncManager(new CloudSync());
manager.sync("prefs");
manager.use(new LocalSync());
manager.sync("images");
manager.use(data -> System.out.println("dry-run, would sync: " + data)); // lambda cũng là strategy
manager.sync("logs");
```

```
upload to cloud: prefs
queued locally (1 pending): images
dry-run, would sync: logs
```

Được: `DataSyncManager` không biết có bao nhiêu chế độ; thêm "Wi-Fi only" là thêm một class; mỗi strategy test riêng được. Mất: thêm ba type, và người đọc phải nhảy file để biết "sync" thật sự làm gì.

### 2.3. Strategy chỉ dời chỗ rẽ nhánh, không xoá nó

Trong repo mẫu, sau khi refactor, `main` của app vẫn phải tự kiểm tra mạng rồi gọi `setSyncStrategy`, và đoạn kiểm tra đó lặp lại mỗi lần trạng thái đổi. Quyết định "dùng strategy nào" vẫn phải xảy ra **ở đâu đó**. Có ba chỗ hợp lý:

:::tradeoff[Chọn strategy lúc khởi động, theo request hay theo trạng thái]{level=mid}
- **Lúc khởi động, từ cấu hình**: Spring chọn bean theo property (`@ConditionalOnProperty`) hay profile. Đơn giản nhất, không tốn gì lúc chạy, nhưng đổi cách làm phải deploy hoặc restart.
- **Theo dữ liệu của request**: một registry tra theo key (loại chỗ ở, hãng vận chuyển, mã ưu đãi), xem mục 2.5 bên dưới và [bài 4](/posts/adapter-va-factory-pattern). Linh hoạt từng request, đổi lại phải xử lý key không tồn tại và kiểm tra cấu hình đủ lúc khởi động.
- **Khi trạng thái hệ thống thay đổi** (mạng, feature flag): object nắm trạng thái thông báo cho những ai quan tâm, tức Observer; repo mẫu đi tiếp đúng hướng này ở [bài 3](/posts/observer-pattern-va-spring-event). Phản ứng ngay, nhưng phải lo thread-safety khi strategy bị đổi giữa chừng.
Điều cần tránh: để quyết định lặp lại ở nhiều nơi gọi, vì khi đó smell cũ chỉ đổi chỗ.
:::

:::tradeoff[Strategy, if/else hay enum có method]{level=mid}
- **`if/else` hoặc `switch`**: tốt khi chỉ có hai, ba nhánh ngắn, ít đổi và chỉ xuất hiện ở một chỗ. Đọc một chỗ là hiểu hết.
- **Enum có abstract method** (mỗi hằng tự cài hành vi): tốt khi tập biến thể **đóng** và nằm trong cùng module, ví dụ các trạng thái đơn hàng. Compiler bắt bạn cài đủ cho mọi hằng.
- **Strategy (interface + class)**: tốt khi biến thể **mở** (module khác, plugin, cấu hình thêm), mỗi biến thể có dependency riêng (gọi API, đọc DB), cần đổi lúc chạy, hoặc cần mock khi test.
Cái giá của Strategy là tầng gián tiếp: không nên trả giá đó cho hai nhánh không bao giờ thay đổi.
:::

:::pitfall[Strategy có state không thể là singleton dùng chung]{level=mid}
`LocalSync` ở trên giữ danh sách `pending`. Nếu nó là một Spring bean (mặc định singleton) dùng cho mọi user, dữ liệu của các user trộn vào nhau, và `ArrayList` bị nhiều thread ghi cùng lúc. Strategy dùng chung nên **không có state** (chỉ nhận dữ liệu qua tham số); nếu bắt buộc có state, tạo instance riêng mỗi lần dùng (factory, hoặc scope prototype) và đảm bảo thread-safety. Field giữ strategy trong context cũng cần `volatile` (hoặc đồng bộ) nếu thread khác có thể đổi nó.
:::

### 2.4. Strategy trong Java hiện đại: functional interface và lambda

Khi strategy chỉ có một method, nó là một functional interface, và lambda là một strategy. Ví dụ tính giảm giá cho booking (repo mẫu có `DiscountService` giảm 5% cho kỳ nghỉ từ 3 đêm):

```java
@FunctionalInterface
interface DiscountPolicy {
    /** Trả về số tiền giảm, luôn không âm. */
    BigDecimal discount(BigDecimal subtotal, int nights);

    DiscountPolicy NONE = (subtotal, nights) -> BigDecimal.ZERO;

    static DiscountPolicy longStay(int minNights, String rate) {
        BigDecimal r = new BigDecimal(rate);
        return (subtotal, nights) -> nights >= minNights ? subtotal.multiply(r) : BigDecimal.ZERO;
    }

    /** Các ưu đãi không cộng dồn: khách được mức tốt nhất. */
    static DiscountPolicy bestOf(List<DiscountPolicy> policies) {
        return (subtotal, nights) -> policies.stream()
                .map(p -> p.discount(subtotal, nights))
                .max(BigDecimal::compareTo)
                .orElse(BigDecimal.ZERO);
    }
}

record Price(BigDecimal subtotal, BigDecimal discount, BigDecimal total) {}

static Price price(List<BigDecimal> nightly, DiscountPolicy policy) {
    BigDecimal subtotal = nightly.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal discount = policy.discount(subtotal, nightly.size()).setScale(2, RoundingMode.HALF_EVEN);
    return new Price(subtotal, discount, subtotal.subtract(discount));
}
```

```java
var nightly = List.of(new BigDecimal("33.33"), new BigDecimal("33.33"), new BigDecimal("33.34"));
System.out.println(price(nightly, DiscountPolicy.NONE));
System.out.println(price(nightly, DiscountPolicy.longStay(3, "0.05")));
var best = DiscountPolicy.bestOf(List.of(DiscountPolicy.longStay(3, "0.05"), DiscountPolicy.longStay(7, "0.12")));
System.out.println(price(nightly, best));

BigDecimal raw = new BigDecimal("100.00").multiply(BigDecimal.valueOf(-0.05));
System.out.println("raw negative discount = " + raw + " (scale " + raw.scale() + ")");
```

```
Price[subtotal=100.00, discount=0.00, total=100.00]
Price[subtotal=100.00, discount=5.00, total=95.00]
Price[subtotal=100.00, discount=5.00, total=95.00]
raw negative discount = -5.0000 (scale 4)
```

`bestOf` là một **composite strategy**: một strategy được ghép từ các strategy khác. Đây là điểm mạnh của việc dùng interface hàm: kết hợp hành vi bằng code bình thường, không cần thêm class hierarchy.

:::pitfall[Số tiền giảm âm và không làm tròn là hai quy ước ngầm dễ gây bug]{level=mid}
Code gốc trả về tiền giảm dưới dạng **số âm** (`subtotal × -0.05`) rồi tính `total = subtotal + discount`. Ai đọc lướt sẽ viết `subtotal - discount` và tính ra giá **cao hơn** giá gốc. Thêm nữa, nhân `BigDecimal` không làm tròn: `100.00 × -0.05` cho `-5.0000` (scale 4), và với giá lẻ thì ra nhiều chữ số hơn đơn vị tiền tệ cho phép. Sửa: quy ước tiền giảm luôn **không âm**, ghi trong Javadoc; làm tròn **một lần**, ở một chỗ, theo số chữ số của tiền tệ (`Currency.getDefaultFractionDigits()`), với `RoundingMode` được nghiệp vụ chốt.
:::

### 2.5. Strategy trong Spring

Spring làm phần "đăng ký" giúp mình: mọi bean cùng implement một interface có thể được inject thành `List` hoặc `Map<String, T>` (key là tên bean). Đoạn dưới đây là dạng code thường gặp (cần Spring nên mình không chạy trong bài):

```java
public interface DiscountPolicy {
    String code();                                   // "LONG_STAY", "EARLY_BIRD"...
    BigDecimal discount(BigDecimal subtotal, int nights);
}

@Service
public class PricingService {
    private final Map<String, DiscountPolicy> policies;

    public PricingService(List<DiscountPolicy> all) {             // Spring inject mọi bean DiscountPolicy
        this.policies = all.stream().collect(Collectors.toUnmodifiableMap(DiscountPolicy::code, p -> p));
        // toUnmodifiableMap ném IllegalStateException nếu hai bean trùng code: lỗi lúc khởi động, không phải lúc chạy
    }

    public BigDecimal discountFor(String code, BigDecimal subtotal, int nights) {
        var policy = policies.get(code);
        if (policy == null) throw new IllegalArgumentException("unknown discount " + code);
        return policy.discount(subtotal, nights);
    }
}
```

:::til[Collectors.toMap và toUnmodifiableMap ném lỗi khi trùng key]{level=mid}
Dựng registry bằng `Collectors.toMap(keyFn, valueFn)` hay `toUnmodifiableMap` mà hai phần tử có cùng key thì nhận `IllegalStateException: Duplicate key ...`, thay vì phần tử sau âm thầm ghi đè như `HashMap.put`. Với registry strategy, đó đúng là hành vi mong muốn: hai bean khai báo cùng một mã là lỗi cấu hình, nên lộ ra lúc khởi động. Chỉ truyền thêm hàm gộp `(a, b) -> ...` khi trùng key là chuyện bình thường.
:::

Hai lựa chọn khác: `@Qualifier("longStay")` khi chỗ dùng cố định một strategy, và `@ConditionalOnProperty` khi strategy được chọn bằng cấu hình cho cả ứng dụng (ví dụ `storage.mode=s3|local`).

## Bài tập

### Bài 1: Refactor phí vận chuyển sang Strategy

Đề (diễn đạt lại): một method tính phí ship bằng `if/else` cho ba hãng: hãng nhanh tính 30.000đ cộng 8.000đ mỗi kg; hãng tiết kiệm tính 15.000đ cộng 500đ mỗi km và miễn phí cho đơn từ 500.000đ; tự đến lấy thì miễn phí. Tách thành Strategy, chọn theo hãng, sao cho thêm hãng mới không phải sửa code cũ và thiếu cấu hình bị phát hiện lúc khởi động. Kết quả phải giống hệt code cũ.

```java
interface FeeStrategy {
    Carrier carrier();
    BigDecimal fee(Parcel p);
}

static final class ExpressFee implements FeeStrategy {
    public Carrier carrier() { return Carrier.EXPRESS; }
    public BigDecimal fee(Parcel p) { return new BigDecimal("30000").add(p.weightKg().multiply(new BigDecimal("8000"))); }
}

static final class EconomyFee implements FeeStrategy {
    private static final BigDecimal FREE_FROM = new BigDecimal("500000");
    public Carrier carrier() { return Carrier.ECONOMY; }
    public BigDecimal fee(Parcel p) {
        if (p.orderValue().compareTo(FREE_FROM) >= 0) return BigDecimal.ZERO;
        return new BigDecimal("15000").add(BigDecimal.valueOf(p.distanceKm()).multiply(new BigDecimal("500")));
    }
}

static final class PickupFee implements FeeStrategy {
    public Carrier carrier() { return Carrier.PICKUP; }
    public BigDecimal fee(Parcel p) { return BigDecimal.ZERO; }
}

static final class ShippingCalculator {
    private final Map<Carrier, FeeStrategy> strategies = new EnumMap<>(Carrier.class);

    ShippingCalculator(List<FeeStrategy> all) {                 // trong Spring: inject List<FeeStrategy>
        all.forEach(s -> {
            if (strategies.put(s.carrier(), s) != null) throw new IllegalStateException("duplicate " + s.carrier());
        });
        for (Carrier c : Carrier.values())
            if (!strategies.containsKey(c)) throw new IllegalStateException("missing " + c);
    }

    BigDecimal fee(Carrier c, Parcel p) {
        return strategies.get(c).fee(p).setScale(0, RoundingMode.HALF_UP);   // VND: đồng chẵn
    }
}
```

Chạy so sánh với hàm cũ trên hai kiện hàng (1,25 kg/12 km/đơn 200.000đ và 3 kg/40 km/đơn 650.000đ), không có dòng `MISMATCH` nào:

```
EXPRESS  1.25kg/12km -> 40000
ECONOMY  1.25kg/12km -> 21000
PICKUP   1.25kg/12km -> 0
EXPRESS  3kg/40km -> 54000
ECONOMY  3kg/40km -> 0
PICKUP   3kg/40km -> 0
```

Giải thích: mỗi strategy tự khai báo nó phục vụ hãng nào (`carrier()`), nên registry không cần biết danh sách hãng. Kiểm tra trùng và thiếu trong constructor biến lỗi cấu hình thành lỗi khởi động. Senior sẽ làm thêm: viết test so sánh code cũ và mới trên nhiều input ngẫu nhiên trước khi xoá code cũ (characterization test), và đưa các con số (30.000, 8.000...) vào cấu hình có version nếu nghiệp vụ hay đổi giá.

## Câu hỏi phỏng vấn

### Junior

:::interview[Strategy pattern là gì? Cho một ví dụ trong backend.]{level=junior}
Strategy tách một hành vi có nhiều cách làm ra thành một interface, mỗi cách là một implementation, và object dùng nó chỉ giữ tham chiếu tới interface. Ví dụ: tính giảm giá (dài ngày, đặt sớm, mã voucher), tính phí ship theo hãng, chọn cách lưu file (S3 hay ổ đĩa local). Thêm cách mới là thêm một class, không sửa code đang dùng.
:::

:::interview[Open/Closed Principle nghĩa là gì?]{level=junior}
Code nên "mở để mở rộng, đóng để sửa đổi": thêm hành vi mới bằng cách thêm code (class mới, bean mới) thay vì sửa code đang chạy ổn. Strategy và Template Method là hai cách hay dùng để đạt điều này. Không cần áp tuyệt đối: chỉ cần ở những chỗ thật sự hay thay đổi.
:::

### Mid

:::interview[Trong Spring, bạn chọn strategy theo dữ liệu của request thế nào?]{level=mid}
Mỗi strategy là một bean tự khai báo key của nó (ví dụ `type()`); service nhận `List<Strategy>` qua constructor và dựng một `Map` hoặc `EnumMap` từ key tới bean, kiểm tra trùng và thiếu ngay trong constructor. Lúc chạy chỉ cần `map.get(key)`. Cách này tránh `switch` phải sửa mỗi lần thêm loại, và lỗi cấu hình hiện ra lúc khởi động.
:::

:::interview[Strategy có state thì có vấn đề gì khi là Spring bean?]{level=mid}
Bean mặc định là singleton, dùng chung cho mọi request và mọi thread. Strategy giữ state (danh sách, bộ đếm) sẽ trộn dữ liệu giữa các request và gặp race condition. Strategy nên stateless; nếu cần state theo từng lần dùng, tạo instance mới (factory hoặc scope prototype) hoặc truyền state qua tham số.
:::

:::interview[Khi nào dùng enum có method thay cho Strategy?]{level=mid}
Khi tập biến thể đóng, nằm cùng module và không có dependency riêng, ví dụ các trạng thái đơn hàng hay loại phí cố định. Mỗi hằng enum cài method của nó và compiler bắt cài đủ. Khi biến thể cần inject bean (repository, client), cần thêm từ module khác hoặc đổi lúc chạy, chuyển sang interface và các bean Strategy.
:::

### Senior

:::interview[Refactor một method 300 dòng đầy if/else theo loại sang pattern, bạn làm từng bước thế nào để không làm vỡ production?]{level=senior}
Trước tiên viết characterization test ghi lại hành vi hiện tại trên nhiều input (kể cả các case "sai" mà hệ thống đang làm). Sau đó tách method thành các bước nhỏ mà không đổi hành vi, rồi chuyển từng nhánh theo loại sang một implementation, mỗi bước một PR nhỏ và test vẫn xanh. Có thể chạy song song code cũ và mới, so kết quả (shadow), trước khi xoá code cũ. Không gộp refactor với thay đổi nghiệp vụ trong cùng một PR.
:::

:::interview[Strategy dời quyết định "dùng cách nào" đi đâu? Bạn đặt quyết định đó ở chỗ nào?]{level=senior}
Strategy xoá `if/else` khỏi context nhưng quyết định vẫn phải nằm ở đâu đó. Mình đặt nó ở một chỗ duy nhất: cấu hình lúc khởi động (`@ConditionalOnProperty`, profile) nếu cả ứng dụng dùng một cách; registry tra theo dữ liệu request nếu mỗi request mỗi khác; Observer nếu cách làm đổi theo trạng thái hệ thống (mạng, feature flag). Điều cần tránh là để quyết định lặp lại ở nhiều nơi gọi, vì khi đó smell cũ chỉ đổi chỗ.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| code smell | /kəʊd smel/ | dấu hiệu code có vấn đề thiết kế | "The smell was the same `if (online)` check repeated in every method." |
| strategy | /ˈstrætədʒi/ | một cách làm có thể thay thế | "Each carrier's fee rule is a strategy registered by its type." |
| open/closed principle | /ˈəʊpən kləʊzd ˈprɪnsəpl/ | mở để mở rộng, đóng để sửa đổi | "Adding a carrier is a new class, which keeps the calculator closed for modification." |
| registry | /ˈredʒɪstri/ | bảng tra từ key tới implementation | "The registry fails at startup if a type has no handler." |
| characterization test | /ˌkærəktəraɪˈzeɪʃn test/ | test ghi lại hành vi hiện có trước khi refactor | "I wrote characterization tests before touching the legacy method." |
| over-engineering | /ˌəʊvər ˌendʒɪˈnɪərɪŋ/ | thiết kế phức tạp hơn mức cần | "A strategy interface with one implementation is over-engineering." |
| indirection | /ˌɪndɪˈrekʃn/ | tầng gián tiếp | "Every pattern adds a level of indirection, so it has to earn its keep." |
| stateless | /ˈsteɪtləs/ | không giữ trạng thái giữa các lần gọi | "Shared strategies must be stateless because beans are singletons." |
| composite strategy | /ˈkɒmpəzɪt ˈstrætədʒi/ | strategy ghép từ nhiều strategy khác | "`bestOf` is a composite strategy that returns the biggest discount." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
