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

[Bài trước](/posts/design-pattern-qua-refactor) dùng Strategy để gỡ một khối `if/else` lặp lại. Bài này xử lý một smell họ hàng: nhiều luồng có **cùng thứ tự bước**, chỉ khác nhau ở vài bước. Ví dụ là luồng đặt phòng của một dự án kiểu Airbnb (Spring Boot 3, PostgreSQL) trong code mẫu của khoá học, đi qua ba phiên bản v0, v1, v2. Mình viết lại phần cốt lõi bằng Java thuần để chạy được với JDK 21, rồi so Template Method (kế thừa) với cách làm bằng composition.

Nên đọc trước: [UML và quan hệ giữa các class](/posts/lap-trinh-huong-doi-tuong-phan-2) (phần composition hơn inheritance) và [Abstract class và interface](/posts/abstract-class-va-interface).

## 1. v0: một method transactional làm tất cả

Dự án mẫu là hệ thống đặt homestay. Bảng `homestay_availability` có một dòng cho **mỗi đêm** của mỗi homestay (giá và trạng thái theo đêm). Service v0 có một method `@Transactional` làm tuần tự:

1. Kiểm tra request: ngày nhận phòng không ở quá khứ, nhận phòng không sau trả phòng, số khách lớn hơn 0.
2. Kiểm tra homestay: tồn tại, đang `ACTIVE`, số khách không vượt sức chứa.
3. Số đêm không quá 365.
4. Lấy và **khoá** các dòng availability còn trống trong khoảng ngày (`@Lock(PESSIMISTIC_WRITE)`, tức `SELECT ... FOR UPDATE`); thiếu đêm nào thì báo `HOMESTAY_BUSY`.
5. Tính giá (cộng giá từng đêm, trừ giảm giá dài ngày).
6. Tạo booking, đánh dấu các đêm là `BOOKED`, lưu.
7. Gửi email (trong code mẫu chỉ là một dòng log).

Với một loại chỗ ở, v0 ổn: đọc từ trên xuống là hiểu. (Phần khoá dòng đáng một bài riêng: hai booking chồng ngày sẽ chờ nhau trên `FOR UPDATE`, và nên thêm `ORDER BY date` để hai khoảng ngày giao nhau không khoá theo thứ tự khác nhau rồi deadlock; xem [Transaction, isolation level và locking](/posts/transaction-isolation-locking).)

## 2. v1: chia thành các bước, nhưng `if` theo loại bắt đầu lan

Yêu cầu mới: căn hộ (apartment) nằm trong toà nhà, nên trước khi giữ phòng phải kiểm tra toà nhà có mở cửa không, và sau khi đặt phải báo cho ban quản lý toà nhà. v1 tách v0 thành các method `protected` (`validateRequest`, `validateHomestay`, `checkAvailability`, `buildBooking`, `sendNotifications`), rồi thêm vào hai trong số đó:

```java
if (ListingType.of(homestay.getType()) == ListingType.APARTMENT) {
    log.info("Checking the status of the building...");
}
```

Đây là smell kinh điển "switch theo type": một câu hỏi về loại xuất hiện ở nhiều bước. Loại thứ ba (resort cần đặt cọc, villa cần xác nhận của chủ nhà) sẽ thêm nhánh vào **mọi** bước đó, và mỗi lần thêm là sửa một class mà mọi loại đều dùng.

## 3. v2: Template Method

Template Method giữ **thứ tự các bước** ở lớp cha trong một method cố định (template), và để lớp con thay **nội dung** của vài bước. v2 của repo có `BaseBookingService.execute` là bộ khung, một method rỗng `postProcess` làm hook, `ApartmentBookingService` override bước kiểm tra phòng, bước gửi thông báo và hook (phát event lên Kafka), còn `VillaBookingService` không override gì. Một `BookingFactory` chọn service theo loại chỗ ở.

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

```
apartment, building closed: FAIL BUILDING_CLOSED
apartment, open:            OK [nights locked for homestay 3, email guest, email building management, publish BookingCreated]
villa via default:          OK [nights locked for homestay 2, email guest]
too many guests:            FAIL GUESTS_INVALID
```

Ba quy tắc làm Template Method an toàn:

- **Template method là `final`.** Nếu lớp con override được `book`, nó có thể bỏ bước validate. (Code mẫu để `execute` không `final`.)
- **Bước bất biến là `private`.** Chỉ mở (`protected`) những bước thật sự được phép khác nhau.
- **Phân biệt bước trừu tượng và hook.** Bước mà lớp con *bắt buộc* cài thì để `abstract`; hook là method rỗng mặc định, lớp con *có thể* cài (ở đây là `afterBooked`). Đây là nguyên tắc Hollywood ở mức class: lớp cha gọi lớp con, không phải ngược lại.

:::tradeoff[Bước abstract hay hook có cài đặt mặc định]{level=mid}
- **Abstract**: mọi lớp con phải tự quyết định, nên không ai "quên" được; thêm một bước abstract mới làm mọi lớp con hiện có không biên dịch được, đó vừa là ưu điểm (không sót) vừa là chi phí (sửa N class). Lớp con không cần làm gì vẫn phải viết một method rỗng, như `VillaBookingService` sẽ phải làm.
- **Hook có mặc định**: lớp con chỉ cài khi cần, thêm hook mới không làm vỡ ai. Đổi lại, lớp con cần hành vi riêng mà quên override thì chạy theo mặc định mà không ai được nhắc.
Chọn abstract cho quyết định mà mỗi loại **phải** có câu trả lời riêng (cách tính phí, cách xác nhận); hook cho phần mở rộng tuỳ chọn (gửi thêm thông báo, phát event).
:::

:::pitfall[Override một bước mà quên gọi super là bỏ mất kiểm tra một cách im lặng]{level=mid}
Trong Template Method, lớp con hay "mở rộng" một bước bằng cách thêm logic rồi gọi `super.step()`. Quên dòng `super` thì code vẫn biên dịch, test của lớp con vẫn xanh nếu chỉ test phần thêm, còn kiểm tra ở lớp cha (ví dụ giới hạn số khách) biến mất. Cách phòng: tách phần bắt buộc thành bước `private` mà template luôn gọi, và chỉ để lớp con override một hook **bổ sung** (`checkExtraRules`), thay vì override chính bước có logic quan trọng.
:::

:::pitfall[Gọi method có thể override trong constructor]{level=mid}
Constructor của lớp cha chạy **trước** khi các field của lớp con được gán. Nếu constructor lớp cha gọi một method mà lớp con override, method đó thấy field của lớp con là `null` (hoặc 0):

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

Đến cả field `final` cũng thấy `null`. Đừng gọi bước của template trong constructor; nếu cần khởi tạo, dùng một method `init()` gọi sau, hoặc `@PostConstruct` trong Spring.
:::

## 4. Template Method chạy trong Spring: những chỗ dễ vỡ

Đặt một hierarchy như trên vào Spring sinh ra vài vấn đề mà sơ đồ UML không cho thấy.

**Constructor injection và kế thừa không hợp nhau.** `BaseBookingService` cần năm dependency (hai repository, `HomestayService`, `PricingService`, mapper). Với constructor injection, **mỗi** lớp con phải khai báo lại một constructor nhận đủ năm thứ đó và gọi `super(...)`; Lombok không sinh được lời gọi `super` có tham số. Code mẫu né việc này bằng cách để các field không `final` và giữ `@RequiredArgsConstructor`. Kết quả: Lombok chỉ đưa field `final` vào constructor, nên constructor sinh ra **không có tham số**, Spring không inject gì, và request đầu tiên gặp `NullPointerException`. Mình kiểm tra lại bằng Lombok 1.18.42: class có một field `final` và một field thường thì constructor chỉ nhận field `final`; class không có field `final` nào thì constructor rỗng. Phân tích đầy đủ (và cách review nó) nằm ở [bài 4: Adapter và Factory](/posts/adapter-va-factory-pattern) và buổi [review mẫu luồng đặt phòng](/posts/code-review-bat-dong-va-review-mau).

**Rollback với `@SneakyThrows`.** `execute` có `@SneakyThrows` và `@Transactional` của `jakarta.transaction`. Mặc định cả Spring lẫn JTA chỉ rollback khi gặp `RuntimeException` hoặc `Error`. Checked exception được "ném lén" qua `@SneakyThrows` vẫn là checked exception, nên transaction **commit** dù method thất bại. Hoặc bỏ `@SneakyThrows`, hoặc khai báo `rollbackFor = Exception.class` (Spring) / `rollbackOn = Exception.class` (JTA).

:::pitfall[@Transactional trên một bước của template không có tác dụng khi template gọi nó]{level=senior}
Spring áp transaction qua proxy bọc bên ngoài bean. Template method gọi các bước bằng `this.step()`, tức gọi thẳng vào object, không qua proxy. Vì vậy `@Transactional(propagation = REQUIRES_NEW)` đặt trên `postProcess` để "ghi log audit trong transaction riêng" bị **bỏ qua** im lặng: bước đó chạy trong transaction của `execute`, hoặc không có transaction nếu `execute` không có. Muốn một bước có transaction riêng, chuyển nó sang một bean khác và inject vào, hoặc dùng `TransactionTemplate` ngay trong bước đó.
:::

## 5. Template Method hay composition?

Template Method dùng kế thừa: biến thể là **lớp con**. Cách khác là composition: biến thể là **danh sách các rule và listener** được ghép theo loại. Cùng hành vi như trên:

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

Constructor kiểm tra mọi loại đều có policy, nên thiếu cấu hình là lỗi **lúc khởi động** chứ không phải lúc khách bấm đặt phòng.

:::tradeoff[Template Method hay composition (rule và listener)]{level=senior}
- **Template Method**: một nơi duy nhất thấy toàn bộ luồng, ít type, hợp khi bộ khung ổn định và chỉ vài biến thể khác nhau ở vài bước. Giá phải trả: lớp con phụ thuộc chi tiết của lớp cha (fragile base class), mỗi biến thể chỉ chọn được **một** lớp cha, nên "căn hộ + khách doanh nghiệp + đặt dài ngày" dẫn tới bùng nổ lớp con; constructor injection phải lặp lại ở mọi lớp con.
- **Composition**: mỗi rule nhỏ, test riêng, ghép tuỳ ý theo loại hoặc theo cấu hình; thêm rule là thêm một bean. Giá phải trả: thứ tự luồng không còn nằm ở một chỗ (phải đọc phần cấu hình), và quá nhiều rule nhỏ khó truy vết khi debug.
Quy tắc thực dụng: bắt đầu bằng Template Method khi chỉ có hai, ba loại; chuyển sang composition khi các biến thể bắt đầu **kết hợp** với nhau hoặc khi lớp con override quá nửa số bước.
:::

| Tiêu chí | Template Method | Composition (Strategy/rule) |
| --- | --- | --- |
| Biến thể là | lớp con | object được ghép |
| Đổi lúc chạy | không | được |
| Kết hợp nhiều biến thể | khó (một lớp cha) | dễ |
| Thấy toàn bộ luồng ở một chỗ | có | phải đọc cấu hình |
| Constructor injection trong Spring | lặp ở mọi lớp con | mỗi rule tự khai dependency |

## 6. Ai chọn lớp con nào?

Template Method trả lời "các bước chạy thế nào" cho một loại chỗ ở, nhưng còn một câu hỏi: request này dùng `ApartmentBooking` hay `DefaultBooking`? Trong repo, việc đó do một `BookingFactory` làm: đọc homestay rồi `switch` trên loại. Comment của nó ghi "Abstract Factory", nhưng thực chất là một simple factory, và nó có hai lỗi đáng học (một nhánh `default` che mất loại mới, và các dependency không bao giờ được inject). Phân tích nằm ở [bài 4: Adapter và Factory](/posts/adapter-va-factory-pattern).

## Bài tập

### Bài 1: Thêm rule "khách doanh nghiệp cần mã số thuế" mà không sửa rule cũ

Đề: với thiết kế composition ở mục 5, thêm yêu cầu: booking của khách doanh nghiệp phải có mã số thuế hợp lệ (10 số, có thể thêm `-` và 3 số chi nhánh), áp cho mọi loại chỗ ở. Không sửa rule cũ, không sửa `BookingService`.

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

Bốn dòng là: khách thường không cần mã; khách doanh nghiệp thiếu mã; có mã hợp lệ; có mã nhưng quá số khách (rule cũ vẫn chạy). Với Template Method, cùng yêu cầu này buộc phải sửa lớp cha hoặc tạo lớp con kết hợp cho từng loại; đó là lý do composition thắng khi các biến thể bắt đầu cộng dồn.

### Bài 2: Tìm lỗi trong một lớp con

Đề: một `ResortBooking extends BookingTemplate` override `checkAvailability` để kiểm tra khách đã đặt cọc, và không gọi `super.checkAvailability`. Test của `ResortBooking` chỉ kiểm tra trường hợp chưa đặt cọc và đều xanh. Lỗi gì sẽ lên production?

Lời giải: kiểm tra số khách so với sức chứa (nằm trong `checkAvailability` của lớp cha) bị bỏ qua cho resort, nên resort nhận đặt vượt sức chứa. Sửa ngay: gọi `super`. Sửa tận gốc: đưa kiểm tra sức chứa vào một bước `private` mà template luôn gọi, và để lớp con chỉ cài hook `checkExtraRules`. Thêm một test chạy chung cho **mọi** lớp con (parameterized test) để kiểm tra các quy tắc bất biến.

## Câu hỏi phỏng vấn

### Junior

:::interview[Template Method là gì và khác Strategy ở đâu?]{level=junior}
Template Method đặt thứ tự các bước trong một method cố định ở lớp cha, lớp con override vài bước. Nó dùng **kế thừa** và biến thể được chọn lúc biên dịch (chọn lớp con nào). Strategy dùng **composition**: object nhận một implementation qua constructor hoặc setter, đổi được lúc chạy, và có thể ghép nhiều strategy.
:::

### Mid

:::interview[Hook method là gì? Khác bước abstract thế nào?]{level=mid}
Hook là method có cài đặt mặc định (thường rỗng) mà template gọi ở một điểm cố định; lớp con có thể override nếu cần, ví dụ `afterBooked` để phát event. Bước abstract thì lớp con **bắt buộc** cài. Dùng hook cho phần mở rộng tuỳ chọn, abstract cho phần mà mọi biến thể đều phải tự quyết.
:::

:::interview[Vì sao không nên để template method có thể override?]{level=mid}
Vì giá trị của Template Method là bảo đảm thứ tự và các bước bắt buộc (validate, khoá, ghi log). Nếu lớp con override được chính template, nó có thể bỏ qua những bước đó. Khai báo template là `final`, các bước bất biến là `private`, chỉ mở những bước được phép khác.
:::

:::interview[Vì sao không nên gọi method có thể override trong constructor?]{level=mid}
Constructor của lớp cha chạy trước khi field của lớp con được gán, nên method mà lớp con override sẽ thấy field của nó là `null` hoặc 0, kể cả field `final` không phải hằng biên dịch. Lỗi không bị compiler bắt và chỉ hiện ở lớp con nào dùng field. Khởi tạo cần gọi bước của template thì dùng một method `init()` gọi sau constructor, hoặc `@PostConstruct` trong Spring.
:::

### Senior

:::interview[Khi nào bạn chọn composition thay cho Template Method?]{level=senior}
Khi các biến thể bắt đầu kết hợp (căn hộ và khách doanh nghiệp và dài ngày), khi lớp con override quá nửa số bước, khi cần đổi hành vi theo cấu hình lúc chạy, hoặc khi constructor injection phải lặp lại ở mọi lớp con. Composition tách mỗi quy tắc thành một bean nhỏ, test riêng, ghép theo loại. Giá phải trả là luồng tổng thể không còn ở một chỗ, nên mình thường giữ một service điều phối đọc như Template Method nhưng gọi các rule được inject.
:::

:::interview[Một bước của template có `@Transactional(propagation = REQUIRES_NEW)` nhưng không thấy transaction mới. Vì sao?]{level=senior}
Transaction của Spring đi qua proxy; template gọi bước bằng `this.step()` nên không qua proxy, annotation bị bỏ qua (self-invocation). Sửa bằng cách chuyển bước đó sang một bean khác được inject vào, hoặc dùng `TransactionTemplate` trong bước đó. Kèm theo kiểm tra: method `private` hay `final` cũng không được proxy CGLIB chặn.
:::

:::interview[Một service có `@SneakyThrows` và `@Transactional`. Có rủi ro gì?]{level=senior}
Mặc định Spring và JTA chỉ rollback khi gặp unchecked exception. `@SneakyThrows` cho phép ném checked exception mà không khai báo, và exception đó vẫn là checked, nên transaction commit dù method thất bại giữa chừng (ví dụ đã đánh dấu đêm là đã đặt nhưng chưa lưu booking hoàn chỉnh). Sửa: bỏ `@SneakyThrows`, bọc thành exception nghiệp vụ unchecked, hoặc khai báo `rollbackFor = Exception.class`.
:::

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

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
