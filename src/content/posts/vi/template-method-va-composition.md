---
title: "Template Method hay composition: refactor luồng đặt phòng v0 đến v2"
description: "Đi qua ba phiên bản luồng đặt phòng homestay: một method transactional làm tất cả, các bước có if theo loại chỗ ở, rồi Template Method với hook. Ba quy tắc giữ Template Method an toàn, các bẫy khi chạy trong Spring (constructor injection, @SneakyThrows, self-invocation), và khi nào chuyển sang composition."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [template-method, composition-over-inheritance, hook-method, spring-transactional, refactoring]
---

> Cụm bài **Design pattern qua refactor**: [1. Strategy](/posts/design-pattern-qua-refactor) · **2. Template Method và composition** · [3. Observer và Spring event](/posts/observer-pattern-va-spring-event) · [4. Adapter và Factory](/posts/adapter-va-factory-pattern)

Strategy ở [bài trước](/posts/design-pattern-qua-refactor) gỡ một khối `if/else` lặp lại; bài này xử lý nhiều luồng có **cùng thứ tự bước**, chỉ khác vài bước. Ví dụ là v0, v1, v2 của luồng đặt phòng kiểu Airbnb (Spring Boot 3, PostgreSQL), viết lại bằng Java thuần chạy với JDK 21. Nên đọc trước: [Abstract class và interface](/posts/abstract-class-va-interface).

:::summary
```mermaid
flowchart LR
  T["Template: thứ tự bước cố định"] --> S1["validate (private)"]
  T --> S2["checkExtraRules (hook)"]
  T --> S3["lock + price (private)"]
  T --> S4["afterBooked (hook)"]
  C["Composition: danh sách rule + listener"] -.-> S2
  C -.-> S4
```

- **Template Method**: lớp cha giữ **thứ tự bước** trong một method cố định, lớp con thay **nội dung** vài bước.
- Ba quy tắc: template `final`, bước cố định `private`, tách bước `abstract` (bắt buộc) khỏi **hook** (tuỳ chọn).
- Bẫy hay gặp: override một bước mà quên `super` là mất kiểm tra của lớp cha, không ai biết.
- Trong Spring: `@Transactional` trên một bước bị bỏ qua; `@SneakyThrows` làm transaction **commit** khi lỗi.
- **Composition**: biến thể là danh sách rule, listener; chọn khi biến thể **kết hợp** với nhau.

**Đọc tiếp nếu:** bạn sắp thêm loại thứ ba vào một luồng đang đầy `if (type == ...)`.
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
Trong composition, mỗi biến thể là **danh sách rule và listener** ghép theo loại. Cách này thắng khi biến thể bắt đầu **kết hợp** hoặc lớp con override quá nửa số bước.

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
- Override một bước, quên `super`, âm thầm mất kiểm tra số khách.
- Gọi method có thể override trong constructor, thấy field `null`.
- `@SneakyThrows` + `@Transactional`: lỗi checked mà transaction vẫn commit.
::::

## 1. Vấn đề

Luồng đặt phòng có bảy bước. Căn hộ cần kiểm toà nhà mở cửa và báo ban quản lý, nên dev thêm `if (type == APARTMENT)` vào hai bước. Resort cần đặt cọc, villa cần chủ nhà xác nhận: mỗi loại mới thêm nhánh vào **mọi** bước, mỗi lần sửa một class mọi loại đều dùng.

## 2. Ý chính

Template Method giống tờ đơn in sẵn thứ tự các mục, mỗi phòng ban điền vài ô. Composition giống bộ thẻ quy tắc: mỗi loại phòng rút thẻ nó cần.

| Tiêu chí | Template Method | Composition (rule, listener) |
| --- | --- | --- |
| Biến thể là | lớp con | object được ghép |
| Đổi lúc chạy | không | được |
| Kết hợp "căn hộ + doanh nghiệp + dài ngày" | khó: một lớp cha, bùng nổ lớp con | dễ |
| Thấy toàn bộ luồng ở một chỗ | có | phải đọc phần ghép nối |
| Constructor injection trong Spring | lặp ở mọi lớp con | mỗi rule tự khai dependency |

### 2.1 Khi nào chọn cái nào?

| Chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Template Method | 2–3 loại, bộ khung ổn định, khác ở vài bước | lớp con override quá nửa số bước |
| Composition | biến thể cộng dồn, ghép theo cấu hình | chỉ một biến thể: thêm tầng gián tiếp vô ích |
| Bước `abstract` | quyết định mỗi loại **phải** trả lời (cách xác nhận) | phần mở rộng tuỳ chọn |
| Hook rỗng mặc định | gửi thêm thông báo, phát event | phần bắt buộc: quên override là chạy mặc định |

### 2.2 Spring làm vỡ ở đâu?

- Template gọi `this.step()`, không qua proxy: `@Transactional(REQUIRES_NEW)` trên một bước bị **bỏ qua** im lặng.
- `@SneakyThrows` ném checked exception: mặc định Spring chỉ rollback với `RuntimeException` và `Error`, nên transaction **commit** dù lỗi.
- Constructor injection: mỗi lớp con phải khai lại constructor đủ dependency.

## 3. Trong Java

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

Ngôn ngữ khác: Go không có kế thừa nên chỉ dùng composition.

::::deep[Cùng luồng viết bằng composition]
```java
interface BookingRule { void check(Homestay h, BookingRequest r); }
interface BookingListener { void onBooked(Booking b); }

record BookingPolicy(List<BookingRule> rules, List<BookingListener> listeners) {}

Map<ListingType, BookingPolicy> policies = Map.of(
    APARTMENT, new BookingPolicy(List.of(GUEST_LIMIT, BUILDING_OPEN), List.of(EMAIL_GUEST, EMAIL_BUILDING)),
    VILLA,     new BookingPolicy(List.of(GUEST_LIMIT), List.of(EMAIL_GUEST)));
```

Constructor của service kiểm mọi `ListingType.values()` đều có policy, nên thiếu cấu hình là lỗi **lúc khởi động** (`no policy for APARTMENT`), không phải lúc khách đặt phòng.
::::

## 4. Làm việc với AI

**Giao cho AI:** tách method dài thành bước có tên, viết parameterized test chạy chung cho mọi lớp con.

**Tự kiểm trong code AI viết:**

- [ ] Method template là `final`; bước bắt buộc là `private`.
- [ ] Không lớp con nào override bước bắt buộc rồi quên `super`.
- [ ] Không có `@Transactional` trên bước được gọi qua `this`.
- [ ] Không có `@SneakyThrows` trong method `@Transactional`.

## 5. Bài tập

### Bài 1: Lớp con quên `super`

`ResortBooking extends BookingTemplate` (một bản cũ, `checkAvailability` là `protected`) override `checkAvailability` để kiểm đặt cọc, không gọi `super.checkAvailability`. Test của `ResortBooking` chỉ kiểm ca chưa đặt cọc và xanh. Lỗi gì sẽ lên production, sửa thế nào?

::::deep[Lời giải Bài 1]
Kiểm tra số khách so với sức chứa (trong `checkAvailability` của lớp cha) bị bỏ qua: resort nhận đặt vượt sức chứa.

- Sửa ngay: gọi `super`.
- Sửa gốc: đưa kiểm tra sức chứa vào bước `private` mà template luôn gọi; lớp con chỉ cài hook `checkExtraRules`.
- Thêm parameterized test chạy cho **mọi** lớp con để kiểm invariant.
::::

### Bài 2: Thêm rule mã số thuế

Khách doanh nghiệp phải có mã số thuế hợp lệ (10 số, có thể thêm `-` và 3 số chi nhánh), áp cho mọi loại chỗ ở. AI đề xuất thêm `CorporateApartmentBooking`, `CorporateVillaBooking`. Bạn chọn cách nào?

::::deep[Lời giải Bài 2]
Không thêm lớp con: hai loại hôm nay thành 2 × N lớp ngày mai. Dùng composition: viết một `TAX_CODE_REQUIRED` rule (bỏ qua khi khách không phải doanh nghiệp), thêm vào danh sách rule của mọi policy. Không sửa rule cũ, không sửa `BookingService`.

Kiểm bốn ca: khách thường không cần mã; doanh nghiệp thiếu mã → `TAX_CODE_REQUIRED`; có mã hợp lệ → đặt được; có mã nhưng quá số khách → `GUESTS_INVALID` (rule cũ vẫn chạy).
::::

## Tóm tắt

- Template Method: lớp cha giữ thứ tự, lớp con đổi nội dung vài bước.
- Template `final`, bước bắt buộc `private`, phần mở rộng là hook.
- Trong Spring: `@Transactional` trên một bước bị bỏ qua; `@SneakyThrows` làm commit khi lỗi.
- Biến thể kết hợp hoặc override quá nửa số bước: chuyển sang composition.

Đọc thêm: [Adapter và Factory](/posts/adapter-va-factory-pattern).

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
