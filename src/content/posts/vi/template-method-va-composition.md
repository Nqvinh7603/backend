---
title: "Template Method hay composition: refactor luồng đặt phòng v0 đến v2"
description: "Căn hộ, resort, villa: mỗi loại chỗ ở lại thêm một nhánh if vào luồng đặt phòng bảy bước. Dùng Template Method để giữ thứ tự bước, xem nó vỡ ở đâu khi chạy trong Spring, và lúc nào nên chuyển sang ghép rule."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [template-method, composition-over-inheritance, hook-method, spring-transactional, refactoring]
---

> Cụm bài **Design pattern qua refactor**: [1. Strategy](/posts/design-pattern-qua-refactor) · **2. Template Method và composition** · [3. Observer và Spring event](/posts/observer-pattern-va-spring-event) · [4. Adapter và Factory](/posts/adapter-va-factory-pattern)

:::summary
Nhiều luồng cùng thứ tự, chỉ khác nhau vài bước, thì để lớp cha giữ thứ tự còn lớp con điền phần khác. Bước nào không được bỏ thì khoá bằng `private`. Khi các biến thể bắt đầu chồng lên nhau trong cùng một đơn, chuyển sang danh sách rule ghép theo từng loại.
:::

::::sheet
### Luồng đặt phòng nhiều if theo loại chỗ ở
Một method `@Transactional` bảy bước vẫn ổn khi chỉ có một loại chỗ ở. Thêm loại mới bằng `if` thì nhiều bước phải rẽ nhánh.

- v0 là một method, đọc một lần là hiểu.
- v1 có `if (type == APARTMENT)` ở nhiều bước.
- v2 dùng Template Method hoặc composition.

### Template Method giữ thứ tự bước ở lớp cha
Với **Template Method**, lớp cha giữ thứ tự các bước trong một method cố định, lớp con chỉ thay nội dung vài bước.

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

### Ba quy tắc viết Template Method an toàn
Template Method chỉ an toàn khi lớp con không đổi được thứ tự và không bỏ được bước bắt buộc.

| Quy tắc | Vì sao |
| --- | --- |
| Method template là `final` | Lớp con không đổi được thứ tự |
| Bước bắt buộc là `private` | Lớp con không ghi đè được |
| Bước loại nào cũng cần là `abstract` | Compiler bắt lớp con viết, còn hook thì tuỳ chọn |

### @Transactional không có tác dụng trong Template Method
Spring mở transaction qua proxy. Proxy không ghi đè được method `final`, và lời gọi `this.step()` trong template không đi qua proxy (**self-invocation**).

- Đặt `@Transactional` ở service gọi vào template.
- Bước cần transaction riêng thì tách sang bean khác.
- Checked exception ném bằng `@SneakyThrows` không làm rollback.
- Lớp con nào cũng phải lặp lại constructor injection.

### Khi nào chọn Template Method, khi nào chọn composition
Với **composition**, mỗi loại chỗ ở có một danh sách rule và listener. Nên chuyển sang cách này khi các biến thể kết hợp với nhau hoặc lớp con phải ghi đè quá nửa số bước.

```mermaid
flowchart TD
  A{"Có mấy loại, khác ra sao?"} -->|"Hai, ba loại, khác vài bước"| B["Template Method"]
  A -->|"Biến thể kết hợp nhau"| C["Composition: rule + listener"]
  B --> D["Thấy cả luồng ở một chỗ"]
  C --> E["Đổi lúc chạy, test từng rule"]
```

### Ghi nhớ
- Lớp cha giữ thứ tự bước, lớp con thay nội dung.
- Hook là method mặc định rỗng, lớp con có thể ghi đè.
- Dùng composition thì kiểm đủ policy lúc khởi động.
- Chỗ chọn lớp con theo loại là một simple factory.
### Điểm phỏng vấn
- Template Method khác Strategy ở đâu? → Template Method thay vài bước bằng kế thừa, Strategy thay cả cách làm.
- Vì sao template phải `final`? → Để lớp con không đổi thứ tự hoặc bỏ bước.
- Vì sao `REQUIRES_NEW` trên một bước không có tác dụng? → Vì `this.step()` không đi qua proxy.
### Lỗi thường gặp
- Ghi đè một bước mà quên gọi `super`, làm mất phần kiểm số khách.
- Gọi method ghi đè được trong constructor, lúc field của lớp con còn `null`.
- Dùng `@SneakyThrows` với `@Transactional`, báo lỗi mà transaction vẫn commit.
::::

Luồng đặt phòng có bảy bước, nằm trong một method `@Transactional`. Khi sàn chỉ có homestay thì đọc từ trên xuống là hiểu. Rồi có thêm căn hộ: phải xem toà nhà có mở cửa không, và báo cho ban quản lý. Dev thêm `if (type == APARTMENT)` vào hai bước. Resort cần đặt cọc, villa cần chủ nhà xác nhận. Tới lúc này bước nào cũng có nhánh, và mỗi lần thêm một loại là phải sửa class mà mọi loại khác đang dùng chung.

Thứ tự bảy bước ở mọi loại đều giống nhau, chỉ nội dung vài bước là khác. [Strategy ở bài trước](https://steelreed.com/posts/design-pattern-qua-refactor/) thay cả cách làm. Ở đây cần giữ nguyên thứ tự và chỉ thay nội dung vài bước.

## Template Method giữ thứ tự các bước ở lớp cha

```java
abstract class BookingTemplate {
    public final BookingResult book(Homestay h, BookingRequest r) { // final: không đổi được thứ tự
        validate(h, r);            // private: lớp con không bỏ được
        checkExtraRules(h, r);     // hook bổ sung
        Booking b = lockAndPrice(h, r);
        afterBooked(b);            // hook tuỳ chọn
        return BookingResult.ok(b);
    }
    private void validate(Homestay h, BookingRequest r) {
        if (r.guests() > h.capacity()) throw new BookingException("GUESTS_INVALID");
    }
    protected void checkExtraRules(Homestay h, BookingRequest r) {}
    protected void afterBooked(Booking b) {}
    private Booking lockAndPrice(Homestay h, BookingRequest r) { /* FOR UPDATE, ORDER BY date */ }
}
// apartment, building closed: FAIL BUILDING_CLOSED
// villa (không override gì):  OK [nights locked, email guest]
```

Cách này tên là Template Method. Lớp con không đổi được thứ tự vì `book` là `final`, cũng không bỏ được phần kiểm số khách vì `validate` là `private`. Nó chỉ ghi đè hai method để trống, gọi là hook. Villa không ghi đè gì vẫn đặt được.

Hook rỗng có nhược điểm là loại mới quên viết thì compiler không báo. Bước nào loại nào cũng phải có, như cách xác nhận đơn, thì khai `abstract` để compiler bắt buộc lớp con viết.

Còn để `validate` là `protected` "cho linh hoạt" thì sớm muộn có lớp con ghi đè nó, quên gọi `super`, và từ hôm đó không còn ai kiểm sức chứa. Nếu chưa quen phân biệt các loại method này thì đọc trước [abstract class và interface](https://steelreed.com/posts/abstract-class-va-interface/).

## Proxy của Spring bỏ qua @Transactional trong template

`lockAndPrice` dùng `FOR UPDATE` nên phải chạy trong transaction, và nhiều người sẽ gắn `@Transactional` lên `book`. Nhưng `book` là `final`. Spring mở transaction nhờ một lớp con sinh ra lúc chạy (proxy CGLIB), mà method `final` thì lớp con không ghi đè được. Lời gọi chạy thẳng trên object proxy, nơi các dependency còn `null`, và không có transaction nào. Hãy đặt `@Transactional` ở `BookingService` bên ngoài, nơi gọi vào template.

Gắn `@Transactional(propagation = REQUIRES_NEW)` lên một bước như `afterBooked` cũng không có tác dụng. Template gọi nó bằng `this`, không đi qua proxy, annotation bị bỏ qua mà không báo gì. Bước nào cần transaction riêng thì chuyển sang bean khác. [Cạm bẫy của @Transactional](https://steelreed.com/interview/transactions/transactional-self-invocation-rollback-rules/) nói kỹ chỗ này.

Thấy `@SneakyThrows` của Lombok trong luồng này thì cũng nên kiểm tra lại. Nó cho phép ném checked exception mà không cần khai `throws`, trong khi Spring mặc định chỉ rollback với `RuntimeException` và `Error`. Kết quả là đặt phòng báo lỗi mà dữ liệu vẫn commit.

## Chuyển sang composition khi các biến thể kết hợp với nhau

Mỗi class Java chỉ có một lớp cha. Khách doanh nghiệp có luật riêng, ở dài ngày có luật riêng, và một đơn có thể vừa là căn hộ vừa có cả hai. Khi phải đặt tên lớp như `CorporateLongStayApartmentBooking` thì kế thừa không còn phù hợp.

Lúc đó chuyển sang composition. Mỗi luật là một object, mỗi loại chỗ ở là một danh sách luật:

```java
interface BookingRule { void check(Homestay h, BookingRequest r); }
interface BookingListener { void onBooked(Booking b); }

record BookingPolicy(List<BookingRule> rules, List<BookingListener> listeners) {}

Map<ListingType, BookingPolicy> policies = Map.of(
    APARTMENT, new BookingPolicy(List.of(GUEST_LIMIT, BUILDING_OPEN), List.of(EMAIL_GUEST, EMAIL_BUILDING)),
    VILLA,     new BookingPolicy(List.of(GUEST_LIMIT), List.of(EMAIL_GUEST)));
```

Thêm một luật là thêm một phần tử vào danh sách, và từng luật có test của nó. Nhược điểm là không còn thấy cả luồng ở một chỗ, muốn biết villa chạy những gì phải đọc phần khai báo policy. Cũng dễ quên khai một loại, nên trong constructor hãy duyệt `ListingType.values()` và ném lỗi nếu thiếu. App sẽ dừng lúc khởi động với câu `no policy for APARTMENT`, trước khi có khách nào đặt.

Với hai ba loại và thứ tự bước ổn định, mình vẫn dùng Template Method vì dễ đọc hơn. Khi lớp con phải ghi đè quá nửa số bước, hoặc các biến thể bắt đầu kết hợp với nhau, thì chuyển sang composition.

## Bài tập

### Bài 1: Lớp con ghi đè method mà quên gọi `super`

Ở một bản cũ, `checkAvailability` là `protected`. `ResortBooking extends BookingTemplate` ghi đè nó để kiểm đặt cọc và không gọi `super.checkAvailability`. Test của `ResortBooking` chỉ có ca chưa đặt cọc, và xanh. Lỗi gì sẽ lên production, sửa thế nào?

::::deep[Lời giải Bài 1]
Phần so số khách với sức chứa nằm trong `checkAvailability` của lớp cha, giờ bị bỏ qua. Resort nhận cả đơn vượt sức chứa.

Sửa ngay thì gọi `super`. Sửa gốc thì chuyển phần kiểm sức chứa vào một bước `private` mà template luôn gọi, lớp con chỉ viết hook `checkExtraRules`. Thêm một parameterized test chạy cho mọi lớp con, kiểm rằng loại nào cũng từ chối đơn quá số khách.
::::

### Bài 2: Thêm rule kiểm mã số thuế vào policy

Khách doanh nghiệp phải có mã số thuế hợp lệ (10 số, có thể thêm `-` và 3 số chi nhánh), áp cho mọi loại chỗ ở. AI đề xuất thêm `CorporateApartmentBooking` và `CorporateVillaBooking`. Bạn làm cách nào?

::::deep[Lời giải Bài 2]
Không thêm lớp con, vì hai loại hôm nay sẽ thành 2 × N lớp về sau. Viết một rule `TAX_CODE_REQUIRED`, tự bỏ qua khi khách không phải doanh nghiệp, rồi thêm vào danh sách của mọi policy. Rule cũ và `BookingService` không phải sửa.

Kiểm bốn ca: khách thường không cần mã; doanh nghiệp thiếu mã thì `TAX_CODE_REQUIRED`; có mã hợp lệ thì đặt được; có mã nhưng quá số khách thì `GUESTS_INVALID`, để chắc là rule cũ vẫn chạy.
::::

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
