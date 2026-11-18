---
title: "DDD và cấu trúc package: bounded context, aggregate và khung codebase đặt vé máy bay"
description: "Chia codebase theo nghiệp vụ thay vì theo kỹ thuật: package-by-layer và package-by-feature, bounded context và ubiquitous language, entity, value object, aggregate, domain service, repository, các tầng của DDD, rồi dựng khung codebase đặt vé máy bay theo clean architecture + DDD và kiểm tra ranh giới bằng ArchUnit."
date: 2026-11-18
area: oop-design
level: senior
kind: practice
series: backend-advanced
tags: [domain-driven-design, bounded-context, aggregate, value-object, package-by-feature, archunit]
---

> Cụm bài **Kiến trúc codebase**: [1. Layered, hexagonal, onion, clean](/posts/kien-truc-layered-hexagonal-clean) · **2. DDD và cấu trúc package**

[Phần 1](/posts/kien-truc-layered-hexagonal-clean) trả lời câu hỏi "phụ thuộc hướng về đâu": domain ở trong, hạ tầng ở ngoài. Nhưng nó chưa trả lời câu hỏi mà ai mở một dự án lớn cũng gặp: **domain là gì, chia thành mấy phần, và mỗi phần nằm ở package nào**. Slide của buổi này để mục "Project Structure" chỉ với một câu hỏi: "chia domain thế nào?". Bài này trả lời câu đó bằng Domain-Driven Design (DDD), rồi giải bài tập về nhà: dựng khung codebase đặt vé máy bay theo clean architecture + DDD, với package, class và các quy tắc kiểm tra tự động.

Code trong bài là Java 21, đã biên dịch và chạy (khung codebase + 4 quy tắc ArchUnit 1.4.1).

## 1. Chia package theo tầng hay theo tính năng

### 1.1. Package-by-layer

```text
com.example.shop
├── controller   (OrderController, ProductController, UserController, ...)
├── service      (OrderService, ProductService, UserService, ...)
├── repository   (OrderRepository, ProductRepository, ...)
├── entity
└── dto
```

Mọi class cùng loại kỹ thuật nằm chung. Dễ bắt đầu, nhưng khi có 40 tính năng:

- Một thay đổi nghiệp vụ (thêm mã giảm giá cho đơn hàng) chạm 4–5 package khác nhau.
- Mọi class phải `public` để package khác dùng, nên **không có gì là nội bộ**: `ProductService` gọi thẳng `OrderRepository` mà không ai ngăn.
- Tên package không nói ứng dụng làm gì. Nhìn cây thư mục chỉ biết "đây là ứng dụng Spring".

### 1.2. Package-by-feature (theo domain)

```text
com.example.shop
├── order       (OrderController, OrderService, Order, OrderRepository, ...)
├── catalog     (ProductController, Product, ...)
├── customer
└── shared      (Money, các tiện ích thật sự dùng chung)
```

Thay đổi về đơn hàng nằm trong `order`. Class chỉ dùng nội bộ để **package-private** (không có `public`), và trình biên dịch tự chặn package khác gọi vào. Cây thư mục kể ứng dụng làm gì ("screaming architecture" theo cách gọi của Robert Martin).

Trong mỗi package tính năng vẫn có thể chia tầng (`order.domain`, `order.application`, `order.adapter`). Đó là kiểu lai mà repo mẫu của khoá học dùng: `api`, `app`, `domain.<tính năng>`, `infrastructure` ở trên cùng, và trong `domain` lại chia theo `booking`, `homestay`, `user`.

:::tradeoff[Package theo tầng, theo tính năng, hay lai]{level=mid}
- **Theo tầng**: ứng dụng nhỏ (vài tính năng), team mới, CRUD. Dễ hiểu ngay. Giá: không đóng gói được, thay đổi rải nhiều nơi.
- **Theo tính năng, tầng bên trong**: ứng dụng có nhiều nghiệp vụ, nhiều người sửa song song. Dùng được package-private để giấu chi tiết, dễ tách thành service riêng sau này. Giá: phải quyết định ranh giới tính năng (thứ mà DDD giúp), và thứ dùng chung thật sự phải có chỗ riêng.
- **Tầng ở ngoài, tính năng bên trong** (`domain.booking`, `infrastructure.repository`): thoả hiệp phổ biến, giữ được hướng phụ thuộc giữa tầng nhưng adapter của mọi tính năng lại nằm chung, nên ranh giới tính năng chỉ rõ ở domain.
- Lựa chọn mặc định của mình cho backend có nghiệp vụ: tính năng (bounded context) ở cấp cao nhất, tầng bên trong.
:::

Câu hỏi tiếp theo: "tính năng" chia theo tiêu chí nào? `order` và `payment` là một hay hai? `flight` và `seat`? Đây là chỗ DDD vào cuộc.

## 2. DDD là gì

Domain-Driven Design (Eric Evans, 2003) là cách thiết kế phần mềm bằng việc **mô hình hoá theo nghiệp vụ**: bài toán kinh doanh và mô hình liên tục tiến hoá của nó là trung tâm, còn ngôn ngữ lập trình, framework, database là chi tiết. Hệ quả nhìn thấy được: **cấu trúc và ngôn ngữ của code** (tên class, method, biến) **khớp với nghiệp vụ**. Một người nghiệp vụ đọc tên class và method phải nhận ra quy trình của họ.

DDD vừa là tập kỹ thuật thiết kế, vừa là **cách làm việc**: dev và chuyên gia nghiệp vụ cùng xây mô hình. Nó có hai phần:

- **Strategic design** (chiến lược): chia hệ thống thành bounded context, xác định quan hệ giữa chúng. Quyết định package cấp cao và ranh giới service.
- **Tactical design** (chiến thuật): các khối xây dựng bên trong một context: entity, value object, aggregate, domain service, repository, domain event.

## 3. Strategic design

### 3.1. Bounded context

Một **bounded context** là một vùng gom các chức năng, thành phần và khái niệm liên quan, **bên trong đó mọi từ có đúng một nghĩa**. Ví dụ slide:

- "Letter" ở bưu điện là lá thư viết trên giấy; trong giáo dục (dạy đánh vần) là một chữ cái.
- "Credit" trong cho vay là khả năng mua trước trả sau dựa trên uy tín; trong thanh toán là tài khoản nhận tiền (bên có).

Ví dụ trong đặt vé máy bay: "Booking" với bộ phận bán vé là đơn đặt chỗ có hành khách và giá; với bộ phận khai thác chuyến bay là một dòng giữ ghế trên sơ đồ ghế; với kế toán là một khoản phải thu. Cố nhét cả ba nghĩa vào một class `Booking` cho ra một class 60 field mà ai sửa cũng sợ.

Mỗi bounded context có mô hình riêng, có thể có class cùng tên với nghĩa khác, và **có thể vận hành độc lập**: một context chết (thống kê) không kéo context khác (bán vé) chết theo. Ranh giới context là ứng viên tự nhiên cho package cấp cao trong monolith, và cho service riêng nếu sau này tách microservice.

Cách tìm ranh giới thường dùng: **Event Storming** (dev và nghiệp vụ dán các sự kiện nghiệp vụ "Ghế đã giữ", "Thanh toán thành công", "Vé đã xuất" lên tường theo thời gian, rồi nhóm lại), nhìn vào chỗ cùng một từ đổi nghĩa, chỗ đổi người phụ trách, và chỗ dữ liệu cần nhất quán ngay so với chỗ chấp nhận trễ.

### 3.2. Ubiquitous language

Để dev và nghiệp vụ làm việc hiệu quả, hai bên dùng chung một **ngôn ngữ phổ quát** (ubiquitous language) trong một context: cùng từ trong cuộc họp, trong tài liệu, và **trong code**. Nghiệp vụ nói "giữ ghế 10 phút rồi hết hạn" thì code có `Booking.hold(...)`, `holdUntil`, trạng thái `EXPIRED`, không phải `insertTempRecord()` hay `status = 3`.

Collaborative modelling ép dev phải hiểu bài toán nghiệp vụ, và ngược lại cho nghiệp vụ thấy chỗ mô hình của họ mâu thuẫn ("vé hoàn rồi có được đổi không?").

:::pitfall[Một model dùng chung cho mọi context biến thành "God class"]{level=senior}
Dấu hiệu: một entity `Booking` có 50+ field, nửa số field null tuỳ theo ai đang dùng, mọi team sửa cùng một file, migration nào cũng chạm bảng này. Mỗi context cần một mô hình riêng cho nhu cầu riêng: Sales có `Booking` với hành khách và giá, Flight Ops có `SeatHold`, Accounting có `Receivable`, liên kết với nhau bằng ID (`bookingId`) và sự kiện, không phải bằng cùng một class. Trùng một ít dữ liệu giữa các context là cái giá chấp nhận được cho sự độc lập.
:::

### 3.3. Quan hệ giữa các context

Hai context nói chuyện qua một **API công khai** (interface, REST, hoặc sự kiện), không đọc thẳng bảng hay class nội bộ của nhau. Phía gọi nên có một **anti-corruption layer**: adapter dịch mô hình của context kia sang ngôn ngữ của mình, để thay đổi bên kia không lan vào domain bên này. Trong bài tập ở mục 6, `FlightSeatInventoryAdapter` là lớp đó.

## 4. Tactical design

### 4.1. Entity

Object có **danh tính** (ID) và **vòng đời**. Hai entity khác nhau dù mọi thuộc tính giống hệt, và một entity vẫn là chính nó khi thuộc tính đổi. Ví dụ: `User`, `Flight`, `Booking`. `equals`/`hashCode` dựa trên ID.

### 4.2. Value object

Object chỉ được nhận diện bằng **giá trị**: không có ID, **bất biến**, mô tả một đặc điểm. Hai `Money(100000, VND)` là bằng nhau và thay được cho nhau. Có thể dùng chung bởi nhiều entity. Ví dụ: `Address` (đường, mã bưu điện), `Money` (số tiền, tiền tệ), `SeatNo`, `DateRange`, cấu hình, enum.

Java 21 `record` là công cụ gần như hoàn hảo cho value object: bất biến, `equals`/`hashCode` theo giá trị sẵn, và compact constructor để kiểm tra bất biến:

```java
public record Money(BigDecimal amount, Currency currency) {
    public Money {
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
    }
    public Money plus(Money o) {
        if (!currency.equals(o.currency)) throw new IllegalArgumentException("currency");
        return new Money(amount.add(o.amount), currency);
    }
}

public record SeatNo(String value) {
    public SeatNo {
        if (!value.matches("[0-9]{1,2}[A-K]")) throw new IllegalArgumentException("bad seat " + value);
    }
}
```

:::tradeoff[Value object hay kiểu nguyên thuỷ (primitive obsession)]{level=mid}
- **`String seat`, `BigDecimal price`, `long bookingId`**: ít class, map JPA/JSON thẳng. Giá: truyền nhầm thứ tự tham số (`book(flightId, bookingId)`) vẫn biên dịch; kiểm tra định dạng rải khắp nơi; cộng tiền khác loại tiền không ai chặn.
- **`SeatNo`, `Money`, `BookingId`**: kiểm tra một lần trong constructor, sau đó mọi nơi tin được; trình biên dịch bắt lỗi nhầm loại; hành vi (`plus`, `convert`) có chỗ ở. Giá: thêm class, cần converter cho JPA (`@Embeddable` hoặc `AttributeConverter`) và Jackson.
- Áp dụng cho khái niệm có luật (tiền, mã ghế, email, khoảng ngày) và ID của aggregate; không cần bọc mọi chuỗi.
:::

### 4.3. Aggregate

Một **aggregate** là một cụm entity và value object được coi như một đơn vị để **giữ bất biến nghiệp vụ**. Nó có một **aggregate root** đứng ngoài cùng: mọi truy cập và thay đổi từ bên ngoài phải đi qua root; các object bên trong không được giữ tham chiếu từ ngoài. Aggregate là ranh giới **nhất quán giao dịch**: một transaction sửa một aggregate, và khi lưu thì lưu cả aggregate.

Ví dụ `Booking` là root, chứa danh sách `Ticket` (ghế, hành khách, giá vé). Bất biến: 1–9 ghế mỗi booking, chỉ xác nhận được khi đang `HELD` và chưa hết hạn giữ.

```java
public class Booking {                                   // aggregate root
    private final BookingId id;
    private final FlightRef flight;                      // tham chiếu aggregate khác bằng ID
    private final List<Ticket> tickets;
    private BookingStatus status;
    private final Instant holdUntil;

    public static Booking hold(FlightRef flight, Map<SeatNo, Passenger> seats, Money farePerSeat, Instant now) {
        if (seats.isEmpty() || seats.size() > 9) throw new IllegalArgumentException("1..9 seats per booking");
        List<Ticket> t = seats.entrySet().stream()
            .map(e -> new Ticket(e.getKey(), e.getValue(), farePerSeat)).toList();
        return new Booking(BookingId.newId(), flight, t, now.plusSeconds(600));
    }

    public void confirm(Instant now) {
        if (status != BookingStatus.HELD) throw new IllegalStateException("cannot confirm " + status);
        if (now.isAfter(holdUntil)) { status = BookingStatus.EXPIRED; throw new IllegalStateException("hold expired"); }
        status = BookingStatus.CONFIRMED;
    }

    public Money total() { return tickets.stream().map(Ticket::fare).reduce(Money::plus).orElseThrow(); }

    record Ticket(SeatNo seat, Passenger passenger, Money fare) {}   // entity bên trong, package-private
    // constructor private, getter chỉ đọc
}
```

Không có `setStatus()`. Muốn đổi trạng thái phải gọi method mang tên nghiệp vụ, và method đó kiểm tra bất biến.

:::pitfall[Aggregate quá to làm tranh chấp khoá và tải chậm]{level=senior}
Đặt `Flight` làm aggregate root chứa toàn bộ 180 ghế và mọi booking nghe có vẻ "đúng" (giữ được bất biến không bán trùng ghế), nhưng mọi lần giữ một ghế đều phải khoá và lưu cả chuyến bay: hai khách đặt hai ghế khác nhau tranh nhau một khoá (hoặc một version), và nạp aggregate kéo theo hàng nghìn dòng. Quy tắc của Vaughn Vernon: thiết kế aggregate **nhỏ**, tham chiếu aggregate khác **bằng ID**, sửa **một aggregate mỗi transaction**, và nhất quán giữa các aggregate bằng sự kiện (eventual consistency). Bất biến "không bán trùng ghế" thì đặt ở mức nhỏ nhất đủ giữ nó: một dòng ghế với ràng buộc unique hoặc câu lệnh có điều kiện.
:::

### 4.4. Domain service, application service

**Domain service** chứa luật nghiệp vụ không thuộc tự nhiên về một entity nào, thường liên quan nhiều aggregate hoặc một chính sách (tính giá vé theo số ghế còn lại, kiểm tra hành khách có được bay tuyến này). **Không trạng thái** (stateless), và tốt nhất là thuần, không I/O.

**Application service** (slide gọi chung là "service", ví dụ `BookingService`) là người **điều phối** use case: nạp aggregate qua repository, gọi method domain, lưu, phát sự kiện, quản lý transaction. Nó **không biết luật nghiệp vụ**; nếu thấy `if` về luật trong application service, có lẽ luật đó đang ở sai chỗ.

### 4.5. Repository

Repository cho cảm giác như một collection của aggregate: `findById`, `save`. **Interface nằm ở domain layer**, cài đặt nằm ở infrastructure layer: `BookingRepository` ở domain, `BookingRepositoryImpl` (hay `JpaBookingRepositoryAdapter`) ở infrastructure. Mỗi aggregate root một repository; không có repository cho entity bên trong (`TicketRepository` là dấu hiệu ranh giới aggregate bị phá).

### 4.6. Factory, domain event

Hai khối slide vẽ trong sơ đồ tổng quan nhưng không nói kỹ:

- **Factory**: tạo aggregate phức tạp đúng bất biến ngay từ đầu. Đơn giản thì là static method trên root (`Booking.hold(...)`), phức tạp thì là class riêng.
- **Domain event**: sự kiện nghiệp vụ đã xảy ra, đặt tên ở thì quá khứ (`BookingConfirmed`, `SeatsReleased`). Aggregate ghi nhận, application service phát đi sau khi lưu; context khác lắng nghe để cập nhật mô hình của mình. Phát đáng tin cậy cần outbox (xem [Observer và Spring event](/posts/observer-pattern-va-spring-event)).

```mermaid
flowchart LR
  AS[Application service] -->|nạp, lưu| REPO[Repository]
  AS -->|gọi method| AR[Aggregate root Booking]
  AS -->|dùng luật| DS[Domain service FarePolicy]
  F[Factory Booking.hold] -->|tạo| AR
  AR --> E[Entity Ticket]
  E --> VO[Value object SeatNo, Money]
  AR -->|ghi nhận| EV[Domain event BookingConfirmed]
```

## 5. Các tầng của DDD

DDD đề xuất kiến trúc phân tầng để tách logic domain khỏi mọi thứ khác, giảm rò rỉ và nhầm lẫn trong hệ thống lớn:

| Tầng | Trách nhiệm | Ví dụ |
| --- | --- | --- |
| User interface | Nhận input, trình bày output | REST controller, CLI, consumer |
| Application | Điều phối use case, transaction, bảo mật; không biết luật nghiệp vụ | `HoldSeatsService`, command, result |
| Domain | Luật nghiệp vụ và mô hình domain | aggregate, entity, value object, domain service, interface repository |
| Infrastructure | Kỹ thuật mà ứng dụng cần | repository JPA, cache, gửi message, gọi API ngoài |

:::pitfall[Hình kim tự tháp "dependency flow" từ UI xuống infrastructure dễ hiểu sai]{level=mid}
Slide vẽ bốn tầng chồng nhau với mũi tên phụ thuộc đi từ UI xuống Infrastructure, giống layered cổ điển. Nếu theo đúng mũi tên đó thì domain phụ thuộc infrastructure, ngược với mọi điều ở phần 1. Cách đọc đúng cho DDD hiện đại: **domain không phụ thuộc gì**; application phụ thuộc domain; infrastructure phụ thuộc domain (để cài đặt interface repository) và application; UI phụ thuộc application. Infrastructure nằm "dưới" theo luồng gọi lúc chạy, nhưng "ngoài" theo phụ thuộc mã nguồn. Evans viết sách năm 2003 trước khi hexagonal và onion phổ biến; các cuốn sau (Vernon 2013) đã đặt domain ở tâm.
:::

## 6. Bài tập về nhà: khung codebase đặt vé máy bay

Đề (diễn giải): dựng một codebase áp dụng clean architecture + DDD cho use case đặt vé máy bay, ở mức cao: chỉ tạo package và class, không cần viết logic.

Mình làm thêm một bước: viết logic tối thiểu đủ để biên dịch và chạy một luồng (giữ hai ghế, rồi người thứ hai giữ trùng ghế bị từ chối), và kiểm tra ranh giới bằng ArchUnit.

### 6.1. Chia bounded context

Với đặt vé, mình chọn ba context (bài tập chỉ dựng hai cái đầu):

- **Booking** (bán vé): giữ ghế cho hành khách, tính giá, xác nhận khi thanh toán thành công, hết hạn sau 10 phút.
- **Flight** (khai thác chuyến bay, tồn kho ghế): lịch bay, sơ đồ ghế, trạng thái từng ghế. Là nguồn sự thật về ghế.
- **Payment**: tạo link thanh toán, nhận IPN, đối soát. Ở đây chỉ là port ra từ Booking; chi tiết ở [tích hợp VNPay](/posts/tich-hop-cong-thanh-toan-vnpay).

### 6.2. Cây package

```text
com.example.flightbooking
├── booking                                  # bounded context Booking
│   ├── domain
│   │   ├── model        Booking (aggregate root), Ticket, BookingId, BookingStatus,
│   │   │                FlightRef, Passenger, SeatNo, Money
│   │   ├── port         BookingRepository, SeatInventory, PaymentGateway   (interface)
│   │   └── service      FarePolicy                                         (domain service, thuần)
│   ├── application      HoldSeatsUseCase (port vào), HoldSeatsService,
│   │                    HoldSeatsCommand, HoldSeatsResult
│   └── adapter
│       ├── in/web       BookingController (+ HoldRequest)
│       └── out
│           ├── persistence  InMemoryBookingRepository (bản thật: JPA + mapper),
│           │                FlightSeatInventoryAdapter (anti-corruption layer sang Flight)
│           └── payment      FakePaymentGateway (bản thật: VnpayPaymentGateway)
├── flight                                   # bounded context Flight
│   ├── api              SeatHoldApi        (API công khai duy nhất của context)
│   ├── application      SeatHoldService
│   └── domain/model     FlightSeatMap      (aggregate: sơ đồ ghế một chuyến)
└── config               Main               (composition root; trong Spring là @Configuration)
```

Vài quyết định đáng giải thích:

- **Port ra nằm trong `domain.port`**, vì domain/application cần chúng và chúng thuộc ngôn ngữ của Booking (`SeatInventory.holdAll`), không phải ngôn ngữ của JPA hay của context Flight.
- **`Booking` tham chiếu chuyến bay bằng `FlightRef`** (số hiệu + ngày), không giữ object `Flight` của context kia.
- **Booking không tự giữ ghế**. Nó yêu cầu context Flight qua port `SeatInventory`; adapter `FlightSeatInventoryAdapter` dịch sang `SeatHoldApi` của Flight. Nếu sau này Flight tách thành service riêng, chỉ adapter đổi sang gọi HTTP.
- **Use case có interface** (`HoldSeatsUseCase`) để controller và test phụ thuộc vào abstraction; với team nhỏ có thể bỏ interface này, gọi thẳng service.

### 6.3. Application service

```java
public class HoldSeatsService implements HoldSeatsUseCase {
    private final BookingRepository bookings;
    private final SeatInventory inventory;
    private final PaymentGateway payment;
    private final FarePolicy fares;
    private final Clock clock;

    // constructor nhận đủ 5 dependency: Spring inject, test truyền bản giả

    @Override
    public HoldSeatsResult hold(HoldSeatsCommand cmd) {
        FlightRef flight = new FlightRef(cmd.flightNo(), cmd.date());
        Map<SeatNo, Passenger> seats = cmd.seatToPassengerName().entrySet().stream()
            .collect(Collectors.toMap(e -> new SeatNo(e.getKey()), e -> new Passenger(e.getValue(), "N/A")));
        Booking booking = Booking.hold(flight, seats, fares.farePerSeat(flight, 50), clock.instant());
        if (!inventory.holdAll(flight, seats.keySet(), booking.id())) throw new IllegalStateException("SEAT_UNAVAILABLE");
        bookings.save(booking);
        return new HoldSeatsResult(booking.id().value().toString(),
            booking.total().amount().toPlainString(), payment.createPaymentUrl(booking.id(), booking.total()));
    }
}
```

Không có `if` nghiệp vụ nào ở đây ngoài việc chuyển lỗi. Luật số ghế nằm trong `Booking.hold`, luật giá trong `FarePolicy`, luật trùng ghế trong `FlightSeatMap`.

Chạy `Main` (composition root tự `new` và nối mọi thứ):

```text
HoldSeatsResult[bookingId=809bf539-..., total=2400000, paymentUrl=https://pay.example/checkout?ref=809bf539-...&amount=2400000]
second hold: SEAT_UNAVAILABLE
```

:::pitfall[Giữ ghế ở context khác rồi lưu booking thất bại để lại ghế bị giữ mồ côi]{level=senior}
`inventory.holdAll(...)` thành công, rồi `bookings.save(...)` ném lỗi (DB chết, vi phạm ràng buộc): ghế đã bị giữ cho một booking không tồn tại. Trong monolith một database, đặt cả hai trong một transaction (`@Transactional` ở application service) là đủ. Khi Flight là service riêng thì không có transaction chung: dùng **giữ có hạn** (hold tự hết hạn sau 10 phút nên tự dọn), gọi `release` trong nhánh lỗi, hoặc đảo thứ tự (lưu booking `PENDING` trước, giữ ghế, rồi cập nhật) kết hợp outbox. Đây là bài toán saga thu nhỏ; quyết định thứ tự và đền bù phải có trong thiết kế, không để mặc định.
:::

### 6.4. Kiểm tra ranh giới bằng ArchUnit

Bốn quy tắc, chạy bằng ArchUnit 1.4.1 trên bytecode của khung trên:

```java
// 1. domain thuần: không phụ thuộc application/adapter hay framework
noClasses().that().resideInAPackage("..domain..")
    .should().dependOnClassesThat().resideInAnyPackage("..application..", "..adapter..",
        "org.springframework..", "jakarta.persistence..");

// 2. hình củ hành của context Booking, loại trừ composition root
onionArchitecture()
    .domainModels("..booking.domain.model..")
    .domainServices("..booking.domain.service..", "..booking.domain.port..")
    .applicationServices("..booking.application..")
    .adapter("web", "..booking.adapter.in.web..")
    .adapter("persistence", "..booking.adapter.out.persistence..")
    .adapter("payment", "..booking.adapter.out.payment..")
    .ignoreDependency(resideInAPackage("..config.."), DescribedPredicate.alwaysTrue());

// 3. context khác chỉ được gọi Flight qua flight.api
noClasses().that().resideOutsideOfPackages("..flight..", "..config..")
    .should().dependOnClassesThat().resideInAnyPackage("..flight.domain..", "..flight.application..", "..flight.adapter..");

// 4. không có vòng phụ thuộc giữa các context
slices().matching("com.example.flightbooking.(*)..").should().beFreeOfCycles();
```

```text
OK   domain is framework-free and depends on nothing outward
OK   Onion architecture consisting of
OK   other contexts use only flight.api
OK   slices matching 'com.example.flightbooking.(*)..' should be free of cycles
0 rule(s) failed
```

Lần chạy đầu tiên, quy tắc 2 và 3 báo lỗi ở `Main` vì composition root biết mọi implementation; dời nó vào `config` và loại trừ. Thêm một class domain có field kiểu adapter thì quy tắc 1 và 2 báo lỗi kèm tên field. Trong dự án Spring, các quy tắc này nằm trong một class test `@AnalyzeClasses` và chạy trong CI cùng unit test.

### 6.5. Một senior sẽ cải thiện gì

- Thêm context **Payment** thật với sự kiện `PaymentSucceeded` → Booking `confirm`, qua outbox; handler idempotent theo mã giao dịch.
- `requestId` trong command chưa được dùng: lưu với ràng buộc unique để request lặp (bấm hai lần, retry) không tạo hai booking (xem [idempotency key](/posts/rest-api-async-job-va-idempotency-key)).
- `FlightSeatMap` trong bộ nhớ dùng `synchronized`; bản thật là bảng ghế với `UPDATE ... WHERE holder IS NULL` hoặc `SELECT ... FOR UPDATE ORDER BY seat_no` (xem [giữ ghế đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi)).
- Giá vé trả `BigDecimal` không làm tròn: định nghĩa scale và rounding trong `Money` theo tiền tệ (VND 0 chữ số lẻ).
- Spring Modulith (`ApplicationModules.of(App.class).verify()`) thay cho quy tắc 3 và 4, kèm sơ đồ module tự sinh.

## Câu hỏi phỏng vấn

### Mid

:::interview[Entity khác value object thế nào? Cho ví dụ.]{level=mid}
Entity có danh tính và vòng đời: hai booking khác nhau dù cùng dữ liệu, và vẫn là một booking khi trạng thái đổi; so sánh bằng ID. Value object chỉ có giá trị: không ID, bất biến, hai `Money(100000, VND)` thay được cho nhau; so sánh bằng mọi thuộc tính. Ví dụ entity: User, Flight, Booking; value object: Money, Address, SeatNo, DateRange. Trong Java 21 value object hợp với `record`.
:::

:::interview[Bounded context là gì? Vì sao cần?]{level=mid}
Một vùng của hệ thống có mô hình và ngôn ngữ riêng, trong đó mỗi từ có đúng một nghĩa. Cùng một từ ("Booking", "credit") có nghĩa khác nhau ở các bộ phận; một model chung cho tất cả sẽ phình to và mâu thuẫn. Mỗi context có model riêng, giao tiếp qua API hoặc sự kiện, vận hành độc lập; ranh giới context là package cấp cao trong monolith và ứng viên tách service.
:::

:::interview[Package-by-feature có lợi gì so với package-by-layer?]{level=mid}
Thay đổi một tính năng nằm gọn trong một package; class nội bộ để package-private nên trình biên dịch chặn truy cập chéo; cấu trúc thư mục nói lên nghiệp vụ; dễ giao một package cho một team và tách thành service sau. Package-by-layer bắt mọi thứ public và rải một thay đổi ra nhiều package.
:::

:::interview[Application service khác domain service thế nào?]{level=mid}
Domain service chứa luật nghiệp vụ không thuộc một entity cụ thể (chính sách giá, kiểm tra điều kiện bay), không trạng thái, tốt nhất là thuần. Application service điều phối một use case: nạp aggregate, gọi domain, lưu, phát sự kiện, quản lý transaction và bảo mật; nó không chứa luật nghiệp vụ.
:::

### Senior

:::interview[Aggregate là gì và thiết kế ranh giới aggregate thế nào?]{level=senior}
Cụm entity và value object coi như một đơn vị nhất quán, truy cập qua aggregate root, một transaction sửa một aggregate. Thiết kế nhỏ nhất đủ giữ bất biến cần nhất quán ngay; tham chiếu aggregate khác bằng ID; nhất quán giữa aggregate bằng sự kiện. Aggregate to (Flight chứa mọi ghế và booking) gây tranh chấp khoá và tải chậm.
:::

:::interview[Repository interface đặt ở đâu và vì sao?]{level=senior}
Trong domain layer (hoặc cạnh use case), cài đặt ở infrastructure. Đó là dependency inversion: domain định nghĩa thứ nó cần bằng ngôn ngữ của nó, hạ tầng phụ thuộc vào domain để cài đặt, nên domain test được với bản trong bộ nhớ và đổi công nghệ lưu trữ không đụng domain. Mỗi aggregate root một repository, không có repository cho entity bên trong.
:::

:::interview[Hai bounded context nói chuyện với nhau thế nào mà không dính chặt?]{level=senior}
Qua API công khai của context bị gọi (interface trong monolith, REST/gRPC, hoặc sự kiện), không đọc bảng hay class nội bộ của nhau. Phía gọi có anti-corruption layer dịch mô hình bên kia sang ngôn ngữ của mình. Ưu tiên sự kiện cho thứ chấp nhận nhất quán sau; cuộc gọi đồng bộ cho thứ cần câu trả lời ngay (giữ ghế), kèm xử lý lỗi và đền bù vì không có transaction chung.
:::

:::interview[Bạn có áp dụng DDD cho mọi dự án không?]{level=senior}
Không. DDD đáng giá khi nghiệp vụ phức tạp và là lợi thế cạnh tranh (giá, đặt chỗ, thanh toán), có chuyên gia nghiệp vụ để cùng mô hình hoá, và dự án sống lâu. Với CRUD, công cụ nội bộ hay phần nghiệp vụ "generic" (gửi email, xác thực) thì dùng giải pháp có sẵn và kiến trúc gọn. Phần strategic (bounded context, ngôn ngữ chung) hữu ích rộng hơn phần tactical.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| domain-driven design | /dəˈmeɪn ˈdrɪvn dɪˈzaɪn/ | thiết kế hướng nghiệp vụ | "Domain-driven design pays off when the business rules are the hard part." |
| bounded context | /ˈbaʊndɪd ˈkɒntekst/ | vùng có mô hình và ngôn ngữ riêng | "Booking and Flight are separate bounded contexts with their own models." |
| ubiquitous language | /juːˈbɪkwɪtəs ˈlæŋɡwɪdʒ/ | ngôn ngữ chung giữa dev và nghiệp vụ | "The ubiquitous language shows up in our class and method names." |
| aggregate root | /ˈæɡrɪɡət ruːt/ | gốc của cụm aggregate | "All changes go through the aggregate root, which enforces the invariants." |
| invariant | /ɪnˈveəriənt/ | bất biến nghiệp vụ | "The invariant is one to nine seats per booking." |
| value object | /ˈvæljuː ˈɒbdʒɪkt/ | object nhận diện bằng giá trị | "Money is a value object, so we model it as a record." |
| primitive obsession | /ˈprɪmətɪv əbˈseʃn/ | lạm dụng kiểu nguyên thuỷ | "Wrapping seat numbers in a type fixed a class of primitive obsession bugs." |
| anti-corruption layer | /ˌænti kəˈrʌpʃn ˈleɪə/ | lớp dịch giữa hai context | "An anti-corruption layer keeps the other context's model out of ours." |
| eventual consistency | /ɪˈventʃuəl kənˈsɪstənsi/ | nhất quán sau một thời gian | "Across aggregates we accept eventual consistency through events." |
| package-private | /ˈpækɪdʒ ˈpraɪvət/ | chỉ thấy trong cùng package | "Internals are package-private, so other features can't reach them." |
| screaming architecture | /ˈskriːmɪŋ ˈɑːkɪtektʃə/ | cấu trúc nói lên nghiệp vụ | "With package-by-feature, the folder tree screams flight booking, not Spring." |
| event storming | /ɪˈvent ˈstɔːmɪŋ/ | workshop tìm sự kiện nghiệp vụ | "We found the context boundaries in an event storming session." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
