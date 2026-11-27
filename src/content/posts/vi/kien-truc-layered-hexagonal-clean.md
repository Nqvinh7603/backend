---
title: "Kiến trúc codebase: layered, hexagonal, onion, clean và functional core"
description: "Năm cách tổ chức code backend và một ý chung đứng sau: hướng phụ thuộc. Layered đóng/mở, port và adapter, domain ở tâm, dependency rule, DTO ở ranh giới, repository interface bên trong, pure core với I/O ở rìa. Kèm cách chọn theo quy mô dự án và cách kiểm tra tự động bằng ArchUnit."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [layered-architecture, hexagonal-architecture, clean-architecture, dependency-inversion, ports-and-adapters, archunit]
---

> Cụm bài **Kiến trúc codebase**: **1. Layered, hexagonal, onion, clean** · [2. DDD và cấu trúc package](/posts/ddd-va-cau-truc-package)

Dự án Spring Boot chạy ba năm thường có package `service` 80 class gọi chéo nhau, entity JPA đi thẳng ra JSON, và muốn unit test một luật giảm giá phải dựng cả database. Nguyên nhân: không có quy tắc **cái gì được phụ thuộc vào cái gì**. Nên đọc trước [IoC và Dependency Injection](/posts/ioc-va-dependency-injection) và [Adapter và Factory pattern](/posts/adapter-va-factory-pattern).

:::summary
- Luồng gọi (lúc chạy) và hướng phụ thuộc (ai `import` ai) khác nhau; Dependency Inversion cho chúng ngược chiều.
- Layered: tầng ngang, request đi từ trên xuống, nghiệp vụ phụ thuộc persistence.
- Hexagonal, onion, clean là một ý: domain ở trong, **interface ở trong, cài đặt ở ngoài**.
- Dữ liệu qua ranh giới bằng DTO/command/result, không bằng entity JPA.
- Functional core: luật nghiệp vụ là hàm thuần, I/O ở lớp vỏ; unit test không cần mock.
- Clean/hexagonal tốn interface và mapper, chỉ đáng khi nghiệp vụ nhiều, dự án sống lâu.
- Bẫy số 1: "layered" nhưng entity JPA đi xuyên mọi tầng, nên không có cô lập thật.

**Hình dung:** domain là thiết bị điện, port là ổ cắm do thiết bị quy định, adapter là phích cắm của từng nhà cung cấp; đổi nhà cung cấp là đổi phích.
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

## 1. Luồng điều khiển và hướng phụ thuộc

**Ý chính:** code chạy từ nghiệp vụ tới database, nhưng đặt interface ở phía nghiệp vụ thì database quay lại phụ thuộc nghiệp vụ.

**Luồng điều khiển** là thứ tự code chạy; **hướng phụ thuộc** là A `import` B, phải biên dịch lại khi B đổi. Layered cho hai hướng trùng nhau; các kiến trúc sau tách chúng bằng **Dependency Inversion Principle** (chữ D trong SOLID).

```mermaid
flowchart LR
  subgraph Truyền thống
    S1[OrderService] -->|gọi và import| R1[JpaOrderRepository]
  end
  subgraph Đảo ngược
    S2[OrderService] -->|gọi| P[OrderRepository interface]
    A2[JpaOrderRepositoryAdapter] -->|implements| P
  end
```

Bên phải, `OrderService` chỉ biết `OrderRepository`, interface **nằm cùng phía với nó**; adapter JPA mới phải biết interface đó.

:::tradeoff[Dependency Inversion khác Dependency Injection]{level=mid}
- **Inversion** (nguyên lý): interface đặt ở đâu, ai import ai; abstraction thuộc phía cấp cao.
- **Injection** (kỹ thuật): ai tạo và nối object; nhận dependency qua constructor thay vì tự `new`. Inject `JpaOrderRepository` (class cụ thể) là DI mà không DIP.
:::

::::deep[DIP và DI đi cùng nhau thế nào]
- Theo DIP, module cấp cao và cấp thấp cùng phụ thuộc abstraction.
- DIP mà không cần container: tự `new` adapter ở hàm `main` rồi truyền vào.
- Thực tế chúng đi cùng nhau: DIP quyết định hình dạng phụ thuộc, DI (Spring) lắp ráp ở composition root (nơi duy nhất tạo và nối mọi object).
- Flow of control: HTTP vào controller, controller gọi logic nghiệp vụ, logic gọi database. Dependency direction: A biết tên B.
- Lúc chạy, `OrderService` vẫn gọi tới lưu trữ; kết quả vẫn đi ngược ra controller.
::::

## 2. Layered architecture

**Ý chính:** tầng ngang, request đi từ trên xuống không nhảy cóc; đơn giản, nhưng database thành trung tâm thiết kế.

### 2.1. Ý tưởng

Kinh điển có bốn tầng: presentation, business, persistence, database. Quy tắc chính là **tầng đóng** (closed layer): controller phải qua service, nên đổi cách lưu trữ chỉ chạm tầng persistence (**cô lập tầng**).

```mermaid
flowchart TB
  P[Presentation: controller, DTO] --> B[Business: service]
  B --> PE[Persistence: repository]
  PE --> D[(Database)]
```

### 2.2. Tầng mở

**Tầng mở** (open layer) là tầng request được phép bỏ qua: ngoại lệ có chủ ý, phải ghi rõ trong tài liệu kiến trúc.

::::deep[Tầng mở: cho phép request bỏ qua một tầng dùng chung]
Vấn đề: tầng business có nhiều thành phần dùng chung (gửi email, định dạng tiền, kiểm tra quyền). Để chung tầng thì service gọi chéo nhau lộn xộn.

Giải pháp là thêm một **tầng services dùng chung** và đánh dấu nó **mở** (open layer): tầng business được gọi nó, nhưng request cũng được **bỏ qua** nó để đi thẳng xuống persistence. Tầng mở là ngoại lệ có chủ ý, phải ghi rõ trong tài liệu kiến trúc. Nếu không, sau vài tháng mọi tầng đều "mở" và quy tắc mất nghĩa.
::::

### 2.3. Ưu và nhược

Ưu: ai cũng hiểu, Spring Boot gần như mặc định; test từng tầng bằng cách mock tầng dưới.

| Nhược | Cụ thể |
| --- | --- |
| Nghiệp vụ phụ thuộc persistence | Service import entity JPA và repository Spring Data; test luật giảm giá phải có JPA |
| Chia theo kỹ thuật | Một tính năng chạm cả `controller`, `service`, `repository`; khó cho **người**, không phải cho runtime |
| **Sinkhole** | Request xuyên các tầng mà không tầng nào làm gì: tầng đó thừa cho use case đó |

:::pitfall["Layered" trong Spring thường không có cô lập thật vì entity JPA đi xuyên mọi tầng]{level=mid}
Controller trả `@Entity` thì cả ba tầng dính schema: thêm cột là đổi JSON, quan hệ lazy gây `LazyInitializationException`. Tối thiểu: controller chỉ nhận/trả DTO (record), entity không ra khỏi tầng service.
:::

::::deep[Chi tiết layered]
- Tầng presentation gồm controller và DTO, business là service, persistence là repository. Số tầng không cố định: app nhỏ gộp bớt, app lớn thêm vào.
- Nhược điểm hay được nêu là "khó mở rộng" và "các tầng phụ thuộc lẫn nhau"; "khó mở rộng" nghĩa là nhiều team sửa cùng package. Sinkhole (service chỉ gọi lại repository) không sai, chỉ là dấu hiệu.
- Controller nhận và trả entity, service sửa, repository lưu. Serialize entity có quan hệ lazy còn có thể lộ dữ liệu. Đổi tên field JSON là đổi tên cột; dữ liệu lộ ra có thể là mật khẩu, quan hệ nội bộ. DTO là object chỉ chở dữ liệu, map ở ranh giới.
::::

## 3. Hexagonal architecture (ports and adapters)

**Ý chính:** ứng dụng tự định nghĩa interface (port), công nghệ cắm vào bằng adapter; đổi công nghệ không đụng core.

### 3.1. Ý tưởng

Alistair Cockburn đề xuất năm 2005: thiết bị quy định hình ổ cắm, ai muốn cắm vào thì làm phích cho vừa.

| Phía | Gồm | Port | Adapter |
| --- | --- | --- | --- |
| **Driving** (gọi vào) | HTTP, consumer Kafka, CLI, job, **test** | Use case (`PlaceOrderUseCase`) | Controller gọi interface đó |
| **Driven** (gọi ra) | Database, broker, API thanh toán, email | Thứ app cần (`OrderRepository`, `PaymentGateway`) | Cài đặt bằng JPA, Kafka, HTTP client |

```mermaid
flowchart LR
  WEB[REST controller] --> IN[Port vào: PlaceOrderUseCase]
  KAFKA[Kafka consumer] --> IN
  TEST[Test] --> IN
  IN --> APP[Ứng dụng]
  APP --> OUT1[Port ra: OrderRepository]
  APP --> OUT2[Port ra: PaymentGateway]
  JPA[JPA adapter] -.implements.-> OUT1
  VNPAY[VNPay adapter] -.implements.-> OUT2
```

Số sáu của lục giác không có ý nghĩa gì: chỉ để vẽ nhiều cạnh và thoát hình ảnh "trên/dưới" của layered.

### 3.2. Ví dụ ngắn

```java
// ứng dụng: chỉ biết port
public interface PaymentGateway {                   // port ra, nằm trong core
    PaymentLink createLink(OrderId id, Money amount);
}

public class PlaceOrderService implements PlaceOrderUseCase {
    private final OrderRepository orders;
    private final PaymentGateway payments;

    public PlaceOrderService(OrderRepository orders, PaymentGateway payments) {
        this.orders = orders;
        this.payments = payments;
    }

    @Override
    public PlaceOrderResult place(PlaceOrderCommand cmd) {
        Order order = Order.place(cmd.customerId(), cmd.lines());   // luật nghiệp vụ trong domain
        orders.save(order);
        return new PlaceOrderResult(order.id(), payments.createLink(order.id(), order.total()));
    }
}

// adapter: biết port và biết công nghệ
@Component
class VnpayPaymentGateway implements PaymentGateway {
    private final RestClient http;
    VnpayPaymentGateway(RestClient http) { this.http = http; }
    public PaymentLink createLink(OrderId id, Money amount) { /* ký tham số, gọi VNPay */ return null; }
}
```

Test `PlaceOrderService` chỉ cần một `PaymentGateway` giả (lambda hoặc class 3 dòng) và repository trong bộ nhớ: không Spring, không database, vài mili giây.

### 3.3. Ưu và nhược

- **Ưu**: lỏng lẻo, core test độc lập, đổi adapter dễ (đổi cổng thanh toán, thêm kênh GraphQL hay Kafka).
- **Nhược**: nhiều interface và mapping hơn; với CRUD gần như toàn code chuyển tiếp.

::::deep[Hexagonal ngoài đời]
- Netflix từng kể họ chuyển nguồn dữ liệu từ một monolith sang microservice mà chỉ phải viết adapter mới.
- Nhược điểm khác: phải học. CRUD là thêm, đọc, sửa, xoá. Ưu điểm gọi đúng tên là loose coupling.
::::

## 4. Onion architecture

**Ý chính:** vòng tròn đồng tâm, domain model ở tâm, phụ thuộc chỉ hướng vào tâm; onion bổ sung phần bên trong mà hexagonal bỏ ngỏ.

Jeffrey Palermo đề xuất năm 2008, giải hai vấn đề của layered: tầng phụ thuộc chuỗi, và nghiệp vụ dính hạ tầng.

```mermaid
flowchart TB
  UI[Vòng ngoài: UI, Infrastructure, Tests] --> AS[Application Services]
  AS --> DS[Domain Services]
  DS --> DM[Domain Model]
```

| Vòng | Chứa |
| --- | --- |
| **Domain Model** (tâm) | Entity, value object, luật nghiệp vụ; không phụ thuộc gì |
| **Domain Services** | Luật liên quan nhiều entity, và **interface** của repository |
| **Application Services** | Điều phối use case |
| **Vòng ngoài** | UI, hạ tầng, test: nơi cài đặt các interface ở trong |

Database không còn là đáy chồng tầng mà là chi tiết ở vòng ngoài.

::::deep[Onion so với hexagonal]
- Không gì ở vòng trong biết bất cứ thứ gì ở vòng ngoài. Hạ tầng gồm database, file, API ngoài.
- Hexagonal chỉ nói về ranh giới trong/ngoài và port/adapter, không nói gì về bên trong lục giác; onion bổ sung đúng phần đó. Onion là một bước tiến của layered.
- Ưu: nghiệp vụ là trung tâm, lỏng lẻo, dễ test. Nhược: phức tạp hơn, phải học, và dễ "làm đủ vòng" cho cả tính năng không có nghiệp vụ gì.
::::

## 5. Clean architecture

**Ý chính:** gom hexagonal và onion vào một hình với một quy tắc: phụ thuộc chỉ hướng vào trong.

### 5.1. Đóng gói lại, không phát minh mới

Robert C. Martin (2012) tổng hợp thành bốn vòng: **Entities** (luật cốt lõi, ít đổi nhất), **Use cases** (luật của ứng dụng), **Interface adapters** (controller, presenter, gateway), **Frameworks and drivers** (web, database, UI). **Không bao giờ vi phạm dependency rule**; số vòng không cố định.

::::deep[Hình Explicit Architecture của Herberto Graça và factory cho adapter]
Hình "Explicit Architecture" của Herberto Graça ghép tất cả lại: adapter chủ động bên trái, adapter bị động bên phải, port ở ranh giới, application layer và domain layer bên trong, thêm command bus, query bus, event bus. Nó là bản đồ tham khảo, không phải mẫu phải làm theo; chính tác giả ghi "hiểu hết, nhưng chỉ dùng thứ bạn cần".

Một ý hay gặp là "tạo factory cho adapter của một service": có một nơi (cấu hình bean của Spring, hoặc một factory) quyết định cắm adapter nào vào port nào. Ví dụ chọn theo môi trường: `FakePaymentGateway` cho test, `VnpayPaymentGateway` cho production.
::::

::::deep[Bốn vòng của clean architecture]
- Entities là luật nghiệp vụ cốt lõi của doanh nghiệp. Use cases điều phối entity cho từng tình huống. Interface adapters chuyển dữ liệu giữa dạng tiện cho use case và dạng tiện cho bên ngoài. Frameworks and drivers còn gồm thiết bị.
- Robert C. Martin tổng hợp hexagonal, onion và vài kiến trúc khác. Dependency rule là toàn bộ kiến trúc; mọi thứ khác là chi tiết. Bốn vòng chỉ là ví dụ.
::::

### 5.2. Vượt ranh giới: hai bài toán

| Bài toán | Giải |
| --- | --- |
| Controller trả entity ra JSON: web phụ thuộc chi tiết vòng trong | Use case nhận `Command`, trả `Result` do **chính nó định nghĩa**; controller map HTTP ↔ command/result |
| Use case gọi thẳng `JpaBookingRepository`: vi phạm quy tắc | **Interface repository ở vòng trong**, cài đặt ở vòng ngoài; Spring inject lúc chạy (hình đảo ngược ở mục 1) |

::::deep[Chi tiết hai bài toán: DTO đặt ở đâu, code adapter JPA, tách domain model khỏi entity JPA]
:::pitfall[Hay gặp câu "dùng DTO trong domain layer": DTO thuộc ranh giới use case, không thuộc domain model]{level=mid}
Domain model (entity, value object, aggregate) không nên biết DTO nào tồn tại. DTO nằm trong package domain thì domain bắt đầu bị định hình theo nhu cầu hiển thị của API.

- Command/result của use case nằm ở tầng application (port vào); request/response JSON nằm ở adapter web.
- Có hai lớp map: HTTP ↔ command/result ở controller, command ↔ domain ở use case.

Một cách bố trí hay gặp đặt `dto/request`, `dto/response` trong `domain/...`: chạy được, nhưng là chỗ đầu tiên nên dời khi codebase lớn.
:::

```java
// vòng trong: package booking.domain.port
public interface BookingRepository {
    Optional<Booking> findById(BookingId id);
    void save(Booking booking);
}

// vòng ngoài: package booking.adapter.out.persistence
@Repository
class JpaBookingRepositoryAdapter implements BookingRepository {
    private final SpringDataBookingJpa jpa;          // interface Spring Data, chỉ adapter biết
    private final BookingEntityMapper mapper;
    JpaBookingRepositoryAdapter(SpringDataBookingJpa jpa, BookingEntityMapper mapper) { this.jpa = jpa; this.mapper = mapper; }

    public Optional<Booking> findById(BookingId id) { return jpa.findById(id.value()).map(mapper::toDomain); }
    public void save(Booking booking) { jpa.save(mapper.toEntity(booking)); }
}
```

:::tradeoff[Domain model tách khỏi entity JPA hay dùng chung một class]{level=senior}
- **Tách** (domain `Booking` thuần + `BookingJpaEntity` + mapper): domain không dính annotation, không bị ép constructor rỗng, setter, field mutable; đổi schema không đụng domain. Giá: thêm mapper cho mỗi aggregate, mất dirty checking (JPA tự phát hiện field đã đổi) và lazy loading tự nhiên, phải tự lo optimistic lock version qua mapper.
- **Dùng chung** (domain class mang `@Entity`): ít code, tận dụng hết JPA. Giá: domain phụ thuộc `jakarta.persistence`, luật của JPA (proxy, `equals`/`hashCode`, constructor không tham số) rò vào thiết kế domain.
- Thực dụng: dùng chung khi domain mỏng và ổn định; tách cho aggregate có nhiều luật nghiệp vụ hoặc khi schema và model khác nhau nhiều. Quan trọng hơn cả là **interface repository** nằm ở trong, kể cả khi entity dùng chung.
:::
::::

### 5.3. Khi nào dùng clean architecture

Chọn theo [architectural driver](/posts/kien-truc-phan-mem-thuc-dung-architectural-driver), không theo trào lưu.

:::tradeoff[Có nên áp dụng clean/hexagonal cho dự án này không]{level=mid}
- **Nên**: nhiều luật nghiệp vụ (đặt chỗ, thanh toán, giá), sống nhiều năm, nhiều team hoặc nhiều kênh vào/ra.
- **Không nên**: team 1–3 người, vòng đời ngắn, gần như chỉ CRUD. Layered gọn với DTO ở ranh giới là đủ.
- **Ở giữa**: package theo tính năng + interface repository ở trong + DTO ở ranh giới; rẻ, và nâng lên ports and adapters được mà không viết lại.
- Thước đo: unit test luật quan trọng nhất phải bật Spring hoặc database là kiến trúc đang cản bạn.
:::

::::deep[Ưu nhược đầy đủ của clean architecture]
- Ưu điểm thường nêu: độc lập với framework, database, dịch vụ ngoài; dễ bảo trì và cộng tác; dễ test; linh hoạt; dễ mở rộng. Nhược: mất thời gian dựng; framework buộc phải phá quy tắc ở vài chỗ; dễ làm sai (tạo đủ tầng nhưng logic vẫn nằm ở controller). Chỗ phá quy tắc thường là annotation Spring, JPA. Nhược khác: phức tạp, phải học.
- Driver gồm luật nghiệp vụ, deadline, cỡ team, quality attribute: xem [Kiến trúc phần mềm thực dụng: architectural driver](/posts/kien-truc-phan-mem-thuc-dung-architectural-driver).
- Nên dùng: cả bảo hiểm, team đông, nhiều kênh như REST, Kafka, batch, hay phải đổi nhà cung cấp bên ngoài. Không nên: dự án nhỏ, công cụ nội bộ, thư viện lõi, dịch vụ chỉ chuyển dữ liệu. Ba thói quen "ở giữa" hợp khi một module lớn lên.
::::

## 6. Functional architecture: pure core, I/O ở rìa

**Ý chính:** luật nghiệp vụ là hàm thuần nhận dữ liệu, trả quyết định; lớp vỏ đọc trước, gọi core, rồi ghi.

**Hàm thuần**: cùng input luôn cho cùng output, không side effect, không I/O. Core không gọi ra ngoài; Mark Seemann gọi hình này là "impureim sandwich".

```java
// core thuần: không repository, không clock, không exception vì I/O
record CancelDecision(boolean cancel, String reason) {}

static CancelDecision decideCancel(Ride ride, Instant now) {
    if (ride.status() != RideStatus.WAITING) return new CancelDecision(false, "already " + ride.status());
    if (now.isBefore(ride.createdAt().plus(Duration.ofMinutes(10)))) return new CancelDecision(false, "not due");
    return new CancelDecision(true, "no driver in 10 minutes");
}

// vỏ: đọc, quyết định, ghi
void handleTimeout(RideId id) {
    Ride ride = rides.findById(id).orElseThrow();                 // I/O
    CancelDecision d = decideCancel(ride, clock.instant());        // thuần
    if (d.cancel()) rides.cancelIfWaiting(id, d.reason());         // I/O
}
```

- **Ưu**: **unit test cho core** (không mock), **integration test cho lớp vỏ**; domain cô lập hoàn toàn.
- **Nhược**: chuyển tư duy sang hàm mất thời gian, ít đội làm đúng nghĩa.

::::deep[Core thuần trong Java 21 và vì sao nên truyền `Clock`]
Hàm thuần là deterministic và không sửa trạng thái bên ngoài. I/O ở rìa: đọc database, HTTP trước, ghi kết quả sau; phụ thuộc một chiều. "Impureim sandwich": lớp vỏ không thuần, nhân thuần, lớp vỏ không thuần. Nhược điểm là chuyển từ tư duy hướng đối tượng/mệnh lệnh.

Không cần Haskell hay Scala. Trong Java 21, record + sealed interface + pattern matching đủ để viết phần lớn luật nghiệp vụ dạng hàm thuần, kể cả trong codebase hexagonal: domain service thuần, application service là lớp vỏ.

:::til[Truyền `Clock` thay vì gọi `Instant.now()` là bước đầu tiên để có core thuần]{level=mid}
Luật nghiệp vụ gọi `LocalDate.now()` hay `Instant.now()` bên trong là phụ thuộc ngầm vào đồng hồ hệ thống (và múi giờ của server). Không test được "hết hạn sau 10 phút" mà không chờ thật hay dùng thư viện mock static.

Cách sửa: nhận thời điểm làm tham số (`decide(ride, now)`), hoặc inject `java.time.Clock` vào lớp vỏ và dùng `Clock.fixed(...)` trong test.

Một lỗi hay gặp: một `DateUtil` ở package `infrastructure` được 5 service domain import trực tiếp: vừa là phụ thuộc hướng ra ngoài, vừa là đồng hồ ngầm.
:::
::::

## 7. So sánh nhanh

**Ý chính:** ba kiểu giữa gần như là một; khác chủ yếu ở tên gọi và mức chi tiết bên trong.

| | Layered | Hexagonal | Onion | Clean | Functional core |
| --- | --- | --- | --- | --- | --- |
| Hướng phụ thuộc | Trên xuống dưới | Vào trong qua port | Vào tâm | Vào trong | Vỏ → core |
| Hợp với | CRUD, dự án nhỏ | Nhiều kênh vào/ra | Nghiệp vụ phức tạp | Như onion | Luật tính toán nặng |

::::deep[Bảng so sánh đầy đủ]
| | Layered | Hexagonal | Onion | Clean | Functional core |
| --- | --- | --- | --- | --- | --- |
| Trung tâm | Database ở đáy | Ứng dụng | Domain model | Entities | Hàm thuần |
| Hướng phụ thuộc | Trên xuống dưới | Vào trong qua port | Vào tâm | Vào trong | Vỏ → core |
| Nói gì về bên trong | Các tầng ngang | Không | Domain / domain service / app service | Entities / use cases | Thuần / không thuần |
| Chi phí ban đầu | Thấp | Trung bình | Trung bình | Trung bình–cao | Phụ thuộc kỹ năng team |
| Hợp với | CRUD, dự án nhỏ | Nhiều kênh vào/ra | Nghiệp vụ phức tạp | Như onion | Luật tính toán nặng |
::::

## 8. Giữ kiến trúc bằng test, không bằng review

**Ý chính:** review bằng mắt dễ sót một dòng `import`; biến quy tắc phụ thuộc thành test chạy trong CI.

**ArchUnit** đọc bytecode và kiểm tra quy tắc như unit test ("domain không phụ thuộc adapter, Spring hay JPA"). Với Spring Boot còn có **Spring Modulith**: module chỉ gọi nhau qua API công khai, test từng module bằng `@ApplicationModuleTest`.

::::deep[ArchUnit: code quy tắc, kết quả khi cố tình vi phạm, và bẫy composition root]
Mình chạy các quy tắc này (ArchUnit 1.4.1) trên khung codebase đặt vé ở [phần 2](/posts/ddd-va-cau-truc-package): tất cả qua. Module trong Spring Modulith là package cấp cao nhất dưới package gốc; nó còn sinh tài liệu và sơ đồ module.

```java
@AnalyzeClasses(packages = "com.example.flightbooking")
class ArchitectureTest {

    @ArchTest
    static final ArchRule domainIsPure = noClasses().that().resideInAPackage("..domain..")
        .should().dependOnClassesThat().resideInAnyPackage(
            "..application..", "..adapter..", "org.springframework..", "jakarta.persistence..");

    @ArchTest
    static final ArchRule onion = onionArchitecture()
        .domainModels("..domain.model..")
        .domainServices("..domain.service..", "..domain.port..")
        .applicationServices("..application..")
        .adapter("web", "..adapter.in.web..")
        .adapter("persistence", "..adapter.out.persistence..")
        .ignoreDependency(resideInAPackage("..config.."), DescribedPredicate.alwaysTrue());
}
```

Thêm một class trong `domain.service` có field kiểu `InMemoryBookingRepository` (một adapter) thì quy tắc đầu báo lỗi kèm dòng code:

```text
FAIL domain is framework-free and depends on nothing outward
     Field <...domain.service.LeakyFare.repo> has type <...adapter.out.persistence.InMemoryBookingRepository>
```

:::pitfall[Quy tắc onion của ArchUnit báo lỗi ở composition root nếu không loại trừ nó]{level=mid}
Lần chạy đầu, quy tắc `onionArchitecture()` báo lỗi ở class `Main` (nơi `new` controller, service, adapter rồi nối lại), vì nó nằm ngoài mọi vòng và phụ thuộc vào tất cả.

Composition root (trong Spring là các class `@Configuration` và class `@SpringBootApplication`) **được phép** biết mọi thứ; đó là chỗ duy nhất làm việc này. Đặt chúng vào một package riêng (`..config..`) và loại trừ bằng `ignoreDependency(...)`, đừng nới quy tắc cho cả codebase.
:::
::::

## Bài tập

### Bài 1: chỉ ra vi phạm trong một codebase thật

**Đề:** một dự án có các package `api.rest`, `app`, `domain.<tính năng>.{entity, repository, service, dto}`, `infrastructure.{repository, util}`. Kiểm tra thấy:

- (a) 5 class trong `domain.*.service` import `infrastructure.util.DateUtil`.
- (b) Interface trong `domain.*.repository` kế thừa `JpaRepository`.
- (c) `domain.homestay.repository.HomestayDetailRepository` là interface thuần, implementation nằm ở `infrastructure.repository`.

Đánh giá từng điểm.

::::deep[Lời giải Bài 1: đánh giá ba điểm (a), (b), (c)]
- **(a) Vi phạm rõ ràng**: domain phụ thuộc hướng ra ngoài vào một tiện ích hạ tầng. Sửa: nếu `DateUtil` chỉ là hàm tính toán ngày thuần thì nó thuộc domain (hoặc một package `shared` không phụ thuộc gì), dời vào; nếu nó đọc đồng hồ hệ thống thì thay bằng `Clock` inject vào.
- **(b) Thoả hiệp phổ biến**: domain phụ thuộc Spring Data. Chấp nhận được với dự án nhỏ, nhưng nó kéo theo entity JPA vào domain và làm unit test domain cần Spring. Bước nâng cấp: interface repository thuần trong domain (chỉ các method nghiệp vụ cần), adapter ở infrastructure dùng Spring Data bên trong.
- **(c) Đúng mẫu port/adapter**: interface ở trong, cài đặt ở ngoài. Đây là hình mẫu để áp dụng cho (b).
- Viết một quy tắc ArchUnit `noClasses().that().resideInAPackage("..domain..").should().dependOnClassesThat().resideInAPackage("..infrastructure..")` để (a) không quay lại.
::::

### Bài 2: tách luật nghiệp vụ thành hàm thuần

**Đề:** một service đặt phòng có đoạn kiểm tra: ngày nhận phòng không ở quá khứ (dùng `LocalDate.now()`), số đêm ≤ 365, số khách ≤ sức chứa, giảm 5% nếu ở từ 3 đêm. Tất cả nằm trong một method `@Transactional` cùng với truy vấn khoá lịch phòng và lưu booking. Tách thế nào để unit test luật mà không cần database?

::::deep[Lời giải Bài 2: hàm thuần quote và lớp vỏ @Transactional]
```java
record StayRequest(LocalDate checkIn, LocalDate checkOut, int guests) {}
record Quote(long nights, BigDecimal subtotal, BigDecimal discount, BigDecimal total) {}

sealed interface QuoteResult permits QuoteResult.Ok, QuoteResult.Rejected {
    record Ok(Quote quote) implements QuoteResult {}
    record Rejected(String code) implements QuoteResult {}
}

static QuoteResult quote(StayRequest r, int capacity, List<BigDecimal> nightlyPrices, LocalDate today) {
    if (r.checkIn().isBefore(today)) return new QuoteResult.Rejected("CHECKIN_IN_PAST");
    long nights = ChronoUnit.DAYS.between(r.checkIn(), r.checkOut());
    if (nights <= 0 || nights > 365) return new QuoteResult.Rejected("INVALID_NIGHTS");
    if (r.guests() <= 0 || r.guests() > capacity) return new QuoteResult.Rejected("INVALID_GUESTS");
    if (nightlyPrices.size() != nights) return new QuoteResult.Rejected("NOT_AVAILABLE");
    BigDecimal subtotal = nightlyPrices.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal discount = nights >= 3 ? subtotal.multiply(new BigDecimal("0.05")) : BigDecimal.ZERO;
    return new QuoteResult.Ok(new Quote(nights, subtotal, discount, subtotal.subtract(discount)));
}
```

Lớp vỏ (application service, `@Transactional`):

1. Khoá và đọc các đêm còn trống, đọc sức chứa.
2. Gọi `quote(..., LocalDate.now(clock))`.
3. `switch` trên kết quả: `Rejected` thì trả lỗi, `Ok` thì đánh dấu các đêm đã đặt và lưu booking.

Unit test `quote` với vài chục trường hợp chạy trong mili giây. Integration test chỉ cần vài kịch bản cho lớp vỏ (khoá đúng, lưu đúng, xung đột đồng thời).
::::

## Ghi nhớ

- [ ] Phân biệt luồng điều khiển với hướng phụ thuộc, Dependency Inversion với Dependency Injection.
- [ ] Vì sao hexagonal, onion, clean là cùng một ý, và layered khác ở đâu.
- [ ] Interface repository và DTO/command/result đặt ở đâu; vì sao entity JPA không ra API.
- [ ] Khi nào **không** nên dùng clean architecture, và ba thói quen rẻ nên giữ.
- [ ] Tách luật nghiệp vụ thành hàm thuần, truyền `Clock`.
- [ ] Giữ quy tắc phụ thuộc bằng ArchUnit trong CI, loại trừ composition root.

Đọc thêm cho thời AI: [Duyệt code AI viết](/posts/duyet-code-ai-viet), checklist theo rủi ro và cổng kiểm tự động cho PR do agent mở.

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
