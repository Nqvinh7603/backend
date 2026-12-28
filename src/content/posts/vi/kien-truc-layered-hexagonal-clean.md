---
title: "Kiến trúc codebase: layered, hexagonal, onion, clean và functional core"
description: "Đổi cổng thanh toán phải sửa 23 file, test một luật giảm giá phải dựng cả database. Layered, hexagonal, onion và clean khác nhau ở chỗ ai được import ai, và dự án cỡ nào thì hợp với kiểu nào."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [layered-architecture, hexagonal-architecture, clean-architecture, dependency-inversion, ports-and-adapters, archunit]
---

> Cụm bài **Kiến trúc codebase**: **1. Layered, hexagonal, onion, clean** · [2. DDD và cấu trúc package](/posts/ddd-va-cau-truc-package)

:::summary
Luật nghiệp vụ mà import JPA hay SDK thì đổi hai thứ đó là phải đụng vào luật. Đặt interface ở phía nghiệp vụ rồi để phần database, phần thanh toán implement nó, đó là ý chung của hexagonal, onion và clean. Dự án nhỏ gần như chỉ CRUD thì layered gọn gàng là đủ.
:::

::::sheet
### Luồng gọi và hướng phụ thuộc
Lúc chạy, nghiệp vụ gọi xuống database; nhưng **hướng phụ thuộc** (ai `import` ai) có thể ngược lại. Đặt interface ở phía nghiệp vụ là **Dependency Inversion**.

```mermaid
flowchart TD
  S["OrderService"] -->|"import"| I["OrderRepository: interface, cùng phía service"]
  J["JpaOrderRepository"] -->|"implements"| I
```

### Layered architecture
Tầng ngang, request đi từ trên xuống, **tầng đóng**: controller không gọi thẳng repository. Đơn giản, nhưng nghiệp vụ phụ thuộc persistence.

- Ưu: ai cũng hiểu, Spring Boot gần như mặc định
- Nhược: test luật giảm giá cũng phải có JPA
- Chia theo kỹ thuật: một tính năng chạm ba package
- Sinkhole: service chỉ gọi lại repository

### Hexagonal: port và adapter
Ứng dụng tự định nghĩa interface (**port**), công nghệ cụ thể cắm vào bằng **adapter**. Đổi cổng thanh toán là viết adapter mới, không đụng core.

```mermaid
flowchart TD
  W["REST controller"] --> IN["Port vào: PlaceOrderUseCase"]
  T["Test"] --> IN
  IN --> APP["Ứng dụng"]
  APP --> OUT["Port ra: PaymentGateway"]
  OUT --> V["Adapter VNPAY"]
  OUT --> F["Adapter giả cho test"]
```

### Clean: interface ở trong
Onion và clean cùng một quy tắc: phụ thuộc **chỉ hướng vào trong**. Interface repository khai báo ở vòng trong, cài đặt ở vòng ngoài; dữ liệu qua ranh giới bằng DTO.

```java
// vòng trong: booking.domain.port
interface BookingRepository {
  Optional<Booking> findById(BookingId id);
  void save(Booking booking);
}
// vòng ngoài: adapter.out.persistence
class JpaBookingRepositoryAdapter
    implements BookingRepository { ... }
```

### Functional core, I/O ở rìa
Luật nghiệp vụ là **hàm thuần**: cùng input cho cùng output, không I/O. Lớp vỏ đọc trước, gọi core, rồi ghi; unit test core không cần mock.

```java
void handleTimeout(RideId id) {
  Ride ride = rides.findById(id).orElseThrow();
  // thuần: chỉ nhận dữ liệu, trả quyết định
  var d = decideCancel(ride, clock.instant());
  if (d.cancel())
    rides.cancelIfWaiting(id, d.reason());
}
```

### Chọn kiểu nào
Clean, hexagonal tốn interface và mapper, chỉ đáng khi **nghiệp vụ nhiều, dự án sống lâu**. Thước đo: test luật quan trọng nhất có phải bật Spring không?

| Kiểu | Hợp với | Chi phí đầu |
| --- | --- | --- |
| Layered | CRUD, dự án nhỏ | Thấp |
| Hexagonal | Nhiều kênh vào ra | Trung bình |
| Onion, clean | Nghiệp vụ phức tạp | Trung bình đến cao |
| Functional core | Luật tính toán nặng | Tuỳ kỹ năng team |

### Ghi nhớ
- Hexagonal, onion, clean: domain trong, hạ tầng ngoài.
- Interface ở trong, cài đặt ở ngoài.
- Giữ quy tắc phụ thuộc bằng ArchUnit trong CI.
- Truyền `Clock` thay vì gọi `Instant.now()` trong luật.
### Điểm phỏng vấn
- Dependency Inversion khác Injection? → Inversion: interface đặt đâu; Injection: ai tạo, nối object.
- Domain lưu dữ liệu không phụ thuộc DB? → Interface repository ở trong, adapter JPA ở ngoài.
- Khi nào không dùng clean? → Dự án nhỏ, ngắn hạn, gần như chỉ CRUD.
### Lỗi thường gặp
- "Layered" nhưng entity JPA đi xuyên mọi tầng, ra thẳng JSON.
- Đặt DTO trong domain model; DTO thuộc ranh giới use case.
- Nới quy tắc ArchUnit cho cả codebase thay vì loại trừ composition root.
::::

Dự án Spring Boot chạy được ba năm. Package `service` có 80 class gọi chéo nhau, entity JPA đi thẳng ra JSON. Công ty đổi cổng thanh toán từ VNPay sang Momo, PR chạm 23 file. Có bạn muốn viết unit test cho luật giảm giá, và để chạy được test đó phải dựng cả database.

Nhìn từng class thì không thấy ai làm gì quá đáng. Chỉ là chưa bao giờ có quy định cái gì được phép biết tới cái gì. Muốn biết dự án của mình có đang như vậy không, chọn luật nghiệp vụ quan trọng nhất rồi viết unit test cho nó. Nếu phải bật Spring hay database thì có.

## Gọi xuống, import đi lên

Trong kiểu layered quen thuộc, controller gọi service, service gọi repository. Các dòng `import` cũng đi đúng theo hướng đó, nên service biết tới JPA.

Hai hướng này tách ra được. Để interface `OrderRepository` nằm cạnh phần nghiệp vụ, còn class dùng JPA ở ngoài implement nó. Lúc chạy, service vẫn gọi xuống database. Trong source thì ngược lại, phần database phải import phần nghiệp vụ.

```java
public interface PaymentGateway {                   // port ra, nằm trong core
    PaymentLink createLink(OrderId id, Money amount);
}

public class PlaceOrderService implements PlaceOrderUseCase {
    private final OrderRepository orders;           // interface, cũng ở trong core
    private final PaymentGateway payments;
    public PlaceOrderService(OrderRepository orders, PaymentGateway payments) {
        this.orders = orders; this.payments = payments;
    }
    @Override
    public PlaceOrderResult place(PlaceOrderCommand cmd) {
        Order order = Order.place(cmd.customerId(), cmd.lines());   // luật nghiệp vụ trong domain
        orders.save(order);
        return new PlaceOrderResult(order.id(), payments.createLink(order.id(), order.total()));
    }
}

// Test: repository trong bộ nhớ + gateway giả, vài mili giây, không database
var service = new PlaceOrderService(new InMemoryOrders(), (id, amt) -> new PaymentLink("http://fake"));
```

Dòng cuối là cái được lớn nhất: tạo service bằng `new`, đưa bản giả vào, test xong trong vài mili giây. Sang Momo thì viết thêm một class `MomoPaymentGateway`, không phải mở lại `PlaceOrderService`.

Cách đảo hướng import này tên là Dependency Inversion, hay bị lẫn với Dependency Injection vì tên gần giống nhau. Injection là chuyện ai tạo object rồi đưa vào. Inject thẳng `JpaOrderRepository` vào service thì có injection mà chưa hề đảo gì.

## Ba cái tên, một luật

```mermaid
flowchart LR
  WEB["REST controller"] --> IN["Port vào: PlaceOrderUseCase"]
  KAFKA["Kafka consumer"] --> IN
  IN --> APP["Ứng dụng + domain"]
  APP --> OUT["Port ra: PaymentGateway"]
  VNPAY["VNPay adapter"] -.->|"implements"| OUT
```

Hexagonal gọi interface ở trong là port, class cắm vào nó là adapter. REST, Kafka hay một cái test đều đi vào qua cùng một port. Phía bên kia, VNPay và database là adapter cho các port ra. Onion và clean vẽ thành những vòng tròn, đặt tên cho từng vòng, còn luật thì như nhau: import chỉ được hướng vào trong.

Thứ hay lọt qua ranh giới nhất là entity JPA. Để nó ra tới JSON thì thêm một cột là API đổi theo, và lúc chuyển sang JSON mà chạm vào quan hệ lazy thì dễ gặp `LazyInitializationException`. Theo kiểu nào cũng nên giữ mức tối thiểu này: controller nhận và trả DTO, entity không ra khỏi tầng service.

## Dự án nào thì đáng

Port với mapper đều là code phải viết và phải nuôi. Team một tới ba người, gần như chỉ CRUD, dùng một hai năm thì layered với DTO là đủ. Dựng hexagonal ở đó, phần lớn interface chỉ gọi chuyển tiếp cho nhau.

Khi một module bắt đầu có luật, mình kéo interface repository vào phía nghiệp vụ và chia package theo tính năng. Bước này rẻ, làm từng module được, sau này muốn đi tiếp cũng không phải viết lại. Hexagonal đủ bộ thì để dành cho chỗ nhiều luật như đặt chỗ, tính giá, thanh toán, có nhiều đường vào và sẽ sống nhiều năm. Chia phần nghiệp vụ đó ra sao thì xem [phần 2](https://steelreed.com/posts/ddd-va-cau-truc-package/).

Dù chọn gì, hãy truyền `Clock` vào thay vì gọi `Instant.now()` bên trong luật. Việc này mất vài phút, và luật thành hàm thuần, test không cần mock.

## Để máy canh dòng import

Một dòng `import` sai trong PR 40 file rất dễ trôi qua mắt người duyệt. ArchUnit đọc bytecode và chạy như unit test:

```java
noClasses().that().resideInAPackage("..domain..")
    .should().dependOnClassesThat()
    .resideInAnyPackage("..adapter..", "org.springframework..", "jakarta.persistence..")
    .check(classes);
```

Có luật này trong CI thì AI hay người viết cũng bị chặn như nhau. Đừng thấy đỏ là nới luật cho cả codebase; class cấu hình, nơi ráp mọi thứ lại, thì loại trừ riêng nó.

## Bài tập

### Bài 1: Duyệt use case "clean"

AI tạo đủ package `domain`, `application`, `adapter` và mô tả "đã theo clean architecture". Đây là một class trong `application`. Có vấn đề gì, luật ArchUnit nào bắt được, và sửa thế nào?

```java
@Service
@RequiredArgsConstructor
public class ApplyDiscountService {
    private final JpaCouponRepository coupons;     // Spring Data, package adapter.persistence
    public BigDecimal apply(String code, BigDecimal total) {
        CouponEntity c = coupons.findByCode(code).orElseThrow();
        return total.subtract(total.multiply(c.getPercent()));
    }
}
```

::::deep[Lời giải Bài 1]
Class này import thẳng `JpaCouponRepository` và `CouponEntity` ở vòng ngoài. Package thì đủ mà không có gì được tách ra, test luật giảm giá vẫn phải có JPA. Luật lại nằm ở service, và chưa ai kiểm coupon hết hạn hay phần trăm quá lớn.

Luật `noClasses().that().resideInAPackage("..application..").should().dependOnClassesThat().resideInAPackage("..adapter..")` sẽ đỏ.

Sửa: khai port `CouponRepository` ở phía nghiệp vụ, trả về `Coupon` của domain. Adapter JPA implement nó và đổi entity sang domain. Luật thành `coupon.applyTo(total, today)`, test bằng `new`.
::::

### Bài 2: Chọn kiến trúc

Hai dự án. (A) Công cụ nội bộ quản lý danh mục sản phẩm, 2 dev, gần như CRUD, dùng 1 năm. (B) Hệ đặt phòng có giá theo mùa, giữ chỗ, hoàn tiền, 3 team, nhận đặt qua REST, Kafka và batch. AI đề xuất clean architecture cho cả hai "cho thống nhất". Bạn chọn gì cho từng dự án?

::::deep[Lời giải Bài 2]
Dự án A: layered gọn, package theo tính năng, DTO ở ranh giới. Clean ở đây chỉ thêm interface và mapper chuyển tiếp, vì không có luật nào để bảo vệ.

Dự án B: hexagonal hoặc clean. Nhiều luật cần test nhanh, REST, Kafka và batch cùng gọi một use case, ba team cần ranh giới rõ, và nhà cung cấp thanh toán có thể đổi.

"Cho thống nhất" không đủ làm lý do. A mà lớn lên thì kéo dần interface repository vào trong, không phải viết lại.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| layered architecture | /ˈleɪəd ˈɑːkɪtektʃə/ | kiến trúc phân tầng | "A layered architecture is fine for CRUD, but the domain ends up depending on persistence." |
| ports and adapters | /pɔːts ənd əˈdæptəz/ | cổng và bộ chuyển đổi | "With ports and adapters, the core only knows interfaces it owns." |
| driving side | /ˈdraɪvɪŋ saɪd/ | phía gọi vào ứng dụng | "Controllers and tests sit on the driving side." |
| driven side | /ˈdrɪvn saɪd/ | phía ứng dụng gọi ra | "The database and payment gateway are on the driven side." |
| dependency rule | /dɪˈpendənsi ruːl/ | quy tắc phụ thuộc hướng vào trong | "The one rule we never break is the dependency rule." |
| dependency inversion | /dɪˈpendənsi ɪnˈvɜːʃn/ | đảo ngược phụ thuộc | "Dependency inversion lets the repository interface live next to the domain." |
| composition root | /ˌkɒmpəˈzɪʃn ruːt/ | nơi lắp ráp mọi object | "Only the composition root is allowed to know every implementation." |
| boundary | /ˈbaʊndri/ | ranh giới | "Data crosses the boundary as simple DTOs, never as entities." |
| pure function | /pjʊə ˈfʌŋkʃn/ | hàm thuần | "Pricing rules are pure functions, so unit tests need no mocks." |
