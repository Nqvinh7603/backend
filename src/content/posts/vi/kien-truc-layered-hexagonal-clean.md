---
title: "Kiến trúc codebase: layered, hexagonal, onion, clean và functional core"
description: "Năm cách tổ chức code backend và một ý chung đứng sau: hướng phụ thuộc. Layered đóng/mở, port và adapter, domain ở tâm, dependency rule, DTO ở ranh giới, repository interface bên trong, pure core với I/O ở rìa. Kèm cách chọn theo quy mô dự án và cách kiểm tra tự động bằng ArchUnit."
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
```mermaid
flowchart LR
  WEB["REST controller"] --> IN["Port vào: PlaceOrderUseCase"]
  KAFKA["Kafka consumer"] --> IN
  IN --> APP["Ứng dụng + domain"]
  APP --> OUT["Port ra: PaymentGateway"]
  VNPAY["VNPay adapter"] -.->|"implements"| OUT
```

- Luồng gọi (lúc chạy) và hướng phụ thuộc (ai `import` ai) khác nhau; **Dependency Inversion** cho chúng ngược chiều.
- **Layered**: tầng ngang, request đi từ trên xuống, nghiệp vụ phụ thuộc persistence.
- **Hexagonal**, onion, clean là một ý: domain ở trong, interface ở trong, cài đặt ở ngoài.
- Dữ liệu qua ranh giới bằng DTO, command, result, không bằng entity JPA.
- Clean hay hexagonal tốn interface và mapper, chỉ đáng khi nghiệp vụ nhiều, dự án sống lâu.

**Đọc tiếp nếu:** unit test một luật giảm giá của bạn phải dựng cả database, hoặc package `service` đã có 80 class gọi chéo nhau.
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

## 1. Vấn đề

Dự án Spring Boot chạy ba năm: package `service` **80 class** gọi chéo nhau, entity JPA đi thẳng ra JSON, và muốn unit test luật giảm giá phải dựng cả database. Đổi cổng thanh toán từ VNPay sang Momo chạm **23 file**. Nguyên nhân: không có quy tắc cái gì được phụ thuộc vào cái gì.

## 2. Ý chính

**Luồng điều khiển** là thứ tự code chạy: controller → service → database. **Hướng phụ thuộc** là A `import` B. Layered cho hai hướng trùng nhau. Đặt interface ở **phía nghiệp vụ** thì adapter database phải import interface đó: phụ thuộc đảo chiều, nghiệp vụ không còn biết JPA.

Hexagonal: thiết bị quy định hình ổ cắm (**port**), ai muốn cắm thì làm phích cho vừa (**adapter**). Onion và clean cùng quy tắc: phụ thuộc chỉ hướng vào trong.

| Kiến trúc | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Layered + DTO ở ranh giới | team 1–3 người, gần như CRUD, vòng đời ngắn | nhiều luật nghiệp vụ, nhiều kênh vào ra |
| Package theo tính năng + interface repository ở trong | module bắt đầu lớn, muốn rẻ và nâng cấp dần | |
| Hexagonal / clean | luật nghiệp vụ nhiều (đặt chỗ, giá, thanh toán), sống nhiều năm, nhiều kênh | CRUD thuần: interface và mapper chỉ là code chuyển tiếp |

Dependency **Inversion** (interface đặt ở đâu) khác Dependency **Injection** (ai tạo và nối object): inject `JpaOrderRepository` là DI mà không DIP. Thước đo: unit test luật quan trọng nhất phải bật Spring hay database là kiến trúc đang cản bạn.

### 2.1 Layered hỏng ở đâu trong Spring?

"Layered" trong Spring thường không có cô lập thật vì entity JPA đi xuyên mọi tầng: thêm cột là đổi JSON, quan hệ lazy gây `LazyInitializationException`. Tối thiểu: controller chỉ nhận và trả DTO; entity không ra khỏi tầng service. 

## 3. Trong Java

Use case chỉ biết port; test không cần Spring.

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

Adapter `VnpayPaymentGateway` nằm ở vòng ngoài; đổi sang Momo là thêm một adapter. Go đặt interface ở package dùng nó.

::::deep[Functional core và giữ kiến trúc bằng ArchUnit]
- **Functional core**: luật nghiệp vụ là hàm thuần nhận dữ liệu, trả quyết định; lớp vỏ đọc trước, gọi core, ghi sau. Ví dụ `CancelDecision decideCancel(Ride ride, Instant now)` không gọi repository hay `Instant.now()`; unit test không cần mock. Truyền `Clock` thay vì gọi `Instant.now()` là bước đầu tiên.
- Record, sealed interface và pattern matching của Java 21 đủ để viết phần lớn luật nghiệp vụ dạng hàm thuần, kể cả trong codebase hexagonal.
- Review bằng mắt dễ sót một dòng `import`. **ArchUnit** đọc bytecode và kiểm quy tắc như unit test: `noClasses().that().resideInAPackage("..domain..").should().dependOnClassesThat().resideInAnyPackage("..adapter..", "org.springframework..", "jakarta.persistence..")`.
- **Spring Modulith**: module là package cấp cao nhất, chỉ gọi nhau qua API công khai; `@ApplicationModuleTest` test từng module.
- DTO thuộc ranh giới use case (command, result) hay adapter web (request, response JSON), không thuộc domain model.
::::

## 4. Làm việc với AI

**Giao cho AI:** test ArchUnit cho quy tắc phụ thuộc, mapper DTO ↔ domain, adapter mới cho một port có sẵn.

**Tự kiểm trong code AI viết:**

- [ ] Controller không nhận hay trả `@Entity`.
- [ ] Package domain không import Spring, JPA, adapter.
- [ ] Interface repository và gateway nằm phía nghiệp vụ; cài đặt ở adapter.
- [ ] Use case test được bằng `new` với bản giả, không bật Spring.
- [ ] Có test ArchUnit trong CI giữ các quy tắc trên.

## 5. Bài tập

### Bài 1: Duyệt use case "clean"

AI tạo đủ package `domain`, `application`, `adapter`, mô tả "đã theo clean architecture". Trong `application`:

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

Tìm vấn đề, nêu test ArchUnit bắt được, sửa.

::::deep[Lời giải Bài 1]
- Use case import thẳng `JpaCouponRepository` và `CouponEntity` ở vòng ngoài: vi phạm quy tắc phụ thuộc. Có đủ package nhưng không có cô lập; unit test luật giảm giá vẫn phải có JPA.
- Luật giảm giá nằm ở service, không ở domain; và chưa kiểm coupon hết hạn hay giới hạn phần trăm.

ArchUnit: `noClasses().that().resideInAPackage("..application..").should().dependOnClassesThat().resideInAPackage("..adapter..")`: đỏ.

Sửa: port `CouponRepository` trong core trả domain `Coupon`; adapter JPA implement nó và map entity sang domain. Luật `coupon.applyTo(total, today)` nằm trong `Coupon`, test bằng `new` không cần database.
::::

### Bài 2: Chọn kiến trúc

Hai dự án: (A) công cụ nội bộ quản lý danh mục sản phẩm, 2 dev, gần như CRUD, dùng 1 năm; (B) hệ đặt phòng có giá theo mùa, giữ chỗ, hoàn tiền, 3 team, nhận đặt qua REST, Kafka và batch. AI đề xuất clean architecture cho cả hai "cho thống nhất". Chọn cho từng dự án.

::::deep[Lời giải Bài 2]
- **(A)**: layered gọn, package theo tính năng, DTO ở ranh giới. Clean ở đây chỉ thêm interface và mapper chuyển tiếp, không có luật nghiệp vụ để bảo vệ.
- **(B)**: hexagonal/clean. Nhiều luật nghiệp vụ cần test nhanh, nhiều kênh vào (REST, Kafka, batch cùng gọi một use case), nhiều team cần ranh giới rõ, sẽ đổi nhà cung cấp thanh toán.

"Thống nhất" không phải lý do: chọn theo driver của từng dự án. (A) lớn lên thì nâng dần bằng interface repository ở trong, không phải viết lại.
::::

## Tóm tắt

- Luồng gọi và hướng phụ thuộc khác nhau; DIP cho chúng ngược chiều.
- Hexagonal, onion, clean: interface ở trong, cài đặt ở ngoài.
- Không để entity JPA đi qua ranh giới; dùng DTO, command, result.
- Chọn kiến trúc theo lượng nghiệp vụ và tuổi thọ dự án, không theo trào lưu.
- Giữ quy tắc phụ thuộc bằng test ArchUnit trong CI.

Đọc thêm: [Phần 2: DDD và cấu trúc package](/posts/ddd-va-cau-truc-package).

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
