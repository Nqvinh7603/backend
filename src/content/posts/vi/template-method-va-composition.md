---
title: "Template Method hay composition: refactor luồng đặt phòng v0 đến v2"
description: "Đi qua ba phiên bản luồng đặt phòng homestay: một method transactional làm tất cả, các bước có if theo loại chỗ ở, rồi Template Method với hook. Ba quy tắc giữ Template Method an toàn, các bẫy khi chạy trong Spring (constructor injection, @SneakyThrows, self-invocation), và khi nào chuyển sang composition."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [template-method, composition-over-inheritance, hook-method, spring-transactional, refactoring]
---

> Cụm bài **Design pattern qua refactor**: [1. Strategy](/posts/design-pattern-qua-refactor) · **2. Template Method và composition** · [3. Observer và Spring event](/posts/observer-pattern-va-spring-event) · [4. Adapter và Factory](/posts/adapter-va-factory-pattern)

Strategy ở [bài trước](/posts/design-pattern-qua-refactor) gỡ một khối `if/else` lặp lại; bài này xử lý nhiều luồng có **cùng thứ tự bước**, chỉ khác vài bước. Ví dụ là v0, v1, v2 của luồng đặt phòng kiểu Airbnb (Spring Boot 3, PostgreSQL), viết lại bằng Java thuần chạy với JDK 21. Nên đọc trước: [Abstract class và interface](/posts/abstract-class-va-interface).

:::summary
- Template Method: lớp cha giữ **thứ tự bước** trong một method cố định, lớp con thay **nội dung** vài bước.
- Ba quy tắc: template `final`, bước bất biến `private`, tách bước `abstract` (bắt buộc) khỏi hook (tuỳ chọn).
- Bẫy số 1: override một bước mà quên `super` là mất kiểm tra của lớp cha, không ai biết.
- Trong Spring: `@Transactional` trên một bước bị bỏ qua; `@SneakyThrows` làm transaction commit khi lỗi.
- Constructor injection phải lặp ở mọi lớp con.
- Composition: biến thể là danh sách rule, listener; chọn khi biến thể **kết hợp** hoặc lớp con override quá nửa số bước.

**Hình dung:** Template Method là tờ đơn in sẵn thứ tự các mục, mỗi phòng ban điền vài ô. Composition là bộ thẻ quy tắc, mỗi loại phòng rút thẻ nó cần.
:::

::::sheet
### Từ một method đến if theo loại
v0 là một method `@Transactional` bảy bước, ổn khi có một loại chỗ ở. v1 tách bước nhưng xử lý loại mới bằng `if` theo type ở nhiều bước: smell **"switch theo type"**.

- v0: đọc một lần là hiểu
- v1: `if (type == APARTMENT)` lan khắp nơi
- v2: Template Method
- Hoặc: composition bằng rule và listener

### Template Method chạy thế nào
Lớp cha giữ **thứ tự bước** trong một method cố định; lớp con chỉ thay **nội dung** vài bước.

```java
public final Booking book(BookingRequest r) {
  validate(r);                  // private
  Homestay h = load(r.homestayId());
  checkAvailability(h, r);      // override được
  Booking b = new Booking(...);
  notifyParties(b);             // override được
  afterBooked(b);               // hook, mặc định rỗng
  return b;
}
```

### Ba quy tắc an toàn
Template Method chỉ an toàn khi lớp con không phá được bộ khung. Đây là **nguyên tắc Hollywood**: lớp cha gọi lớp con, không phải ngược lại.

| Quy tắc | Vì sao |
| --- | --- |
| Template là `final` | Lớp con không bỏ bước validate |
| Bước bất biến `private` | Chỉ mở bước được phép khác |
| Abstract khác hook | Bắt buộc so với tuỳ chọn |

### Chỗ dễ vỡ trong Spring
Đặt hierarchy vào Spring sinh ba lỗi mà UML không cho thấy. Lỗi khó thấy nhất là **self-invocation**: template gọi `this.step()` không qua proxy.

- `@Transactional` trên một bước bị bỏ qua
- `@SneakyThrows`: checked exception không rollback
- Constructor injection lặp lại ở mọi lớp con
- Bước cần transaction riêng: tách sang bean khác

### Template Method hay composition
Composition biến thể là **danh sách rule và listener** ghép theo loại. Thắng khi biến thể bắt đầu **kết hợp** hoặc lớp con override quá nửa số bước.

```mermaid
flowchart TD
  A{"Có mấy loại, khác ra sao?"} -->|"Hai, ba loại, khác vài bước"| B["Template Method"]
  A -->|"Biến thể kết hợp nhau"| C["Composition: rule + listener"]
  B --> D["Thấy cả luồng ở một chỗ"]
  C --> E["Đổi lúc chạy, test từng rule"]
```

### Ghi nhớ
- Template Method: cha giữ thứ tự, con thay nội dung.
- Hook là method rỗng mặc định, lớp con có thể cài.
- Composition: kiểm đủ policy lúc khởi động.
- "Abstract Factory" trong code mẫu thực chất là simple factory.
### Điểm phỏng vấn
- Template Method khác Strategy ở đâu? → Kế thừa thay bước so với ghép object.
- Vì sao template phải `final`? → Lớp con không đổi được thứ tự, bỏ bước.
- `REQUIRES_NEW` trên một bước không chạy? → Gọi `this.step()` không qua proxy.
### Lỗi thường gặp
- Override một bước, quên `super`, mất kiểm tra số khách im lặng.
- Gọi method có thể override trong constructor, thấy field `null`.
- `@SneakyThrows` + `@Transactional`: lỗi checked mà transaction vẫn commit.
::::

## 1. v0: một method transactional làm tất cả

**Ý chính:** một method `@Transactional` chạy bảy bước từ trên xuống; với một loại chỗ ở thì ổn.

| # | Bước |
| --- | --- |
| 1 | Kiểm tra request (ngày, số khách) |
| 2 | Kiểm tra homestay: tồn tại, `ACTIVE`, đủ sức chứa |
| 3 | Số đêm không quá 365 |
| 4 | Lấy và **khoá** các đêm còn trống; thiếu thì `HOMESTAY_BUSY` |
| 5 | Tính giá |
| 6 | Tạo booking, đánh dấu đêm `BOOKED` |
| 7 | Gửi email |

Tách thành các bước có tên rõ, mỗi hàm một mức trừu tượng, là kỹ thuật [clean code](/posts/clean-code-dat-ten-ham-va-luong-dieu-khien) có trước cả pattern.

::::deep[Chi tiết bảy bước và khoá dòng]
- Bảng `homestay_availability` có một dòng cho **mỗi đêm** của mỗi homestay (giá và trạng thái theo đêm).
- Bước 1: ngày nhận phòng không ở quá khứ, nhận phòng không sau trả phòng, số khách lớn hơn 0.
- Bước 4 dùng `@Lock(PESSIMISTIC_WRITE)`, tức `SELECT ... FOR UPDATE`. Hai booking chồng ngày sẽ chờ nhau trên `FOR UPDATE`; thêm `ORDER BY date` để hai khoảng ngày giao nhau không khoá theo thứ tự khác nhau rồi deadlock. Xem [Transaction, isolation level và locking](/posts/transaction-isolation-locking).
- Bước 5: cộng giá từng đêm, trừ giảm giá dài ngày. Bước 7 trong code mẫu chỉ là một dòng log.
::::

## 2. v1: chia thành các bước, nhưng `if` theo loại bắt đầu lan

**Ý chính:** v1 tách bước nhưng xử lý loại mới bằng `if` theo type ở nhiều bước: smell "switch theo type".

Căn hộ (apartment) nằm trong toà nhà: trước khi giữ phòng phải kiểm tra toà nhà mở cửa, sau khi đặt phải báo ban quản lý. v1 tách `validateRequest`, `validateHomestay`, `checkAvailability`, `buildBooking`, `sendNotifications`, rồi thêm vào hai bước:

```java
if (ListingType.of(homestay.getType()) == ListingType.APARTMENT) {
    log.info("Checking the status of the building...");
}
```

Loại thứ ba (resort cần đặt cọc, villa cần chủ nhà xác nhận) sẽ thêm nhánh vào **mọi** bước đó, mỗi lần sửa một class mà mọi loại đều dùng.

## 3. v2: Template Method

**Ý chính:** lớp cha giữ thứ tự bước trong template, lớp con chỉ thay nội dung vài bước.

| Class | Vai trò |
| --- | --- |
| `BaseBookingService.execute` | Bộ khung; `postProcess` rỗng là hook |
| `ApartmentBookingService` | Override kiểm tra phòng, gửi thông báo, hook (phát event lên Kafka) |
| `VillaBookingService` | Không override gì |
| `BookingFactory` | Chọn service theo loại chỗ ở |

```mermaid
classDiagram
  class BookingService {
    <<interface>>
    +execute(request) BookingResponse
  }
  class BaseBookingService {
    +execute(request) BookingResponse
    #validateRequest(request)
    #validateHomestay(request) Homestay
    #checkAvailability(homestay, request)
    #sendNotifications(booking)
    #postProcess(booking)
  }
  class ApartmentBookingService {
    #checkAvailability(homestay, request)
    #sendNotifications(booking)
    #postProcess(booking)
  }
  class VillaBookingService
  class BookingFactory {
    +build(request) BookingService
  }
  BookingService <|.. BaseBookingService
  BaseBookingService <|-- ApartmentBookingService
  BaseBookingService <|-- VillaBookingService
  BookingFactory ..> BookingService : chọn theo loại
```

::::deep[Code BookingTemplate chạy được]
Phiên bản của mình, bỏ Spring và database để chạy được với `java TemplateDemo.java`:

```java
static abstract class BookingTemplate {
    protected final List<String> log = new ArrayList<>();

    /** Bộ khung. final: lớp con được đổi nội dung bước, không được đổi thứ tự. */
    public final Booking book(BookingRequest r) {
        validate(r);
        Homestay h = load(r.homestayId());
        checkAvailability(h, r);           // bước có thể override
        Booking b = new Booking(r.requestId(), h.id(), r.nights());
        notifyParties(b);                   // bước có thể override
        afterBooked(b);                     // hook: mặc định không làm gì
        return b;
    }

    private void validate(BookingRequest r) {           // bước bất biến: private
        if (r.nights() <= 0 || r.nights() > 365) throw new BusinessException("NIGHTS_INVALID");
        if (r.guests() <= 0) throw new BusinessException("GUESTS_INVALID");
    }

    private Homestay load(long id) {
        Homestay h = HOMESTAYS.get(id);
        if (h == null) throw new BusinessException("HOMESTAY_NOT_FOUND");
        return h;
    }

    protected void checkAvailability(Homestay h, BookingRequest r) {
        if (r.guests() > h.maxGuests()) throw new BusinessException("GUESTS_INVALID");
        log.add("nights locked for homestay " + h.id());
    }

    protected void notifyParties(Booking b) { log.add("email guest"); }

    protected void afterBooked(Booking b) { }
}

static final class DefaultBooking extends BookingTemplate { }

static final class ApartmentBooking extends BookingTemplate {
    @Override protected void checkAvailability(Homestay h, BookingRequest r) {
        if (!h.buildingOpen()) throw new BusinessException("BUILDING_CLOSED");
        super.checkAvailability(h, r);   // quên dòng này là bỏ qua kiểm tra số khách mà không ai biết
    }
    @Override protected void notifyParties(Booking b) {
        super.notifyParties(b);
        log.add("email building management");
    }
    @Override protected void afterBooked(Booking b) { log.add("publish BookingCreated"); }
}
```

::::

```
apartment, building closed: FAIL BUILDING_CLOSED
apartment, open:            OK [nights locked for homestay 3, email guest, email building management, publish BookingCreated]
villa via default:          OK [nights locked for homestay 2, email guest]
too many guests:            FAIL GUESTS_INVALID
```

Ba quy tắc an toàn (nguyên tắc Hollywood: lớp cha gọi lớp con, không ngược lại):

| Quy tắc | Vì sao |
| --- | --- |
| Template `final` | Lớp con override được `book` thì bỏ được validate (code mẫu để `execute` không `final`) |
| Bước bất biến `private` | Chỉ mở (`protected`) bước thật sự được khác |
| Tách abstract khỏi hook | Abstract: lớp con *bắt buộc* cài; hook rỗng mặc định, *có thể* cài (`afterBooked`) |

:::pitfall[Override một bước mà quên gọi super là bỏ mất kiểm tra một cách im lặng]{level=mid}
Quên `super.step()` vẫn biên dịch, test lớp con vẫn xanh, còn kiểm tra ở lớp cha (giới hạn số khách) biến mất. Phòng: phần bắt buộc là bước `private`, lớp con chỉ override hook **bổ sung** (`checkExtraRules`).
:::

::::deep[Abstract hay hook, và bẫy constructor]
:::tradeoff[Bước abstract hay hook có cài đặt mặc định]{level=mid}
- **Abstract**: mọi lớp con phải tự quyết, nên không ai "quên" được. Thêm một bước abstract làm mọi lớp con hiện có không biên dịch được: vừa là ưu điểm (không sót) vừa là chi phí (sửa N class). Lớp con không cần làm gì vẫn phải viết method rỗng, như `VillaBookingService` sẽ phải làm.
- **Hook có mặc định**: lớp con chỉ cài khi cần, thêm hook mới không làm vỡ ai. Đổi lại, lớp con cần hành vi riêng mà quên override thì chạy theo mặc định, không ai được nhắc.

Chọn abstract cho quyết định mà mỗi loại **phải** tự trả lời (cách tính phí, cách xác nhận); hook cho phần mở rộng tuỳ chọn (gửi thêm thông báo, phát event).
:::

Lớp con hay "mở rộng" một bước bằng cách thêm logic rồi gọi `super.step()`; bẫy quên `super` chỉ lộ khi test riêng phần thêm.

:::pitfall[Gọi method có thể override trong constructor]{level=mid}
Constructor của lớp cha chạy **trước** khi field của lớp con được gán. Nếu nó gọi một method lớp con override, method đó thấy field của lớp con là `null` (hoặc 0):

```java
static abstract class Base {
    Base() { describe(); }
    abstract void describe();
}
static final class Child extends Base {
    private final String name = new String("child");
    void describe() { System.out.println("describe() sees name = " + name); }
}
// new Child() in ra: describe() sees name = null
```

Đến cả field `final` cũng thấy `null`. Đừng gọi bước của template trong constructor; cần khởi tạo thì dùng method `init()` gọi sau, hoặc `@PostConstruct` trong Spring.
:::
::::

## 4. Template Method chạy trong Spring: những chỗ dễ vỡ

**Ý chính:** đặt hierarchy vào Spring sinh ba lỗi mà UML không cho thấy.

| Lỗi | Hậu quả | Sửa |
| --- | --- | --- |
| Constructor injection + kế thừa | Mỗi lớp con khai lại constructor đủ dependency; code mẫu né nên gặp `NullPointerException` | Composition, hoặc chấp nhận lặp |
| `@SneakyThrows` + `@Transactional` | Checked exception: transaction **commit** dù lỗi | Bỏ `@SneakyThrows`, hoặc `rollbackFor = Exception.class` |
| `@Transactional` trên một bước | Bị bỏ qua (self-invocation) | Tách sang bean khác |

:::pitfall[@Transactional trên một bước của template không có tác dụng khi template gọi nó]{level=senior}
Template gọi `this.step()`, đi thẳng vào object, không qua proxy. `REQUIRES_NEW` trên một bước bị **bỏ qua** im lặng. Cần transaction riêng: chuyển bước sang bean khác hoặc dùng `TransactionTemplate`.
:::

::::deep[Chi tiết ba lỗi và kiểm chứng với Lombok 1.18.42]
**Constructor injection.** `BaseBookingService` cần năm dependency (hai repository, `HomestayService`, `PricingService`, mapper). Với constructor injection, **mỗi** lớp con phải khai lại constructor nhận đủ năm thứ và gọi `super(...)`; Lombok không sinh được lời gọi `super` có tham số. Code mẫu né bằng cách để field không `final` và giữ `@RequiredArgsConstructor`, nên Spring không inject gì và request đầu tiên gặp `NullPointerException`.

Lombok chỉ đưa field `final` vào constructor, nên khi không field nào `final`, constructor sinh ra **không có tham số**. Kiểm tra lại bằng Lombok 1.18.42:

- Class có một field `final` và một field thường: constructor chỉ nhận field `final`.
- Class không có field `final` nào: constructor rỗng.

Phân tích đầy đủ (và cách review nó) nằm ở [bài 4: Adapter và Factory](/posts/adapter-va-factory-pattern) và bài [review mẫu luồng đặt phòng](/posts/code-review-bat-dong-va-review-mau).

**Rollback.** `execute` có `@SneakyThrows` và `@Transactional` của `jakarta.transaction`. Mặc định cả Spring lẫn JTA chỉ rollback khi gặp `RuntimeException` hoặc `Error`. Checked exception "ném lén" qua `@SneakyThrows` vẫn là checked. Với JTA khai `rollbackOn = Exception.class`.

**Self-invocation.** Spring áp transaction qua proxy (object bọc bên ngoài bean). Ví dụ `@Transactional(propagation = REQUIRES_NEW)` trên `postProcess` để "ghi audit trong transaction riêng": bước đó chạy trong transaction của `execute`, hoặc không có transaction nếu `execute` không có.
::::

## 5. Chọn giữa Template Method và composition

**Ý chính:** composition biến thể là **danh sách rule và listener** ghép theo loại; thắng khi biến thể kết hợp với nhau.

Cùng hành vi như mục 3, viết bằng composition:

```java
interface BookingRule { void check(Homestay h, BookingRequest r); }
interface BookingListener { void onBooked(Booking b, List<String> log); }

static final BookingRule GUEST_LIMIT = (h, r) -> {
    if (r.guests() > h.maxGuests()) throw new BusinessException("GUESTS_INVALID");
};
static final BookingRule BUILDING_OPEN = (h, r) -> {
    if (!h.buildingOpen()) throw new BusinessException("BUILDING_CLOSED");
};
static final BookingListener EMAIL_GUEST = (b, log) -> log.add("email guest");
static final BookingListener EMAIL_BUILDING = (b, log) -> log.add("email building management");
static final BookingListener PUBLISH = (b, log) -> log.add("publish BookingCreated");

record Policy(List<BookingRule> rules, List<BookingListener> listeners) {}

static final class BookingService {
    private final Map<ListingType, Policy> policies;
    BookingService(Map<ListingType, Policy> policies) {
        for (ListingType t : ListingType.values())
            if (!policies.containsKey(t)) throw new IllegalStateException("no policy for " + t);
        this.policies = new EnumMap<>(policies);
    }

    Booking book(BookingRequest r, List<String> log) {
        Homestay h = HOMESTAYS.get(r.homestayId());
        if (h == null) throw new BusinessException("HOMESTAY_NOT_FOUND");
        Policy p = policies.get(h.type());
        p.rules().forEach(rule -> rule.check(h, r));
        log.add("nights locked for homestay " + h.id());
        Booking b = new Booking(r.requestId(), h.id(), r.nights());
        p.listeners().forEach(l -> l.onBooked(b, log));
        return b;
    }
}
```

```
composition, apartment:     OK [nights locked for homestay 3, email guest, email building management, publish BookingCreated]
startup check: no policy for APARTMENT
```

Constructor kiểm tra mọi loại đều có policy, nên thiếu cấu hình là lỗi **lúc khởi động**, không phải lúc khách đặt phòng.

| Tiêu chí | Template Method | Composition (Strategy/rule) |
| --- | --- | --- |
| Biến thể là | lớp con | object được ghép |
| Đổi lúc chạy | không | được |
| Kết hợp nhiều biến thể | khó (một lớp cha) | dễ |
| Thấy toàn bộ luồng ở một chỗ | có | phải đọc cấu hình |
| Constructor injection trong Spring | lặp ở mọi lớp con | mỗi rule tự khai dependency |

Quy tắc thực dụng: hai, ba loại thì Template Method; chuyển sang composition khi biến thể **kết hợp** hoặc lớp con override quá nửa số bước.

::::deep[Đánh đổi chi tiết]
:::tradeoff[Template Method hay composition (rule và listener)]{level=senior}
- **Template Method**: một nơi thấy toàn bộ luồng, ít type; hợp khi bộ khung ổn định và vài biến thể khác ở vài bước. Giá: lớp con phụ thuộc chi tiết lớp cha (fragile base class: lớp cha đổi làm vỡ lớp con). Mỗi biến thể chỉ có **một** lớp cha, nên "căn hộ + khách doanh nghiệp + dài ngày" dẫn tới bùng nổ lớp con. Constructor injection lặp ở mọi lớp con.
- **Composition**: mỗi rule nhỏ, test riêng, ghép tuỳ ý theo loại hoặc cấu hình; thêm rule là thêm một bean. Giá: thứ tự luồng không còn ở một chỗ (phải đọc phần cấu hình), quá nhiều rule nhỏ khó truy vết khi debug.
:::
::::

## 6. Factory chọn lớp con

**Ý chính:** `BookingFactory` `switch` theo loại để chọn lớp con; comment ghi "Abstract Factory" nhưng thực chất là simple factory.

Hai lỗi đáng học: nhánh `default` che mất loại mới, và dependency không bao giờ được inject. Phân tích ở [bài 4: Adapter và Factory](/posts/adapter-va-factory-pattern).

## Bài tập

### Bài 1: Thêm rule "khách doanh nghiệp cần mã số thuế" mà không sửa rule cũ

Đề: dùng thiết kế composition ở mục 5. Thêm yêu cầu: booking của khách doanh nghiệp phải có mã số thuế hợp lệ (10 số, có thể thêm `-` và 3 số chi nhánh), áp cho mọi loại chỗ ở. Không sửa rule cũ, không sửa `BookingService`.

::::deep[Lời giải Bài 1: thêm một rule và đổi phần ghép nối]
```java
interface BookingRule {
    void check(Homestay h, BookingRequest r);
    default BookingRule andThen(BookingRule next) {
        return (h, r) -> { check(h, r); next.check(h, r); };
    }
}

static final BookingRule CORPORATE_NEEDS_TAX_CODE = (h, r) -> {
    if (r.corporate() && r.companyTaxCode().filter(code -> code.matches("\\d{10}(-\\d{3})?")).isEmpty())
        throw new BusinessException("TAX_CODE_REQUIRED");
};

// chỉ phần ghép nối thay đổi
var service = new BookingService(Map.of(
        ListingType.APARTMENT, GUEST_LIMIT.andThen(CORPORATE_NEEDS_TAX_CODE),
        ListingType.VILLA, GUEST_LIMIT.andThen(CORPORATE_NEEDS_TAX_CODE)));
```

```
BOOKED APARTMENT
FAIL TAX_CODE_REQUIRED
BOOKED APARTMENT
FAIL GUESTS_INVALID
```

Bốn dòng là: khách thường không cần mã; khách doanh nghiệp thiếu mã; có mã hợp lệ; có mã nhưng quá số khách (rule cũ vẫn chạy).

Với Template Method, cùng yêu cầu buộc phải sửa lớp cha hoặc tạo lớp con kết hợp cho từng loại. Đó là lý do composition thắng khi biến thể bắt đầu cộng dồn.
::::

### Bài 2: Tìm lỗi trong một lớp con

Đề: một `ResortBooking extends BookingTemplate` override `checkAvailability` để kiểm tra khách đã đặt cọc, và không gọi `super.checkAvailability`. Test của `ResortBooking` chỉ kiểm tra trường hợp chưa đặt cọc và đều xanh. Lỗi gì sẽ lên production?

::::deep[Lời giải Bài 2]
Kiểm tra số khách so với sức chứa (nằm trong `checkAvailability` của lớp cha) bị bỏ qua cho resort, nên resort nhận đặt vượt sức chứa.

- Sửa ngay: gọi `super`.
- Sửa tận gốc: đưa kiểm tra sức chứa vào một bước `private` mà template luôn gọi, lớp con chỉ cài hook `checkExtraRules`.
- Thêm một test chạy chung cho **mọi** lớp con (parameterized test) để kiểm tra các quy tắc bất biến.
::::

## Ghi nhớ

- [ ] Phân biệt Template Method (kế thừa, chọn lúc biên dịch) với Strategy (ghép object, chọn lúc chạy).
- [ ] Nêu ba quy tắc an toàn: template `final`, bước bất biến `private`, tách abstract khỏi hook.
- [ ] Giải thích vì sao quên `super` là lỗi im lặng và cách phòng bằng hook bổ sung.
- [ ] Giải thích vì sao `@Transactional` trên một bước bị bỏ qua.
- [ ] Giải thích vì sao `@SneakyThrows` làm transaction commit khi lỗi.
- [ ] Nhận ra lúc nên chuyển sang composition: biến thể kết hợp, override quá nửa số bước.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| template method | /ˈtempleɪt ˈmeθəd/ | method cố định thứ tự các bước | "The template method is final, so subclasses can't skip validation." |
| hook | /hʊk/ | điểm mở rộng tuỳ chọn, mặc định rỗng | "We added an `afterBooked` hook for apartments to publish an event." |
| composition over inheritance | /ˌkɒmpəˈzɪʃn ˈəʊvə ɪnˈherɪtəns/ | ưu tiên ghép object hơn kế thừa | "Once variants started combining, composition over inheritance paid off." |
| fragile base class | /ˈfrædʒaɪl beɪs klɑːs/ | lớp cha đổi làm vỡ lớp con | "Template Method can suffer from the fragile base class problem." |
| self-invocation | /self ˌɪnvəˈkeɪʃn/ | object gọi method của chính nó, không qua proxy | "The annotation was ignored because of self-invocation." |
| invariant step | /ɪnˈveəriənt step/ | bước bắt buộc, không được thay | "Invariant steps are private so no subclass can skip them." |
| subclass explosion | /ˈsʌbklɑːs ɪkˈspləʊʒn/ | số lớp con bùng nổ vì tổ hợp biến thể | "Combining listing types with guest types caused a subclass explosion." |
| rollback rule | /ˈrəʊlbæk ruːl/ | quy tắc exception nào làm transaction rollback | "Checked exceptions don't trigger a rollback unless you change the rollback rule." |
