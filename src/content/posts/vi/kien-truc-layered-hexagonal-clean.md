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

Mở một dự án Spring Boot đã chạy ba năm, thường thấy cùng một bức tranh: package `service` có 80 class, service gọi chéo nhau, entity JPA đi thẳng ra JSON của API, và muốn unit test một luật giảm giá phải dựng cả database. Không ai cố tình làm vậy; codebase chỉ lớn lên mà không có quy tắc nào về **cái gì được phụ thuộc vào cái gì**.

Bài này đi qua năm kiểu kiến trúc hay được nhắc đến (layered, hexagonal, onion, clean, functional) và chỉ ra rằng bốn kiểu sau thực chất cùng một ý: **phụ thuộc hướng vào nghiệp vụ, không hướng ra hạ tầng**. Mục tiêu là trả lời được ba câu hỏi: vì sao project lại chia thư mục như thế, đặt một đoạn logic mới vào đâu, và làm sao giữ quy tắc đó khi team lớn lên. Phần 2 đi vào DDD và cách chia package theo domain, kèm bài tập dựng khung codebase đặt vé máy bay.

Đọc trước nếu cần: [IoC và Dependency Injection](/posts/ioc-va-dependency-injection) (Spring lắp ráp object thế nào) và [Adapter và Factory pattern](/posts/adapter-va-factory-pattern).

## 1. Luồng điều khiển và hướng phụ thuộc

Hai khái niệm hay bị trộn lẫn:

- **Luồng điều khiển** (flow of control): thứ tự code chạy khi có request. HTTP vào controller, controller gọi logic nghiệp vụ, logic nghiệp vụ gọi database, kết quả đi ngược ra. Luồng này đi từ ngoài vào trong rồi ra ngoài phía bên kia.
- **Hướng phụ thuộc** (dependency direction): class A `import` class B, biết tên B, phải biên dịch lại khi B đổi.

Trong kiến trúc layered truyền thống, hai hướng này trùng nhau: logic nghiệp vụ gọi repository nên nó phụ thuộc repository. Các kiến trúc sau đó tách hai hướng ra: luồng điều khiển vẫn đi từ nghiệp vụ tới database, nhưng **phụ thuộc** thì ngược lại, database adapter phụ thuộc vào interface do nghiệp vụ định nghĩa. Công cụ làm được việc đó là **Dependency Inversion Principle** (chữ D trong SOLID).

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

Bên phải, `OrderService` vẫn gọi tới lưu trữ lúc chạy, nhưng mã nguồn của nó chỉ biết `OrderRepository`, một interface **nằm cùng phía với nó**. Adapter JPA mới là bên phải biết interface đó.

:::tradeoff[Dependency Inversion khác Dependency Injection]{level=mid}
- **Dependency Inversion** (nguyên lý thiết kế): module cấp cao không phụ thuộc module cấp thấp; cả hai phụ thuộc abstraction, và abstraction thuộc về phía cấp cao. Nó trả lời câu "interface đặt ở đâu, ai import ai".
- **Dependency Injection** (kỹ thuật): object nhận dependency từ bên ngoài (qua constructor) thay vì tự `new`. Nó trả lời câu "ai tạo và nối các object".
- Có thể DI mà không có DIP: Spring inject `JpaOrderRepository` (class cụ thể) vào service, service vẫn phụ thuộc hạ tầng. Có thể DIP mà không có container: tự `new` adapter ở hàm `main` rồi truyền vào.
- Trong thực tế chúng đi cùng nhau: DIP quyết định hình dạng phụ thuộc, DI (Spring) là cách lắp ráp ở composition root.
:::

## 2. Layered architecture

### 2.1. Ý tưởng

Code chia thành các **tầng ngang**, mỗi tầng một trách nhiệm, request đi từ trên xuống. Kiểu kinh điển có bốn tầng: presentation (controller), business (service), persistence (repository), database. Số tầng không cố định; ứng dụng nhỏ có thể gộp, ứng dụng lớn có thể thêm.

Quy tắc chính là **tầng đóng** (closed layer): request không được nhảy cóc. Controller không gọi thẳng repository, phải qua service. Lợi ích là **cô lập tầng** (layers of isolation): đổi cách lưu trữ chỉ chạm tầng persistence, các tầng trên không biết.

```mermaid
flowchart TB
  P[Presentation: controller, DTO] --> B[Business: service]
  B --> PE[Persistence: repository]
  PE --> D[(Database)]
```

### 2.2. Tầng mở

Vấn đề slide nêu: nhiều thành phần dùng chung trong tầng business (gửi email, định dạng tiền, kiểm tra quyền) mà các service khác cần. Đặt chung tầng thì service gọi chéo nhau lộn xộn. Giải pháp là thêm một **tầng services dùng chung** và đánh dấu nó **mở** (open layer): tầng business được gọi nó, nhưng request cũng được **bỏ qua** nó để đi thẳng xuống persistence khi không cần.

Tầng mở là một ngoại lệ có chủ ý, cần ghi rõ trong tài liệu kiến trúc; nếu không, sau vài tháng mọi tầng đều "mở" và quy tắc mất nghĩa.

### 2.3. Ưu và nhược

Ưu: đơn giản, ai cũng hiểu, Spring Boot sinh ra gần như mặc định theo kiểu này; test được từng tầng bằng cách mock tầng dưới.

Nhược slide nêu là "khó mở rộng" và "các tầng phụ thuộc lẫn nhau". Nói cụ thể hơn:

- **Nghiệp vụ phụ thuộc vào persistence**: service import entity JPA và repository Spring Data. Database trở thành trung tâm thiết kế; muốn test luật giảm giá phải có JPA.
- **Chia theo kỹ thuật, không theo nghiệp vụ**: một thay đổi tính năng chạm cả ba package `controller`, `service`, `repository`. Khi codebase lớn, "khó mở rộng" nghĩa là khó cho **người** (nhiều team sửa cùng các package), không phải khó cho runtime.
- **Sinkhole**: nhiều request chỉ đi xuyên qua các tầng mà không tầng nào làm gì (service chỉ gọi lại repository). Không sai, nhưng là dấu hiệu tầng đó thừa cho use case đó.

:::pitfall["Layered" trong Spring thường không có cô lập thật vì entity JPA đi xuyên mọi tầng]{level=mid}
Controller nhận và trả entity `@Entity`, service sửa entity, repository lưu entity: cả ba tầng phụ thuộc cùng một class gắn với schema database. Thêm một cột là đổi JSON của API; đổi tên field JSON là đổi tên cột; serialize entity có quan hệ lazy gây `LazyInitializationException` hoặc lộ dữ liệu (mật khẩu, quan hệ nội bộ). Tối thiểu: controller chỉ nhận/trả DTO (record), map ở ranh giới; entity không bao giờ ra khỏi tầng service.
:::

## 3. Hexagonal architecture (ports and adapters)

### 3.1. Ý tưởng

Alistair Cockburn đề xuất năm 2005: đặt **ứng dụng ở giữa**, mọi thứ vào/ra ở **rìa**. Ứng dụng giao tiếp với thế giới qua **port** (interface do ứng dụng định nghĩa) và thế giới cắm vào port qua **adapter** (implementation).

Có hai phía:

- **Driving side** (phía chủ động, bên trái): những thứ gọi vào ứng dụng: HTTP controller, consumer Kafka, CLI, job, và cả **test**. Port phía này là interface use case (`PlaceOrderUseCase`); adapter là controller gọi interface đó.
- **Driven side** (phía bị động, bên phải): những thứ ứng dụng gọi ra: database, message broker, API thanh toán, gửi email. Port phía này là interface ứng dụng cần (`OrderRepository`, `PaymentGateway`); adapter là class cài đặt bằng JPA, Kafka, HTTP client.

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

Hình lục giác không có ý nghĩa gì về số sáu; nó chỉ để vẽ được nhiều cạnh cho nhiều port, và để thoát khỏi hình ảnh "trên/dưới" của layered.

Slide nhắc "tạo factory cho adapter của một service": nghĩa là có một nơi (trong Spring là cấu hình bean, hoặc một factory) quyết định cắm adapter nào vào port nào. Ví dụ chọn adapter thanh toán theo cấu hình môi trường: `FakePaymentGateway` cho test, `VnpayPaymentGateway` cho production.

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

Test `PlaceOrderService` chỉ cần một `PaymentGateway` giả (lambda hoặc class 3 dòng) và một repository trong bộ nhớ; không Spring, không database, chạy trong vài mili giây.

### 3.3. Ưu và nhược

Ưu: lỏng lẻo (loose coupling), core test được độc lập với dịch vụ bên ngoài, đổi adapter dễ (đổi cổng thanh toán, thêm kênh vào là GraphQL hay Kafka mà không đụng core). Netflix từng kể họ chuyển nguồn dữ liệu từ một monolith sang microservice mà chỉ phải viết adapter mới nhờ cách tổ chức này.

Nhược: đường cong học tập; nhiều interface và class mapping hơn; với CRUD đơn giản thì gần như toàn code chuyển tiếp.

## 4. Onion architecture

Jeffrey Palermo đề xuất năm 2008 như một bước tiến của layered, giải hai vấn đề: các tầng phụ thuộc chuỗi vào nhau và nghiệp vụ dính chặt vào hạ tầng. Hình ảnh là các vòng tròn đồng tâm:

```mermaid
flowchart TB
  UI[Vòng ngoài: UI, Infrastructure, Tests] --> AS[Application Services]
  AS --> DS[Domain Services]
  DS --> DM[Domain Model]
```

- **Domain Model** ở tâm: entity, value object, luật nghiệp vụ. Không phụ thuộc gì.
- **Domain Services**: luật nghiệp vụ liên quan nhiều entity, và **interface** của repository.
- **Application Services**: điều phối use case.
- **Vòng ngoài**: UI, hạ tầng (database, file, API ngoài), test. Đây là chỗ cài đặt các interface ở trong.

Quy tắc duy nhất: **mũi tên phụ thuộc chỉ hướng vào tâm**. Không gì ở vòng trong biết bất cứ thứ gì ở vòng ngoài. Database không còn là đáy của chồng tầng mà là một chi tiết ở vòng ngoài.

So với hexagonal: hexagonal nói về ranh giới trong/ngoài và port/adapter, không nói gì về cấu trúc bên trong lục giác. Onion bổ sung đúng phần đó: chia bên trong thành domain model, domain service, application service.

Ưu: nghiệp vụ là trung tâm, lỏng lẻo, dễ test. Nhược: phức tạp hơn, phải học, và dễ "làm đủ vòng" cho cả những tính năng không có nghiệp vụ gì.

## 5. Clean architecture

### 5.1. Đóng gói lại, không phát minh mới

Robert C. Martin (2012) tổng hợp hexagonal, onion, và vài kiến trúc khác thành một hình vẽ với bốn vòng:

- **Entities**: luật nghiệp vụ cốt lõi của doanh nghiệp, ít thay đổi nhất.
- **Use cases**: luật của ứng dụng, điều phối entity cho từng tình huống.
- **Interface adapters**: controller, presenter, gateway; chuyển dữ liệu giữa dạng thuận tiện cho use case và dạng thuận tiện cho bên ngoài.
- **Frameworks and drivers**: web, database, UI, thiết bị.

Hai lưu ý quan trọng nhất slide nhấn mạnh:

1. **Không bao giờ vi phạm dependency rule** (quy tắc phụ thuộc hướng vào trong). Đây là toàn bộ kiến trúc; mọi thứ khác là chi tiết.
2. **Không có số vòng cố định**. Bốn vòng chỉ là ví dụ; quan trọng là hướng phụ thuộc.

Hình "Explicit Architecture" của Herberto Graça (slide dùng làm minh hoạ) ghép tất cả lại: adapter chủ động bên trái, adapter bị động bên phải, port ở ranh giới, application layer và domain layer bên trong, thêm command bus, query bus, event bus. Nó là bản đồ tham khảo, không phải mẫu phải làm theo; chính tác giả ghi "hiểu hết, nhưng chỉ dùng thứ bạn cần".

### 5.2. Vượt ranh giới: hai bài toán

**Bài toán 1: controller đụng vào entity.** Controller nhận request, gọi use case, use case trả về entity, controller trả entity ra JSON. Lúc này vòng ngoài (web) phụ thuộc chi tiết của vòng trong (entity), và mọi thay đổi entity lộ ra API.

Giải: dữ liệu vượt ranh giới bằng **cấu trúc dữ liệu đơn giản** (DTO, command, result). Use case nhận một `Command` và trả một `Result` do **chính tầng use case định nghĩa**; controller map request HTTP sang command và result sang response.

:::pitfall[Slide nói "dùng DTO trong domain layer": DTO thuộc ranh giới use case, không thuộc domain model]{level=mid}
Domain model (entity, value object, aggregate) không nên biết DTO nào tồn tại; nếu DTO nằm trong package domain thì domain bắt đầu bị định hình theo nhu cầu hiển thị của API. Command/result của use case nằm ở tầng application (port vào); request/response JSON nằm ở adapter web. Có hai lớp map: HTTP ↔ command/result ở controller, command ↔ domain ở use case. Repo mẫu của khoá học đặt `dto/request`, `dto/response` trong `domain/...`: chạy được, nhưng là chỗ đầu tiên nên dời khi codebase lớn.
:::

**Bài toán 2: domain cần lưu dữ liệu.** Use case cần lưu `Booking` vào database. Gọi thẳng `JpaBookingRepository` là vòng trong phụ thuộc vòng ngoài, vi phạm quy tắc.

Giải: **khai báo interface repository ở vòng trong** (cạnh domain), **cài đặt ở vòng ngoài**. Lúc chạy, Spring inject adapter vào; lúc biên dịch, vòng trong chỉ biết interface. Đây chính là hình đảo ngược ở mục 1.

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
- **Tách** (domain `Booking` thuần + `BookingJpaEntity` + mapper): domain không dính annotation, không bị ép constructor rỗng, setter, field mutable; đổi schema không đụng domain. Giá: thêm mapper cho mỗi aggregate, mất dirty checking và lazy loading tự nhiên, phải tự lo optimistic lock version qua mapper.
- **Dùng chung** (domain class mang `@Entity`): ít code, tận dụng hết JPA. Giá: domain phụ thuộc `jakarta.persistence`, luật của JPA (proxy, `equals`/`hashCode`, constructor không tham số) rò vào thiết kế domain.
- Thực dụng: dùng chung khi domain mỏng và ổn định; tách cho aggregate có nhiều luật nghiệp vụ hoặc khi schema và model khác nhau nhiều. Quan trọng hơn cả là **interface repository** nằm ở trong, kể cả khi entity dùng chung.
:::

### 5.3. Khi nào dùng clean architecture

Ưu theo slide: độc lập với framework, database, dịch vụ ngoài; dễ bảo trì và cộng tác; dễ test; linh hoạt; dễ mở rộng.

Nhược: mất thời gian dựng; framework buộc phải phá quy tắc ở vài chỗ (annotation Spring, JPA); phức tạp, phải học, và dễ làm sai (tạo đủ tầng nhưng logic vẫn nằm ở controller).

:::tradeoff[Có nên áp dụng clean/hexagonal cho dự án này không]{level=mid}
- **Nên**: ứng dụng nhiều luật nghiệp vụ (đặt chỗ, thanh toán, bảo hiểm, giá), sống lâu nhiều năm, team đông hoặc nhiều team, nhiều kênh vào/ra (REST, Kafka, batch) hay phải đổi nhà cung cấp bên ngoài.
- **Không nên**: dự án nhỏ, team 1–3 người, vòng đời ngắn; công cụ nội bộ, thư viện lõi, dịch vụ gần như chỉ CRUD hoặc chỉ chuyển dữ liệu. Layered gọn với DTO ở ranh giới là đủ.
- **Ở giữa**: bắt đầu bằng package theo tính năng + interface repository ở trong + DTO ở ranh giới. Ba thói quen này rẻ, và khi một module lớn lên có thể nâng lên ports and adapters mà không phải viết lại.
- Thước đo cụ thể: nếu unit test luật nghiệp vụ quan trọng nhất phải khởi động Spring hoặc database, kiến trúc hiện tại đang cản bạn.
:::

## 6. Functional architecture: pure core, I/O ở rìa

Lập trình hàm có khái niệm **hàm thuần** (pure function): cùng input luôn cho cùng output (deterministic), và không có side effect (không sửa trạng thái bên ngoài, không I/O). Kiến trúc hàm áp ý đó vào cả ứng dụng:

- **Core domain**: chỉ gồm hàm thuần thể hiện luật nghiệp vụ. Nhận dữ liệu, trả quyết định.
- **I/O ở rìa**: đọc dữ liệu (database, HTTP) trước, gọi core, rồi ghi kết quả. Phụ thuộc chỉ một chiều, core không gọi ra ngoài.

Mark Seemann gọi hình này là "impureim sandwich": lớp vỏ không thuần, nhân thuần, lớp vỏ không thuần.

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

Ưu: ranh giới test rõ ràng: **unit test cho core** (không mock gì, chỉ input/output), **integration test cho lớp vỏ**. Domain cô lập hoàn toàn khỏi hạ tầng. Nhược: chuyển tư duy từ hướng đối tượng/mệnh lệnh sang hàm mất thời gian, ít đội làm theo đúng nghĩa.

Không cần dùng Haskell hay Scala để hưởng lợi. Trong Java 21, record + sealed interface + pattern matching đủ để viết phần lớn luật nghiệp vụ dạng hàm thuần, kể cả trong một codebase hexagonal: domain service thuần, application service là lớp vỏ.

:::til[Truyền `Clock` thay vì gọi `Instant.now()` là bước đầu tiên để có core thuần]{level=mid}
Luật nghiệp vụ gọi `LocalDate.now()` hay `Instant.now()` bên trong là phụ thuộc ngầm vào đồng hồ hệ thống (và múi giờ của server): không test được "hết hạn sau 10 phút" mà không chờ thật hay dùng thư viện mock static. Nhận thời điểm làm tham số (`decide(ride, now)`), hoặc inject `java.time.Clock` vào lớp vỏ và dùng `Clock.fixed(...)` trong test. Repo mẫu khoá học có `DateUtil` ở package `infrastructure` được 5 service domain import trực tiếp: vừa là phụ thuộc hướng ra ngoài, vừa là đồng hồ ngầm.
:::

## 7. So sánh nhanh

| | Layered | Hexagonal | Onion | Clean | Functional core |
| --- | --- | --- | --- | --- | --- |
| Trung tâm | Database ở đáy | Ứng dụng | Domain model | Entities | Hàm thuần |
| Hướng phụ thuộc | Trên xuống dưới | Vào trong qua port | Vào tâm | Vào trong | Vỏ → core |
| Nói gì về bên trong | Các tầng ngang | Không | Domain / domain service / app service | Entities / use cases | Thuần / không thuần |
| Chi phí ban đầu | Thấp | Trung bình | Trung bình | Trung bình–cao | Phụ thuộc kỹ năng team |
| Hợp với | CRUD, dự án nhỏ | Nhiều kênh vào/ra | Nghiệp vụ phức tạp | Như onion | Luật tính toán nặng |

Ba kiểu giữa gần như là một: **domain ở trong, hạ tầng ở ngoài, interface đặt ở phía trong, cài đặt ở phía ngoài**. Khác nhau chủ yếu ở tên gọi và mức chi tiết bên trong.

## 8. Giữ kiến trúc bằng test, không bằng review

Quy tắc phụ thuộc chỉ có giá trị nếu không ai phá nó. Review bằng mắt bỏ sót một dòng `import` rất dễ. **ArchUnit** đọc bytecode và kiểm tra quy tắc như một unit test:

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

Mình chạy các quy tắc này (ArchUnit 1.4.1) trên khung codebase đặt vé ở [phần 2](/posts/ddd-va-cau-truc-package): tất cả qua. Thêm một class trong `domain.service` có field kiểu `InMemoryBookingRepository` (một adapter) thì quy tắc đầu báo lỗi kèm dòng code:

```text
FAIL domain is framework-free and depends on nothing outward
     Field <...domain.service.LeakyFare.repo> has type <...adapter.out.persistence.InMemoryBookingRepository>
```

:::pitfall[Quy tắc onion của ArchUnit báo lỗi ở composition root nếu không loại trừ nó]{level=mid}
Lần chạy đầu, quy tắc `onionArchitecture()` báo lỗi ở class `Main` (nơi `new` controller, service, adapter rồi nối lại), vì nó nằm ngoài mọi vòng và phụ thuộc vào tất cả. Composition root (trong Spring là các class `@Configuration` và class `@SpringBootApplication`) **được phép** biết mọi thứ; đó là chỗ duy nhất làm việc này. Đặt chúng vào một package riêng (`..config..`) và loại trừ bằng `ignoreDependency(...)`, đừng nới quy tắc cho cả codebase.
:::

Với Spring Boot còn có **Spring Modulith**: kiểm tra các module (package cấp cao nhất dưới package gốc) chỉ gọi nhau qua API công khai, sinh tài liệu và sơ đồ module, và cho test từng module độc lập (`@ApplicationModuleTest`).

## Bài tập

### Bài 1: chỉ ra vi phạm trong một codebase thật

Đề: một dự án có các package `api.rest`, `app`, `domain.<tính năng>.{entity, repository, service, dto}`, `infrastructure.{repository, util}`. Kiểm tra thấy: (a) 5 class trong `domain.*.service` import `infrastructure.util.DateUtil`; (b) interface trong `domain.*.repository` kế thừa `JpaRepository`; (c) `domain.homestay.repository.HomestayDetailRepository` là interface thuần, implementation nằm ở `infrastructure.repository`. Đánh giá từng điểm.

Lời giải:

- **(a) Vi phạm rõ ràng**: domain phụ thuộc hướng ra ngoài vào một tiện ích hạ tầng. Sửa: nếu `DateUtil` chỉ là hàm tính toán ngày thuần thì nó thuộc domain (hoặc một package `shared` không phụ thuộc gì), dời vào; nếu nó đọc đồng hồ hệ thống thì thay bằng `Clock` inject vào.
- **(b) Thoả hiệp phổ biến**: domain phụ thuộc Spring Data. Chấp nhận được với dự án nhỏ, nhưng nó kéo theo entity JPA vào domain và làm unit test domain cần Spring. Bước nâng cấp: interface repository thuần trong domain (chỉ các method nghiệp vụ cần), adapter ở infrastructure dùng Spring Data bên trong.
- **(c) Đúng mẫu port/adapter**: interface ở trong, cài đặt ở ngoài. Đây là hình mẫu để áp dụng cho (b).
- Viết một quy tắc ArchUnit `noClasses().that().resideInAPackage("..domain..").should().dependOnClassesThat().resideInAPackage("..infrastructure..")` để (a) không quay lại.

### Bài 2: tách luật nghiệp vụ thành hàm thuần

Đề: trong một service đặt phòng có đoạn: kiểm tra ngày nhận phòng không ở quá khứ (dùng `LocalDate.now()`), số đêm ≤ 365, số khách ≤ sức chứa, giảm 5% nếu ở từ 3 đêm. Tất cả nằm trong một method `@Transactional` cùng với truy vấn khoá lịch phòng và lưu booking. Tách thế nào để unit test luật mà không cần database?

Lời giải:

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

Lớp vỏ (application service, `@Transactional`): khoá và đọc các đêm còn trống, đọc sức chứa, gọi `quote(..., LocalDate.now(clock))`, `switch` trên kết quả: `Rejected` thì trả lỗi, `Ok` thì đánh dấu các đêm đã đặt và lưu booking. Unit test `quote` với vài chục trường hợp chạy trong mili giây; integration test chỉ cần vài kịch bản cho lớp vỏ (khoá đúng, lưu đúng, xung đột đồng thời).

## Câu hỏi phỏng vấn

### Junior

:::interview[Layered architecture là gì? "Tầng đóng" nghĩa là gì?]{level=junior}
Chia code thành các tầng ngang theo trách nhiệm (controller, service, repository), request đi từ trên xuống. Tầng đóng nghĩa là request không được nhảy cóc: controller phải qua service, không gọi thẳng repository. Nhờ vậy thay đổi trong một tầng ít ảnh hưởng tầng khác.
:::

:::interview[Vì sao không nên trả entity JPA thẳng ra API?]{level=junior}
API bị trói vào schema database (thêm cột là đổi JSON), dễ lộ field nhạy cảm, quan hệ lazy gây lỗi khi serialize hoặc truy vấn thêm ngoài ý muốn, và vòng lặp quan hệ hai chiều. Dùng DTO (record) ở ranh giới, map trong controller hoặc use case.
:::

### Mid

:::interview[Port và adapter trong hexagonal architecture là gì?]{level=mid}
Port là interface do ứng dụng định nghĩa: port vào là use case mà bên ngoài gọi (`PlaceOrderUseCase`), port ra là thứ ứng dụng cần (`OrderRepository`, `PaymentGateway`). Adapter là implementation gắn với công nghệ cụ thể: controller REST gọi port vào, class JPA hay HTTP client cài đặt port ra. Core chỉ biết port, nên đổi adapter không đụng core và test được core với adapter giả.
:::

:::interview[Dependency Inversion khác Dependency Injection thế nào?]{level=mid}
Dependency Inversion là nguyên lý: module cấp cao và cấp thấp cùng phụ thuộc abstraction, và abstraction thuộc về phía cấp cao (interface repository nằm cạnh domain). Dependency Injection là kỹ thuật cung cấp dependency từ bên ngoài, thường qua constructor, do container như Spring làm. Có thể dùng DI mà vẫn vi phạm DIP (inject class JPA cụ thể vào service).
:::

:::interview[Onion và clean architecture khác layered ở điểm nào cốt lõi?]{level=mid}
Hướng phụ thuộc. Layered: nghiệp vụ phụ thuộc persistence, database ở đáy. Onion/clean: domain ở tâm không phụ thuộc gì, database là chi tiết ở vòng ngoài; interface repository khai báo ở trong và được cài đặt ở ngoài, nên luồng gọi vẫn đi tới database nhưng phụ thuộc mã nguồn chỉ hướng vào trong.
:::

:::interview[Domain cần lưu dữ liệu mà không được phụ thuộc database. Làm thế nào?]{level=mid}
Khai báo interface repository trong domain (hoặc tầng application) với các method nghiệp vụ cần, cài đặt ở adapter hạ tầng bằng JPA/JDBC, và để Spring inject adapter vào lúc chạy. Domain chỉ biết interface. Nếu tách entity JPA khỏi domain model thì adapter chịu trách nhiệm map.
:::

### Senior

:::interview[Khi nào bạn không áp dụng clean architecture?]{level=senior}
Dự án nhỏ, team 1–3 người, vòng đời ngắn; dịch vụ gần như chỉ CRUD hoặc chuyển dữ liệu; công cụ nội bộ, thư viện. Chi phí interface, mapper và tầng thêm không được bù lại. Mình vẫn giữ ba thói quen rẻ: package theo tính năng, DTO ở ranh giới, interface repository ở trong, để nâng cấp module nào phức tạp lên sau.
:::

:::interview[Làm sao giữ quy tắc kiến trúc khi team lớn lên?]{level=senior}
Biến quy tắc thành test: ArchUnit (domain không import adapter/framework, kiểm tra onion, không vòng phụ thuộc giữa module), Spring Modulith cho ranh giới module, chạy trong CI để PR vi phạm bị chặn. Ghi quyết định bằng ADR. Loại trừ có chủ ý composition root. Review chỉ còn phải bàn những ngoại lệ có lý do.
:::

:::interview[Tách domain model khỏi entity JPA có đáng không?]{level=senior}
Tuỳ độ phức tạp của aggregate. Tách cho domain thuần, không bị JPA ép (constructor rỗng, proxy, setter), schema và model tiến hoá riêng; giá là mapper, mất dirty checking và lazy loading tự nhiên, phải tự mang version cho optimistic lock. Dùng chung khi domain mỏng. Điều không thoả hiệp là interface repository nằm ở trong và entity không đi ra API.
:::

:::interview[Functional core, imperative shell giúp gì cho test?]{level=senior}
Luật nghiệp vụ là hàm thuần nhận dữ liệu (kể cả thời điểm hiện tại) và trả quyết định, nên unit test chỉ là input/output, không mock, chạy cực nhanh và bao phủ hết nhánh. Lớp vỏ chỉ đọc, gọi core, ghi, nên cần ít integration test cho các kịch bản I/O. Ranh giới giữa unit và integration test trở nên rõ ràng.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| layered architecture | /ˈleɪəd ˈɑːkɪtektʃə/ | kiến trúc phân tầng | "A layered architecture is fine for CRUD, but the domain ends up depending on persistence." |
| closed layer | /kləʊzd ˈleɪə/ | tầng không được nhảy qua | "Every layer is closed except the shared services layer." |
| ports and adapters | /pɔːts ənd əˈdæptəz/ | cổng và bộ chuyển đổi | "With ports and adapters, the core only knows interfaces it owns." |
| driving side | /ˈdraɪvɪŋ saɪd/ | phía gọi vào ứng dụng | "Controllers and tests sit on the driving side." |
| driven side | /ˈdrɪvn saɪd/ | phía ứng dụng gọi ra | "The database and payment gateway are on the driven side." |
| dependency rule | /dɪˈpendənsi ruːl/ | quy tắc phụ thuộc hướng vào trong | "The one rule we never break is the dependency rule." |
| dependency inversion | /dɪˈpendənsi ɪnˈvɜːʃn/ | đảo ngược phụ thuộc | "Dependency inversion lets the repository interface live next to the domain." |
| composition root | /ˌkɒmpəˈzɪʃn ruːt/ | nơi lắp ráp mọi object | "Only the composition root is allowed to know every implementation." |
| boundary | /ˈbaʊndri/ | ranh giới | "Data crosses the boundary as simple DTOs, never as entities." |
| pure function | /pjʊə ˈfʌŋkʃn/ | hàm thuần | "Pricing rules are pure functions, so unit tests need no mocks." |
| side effect | /saɪd ɪˈfekt/ | tác dụng phụ (I/O, sửa trạng thái) | "We push side effects to the edges of the application." |
| sinkhole | /ˈsɪŋkhəʊl/ | tầng chỉ chuyển tiếp không làm gì | "Most of our service methods were sinkholes that just called the repository." |
| architecture test | /ˈɑːkɪtektʃə test/ | test kiểm tra quy tắc kiến trúc | "An ArchUnit test fails the build if the domain imports an adapter." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
