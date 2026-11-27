---
title: "DDD và cấu trúc package: bounded context, aggregate và khung codebase đặt vé máy bay"
description: "Chia codebase theo nghiệp vụ: package-by-layer và package-by-feature, bounded context, ubiquitous language, entity, value object, aggregate, các tầng DDD, rồi dựng khung codebase đặt vé máy bay và kiểm tra ranh giới bằng ArchUnit."
date: 2026-11-18
area: oop-design
level: senior
kind: practice
series: backend-advanced
tags: [domain-driven-design, bounded-context, aggregate, value-object, package-by-feature, archunit]
---

> Cụm bài **Kiến trúc codebase**: [1. Layered, hexagonal, onion, clean](/posts/kien-truc-layered-hexagonal-clean) · **2. DDD và cấu trúc package**

[Phần 1](/posts/kien-truc-layered-hexagonal-clean) trả lời "phụ thuộc hướng về đâu"; bài này trả lời **domain chia thành mấy phần, mỗi phần nằm ở package nào**. Câu trả lời đến từ Domain-Driven Design (DDD), áp vào khung codebase đặt vé máy bay (Java 21, đã chạy, kèm 4 quy tắc ArchUnit 1.4.1).

:::summary
- Chia package theo **tính năng (bounded context) ở cấp cao nhất, tầng bên trong**: thay đổi nằm gọn một chỗ, class nội bộ để package-private.
- **Bounded context**: vùng mà mỗi từ có đúng một nghĩa, có model riêng. Hai context nói chuyện qua API công khai hoặc sự kiện, kèm anti-corruption layer.
- **Entity** có ID và vòng đời; **value object** chỉ có giá trị, bất biến (Java `record`).
- **Aggregate** = ranh giới nhất quán: đi qua root, một transaction sửa một aggregate, thiết kế nhỏ, tham chiếu aggregate khác bằng ID.
- Application service điều phối, không chứa luật; luật ở aggregate và domain service. Interface repository ở domain.
- Bẫy số 1: một model `Booking` dùng chung cho mọi bộ phận thành God class; aggregate quá to (Flight chứa mọi ghế) gây tranh chấp khoá.

**Hình dung:** mỗi bounded context là một phòng ban có từ điển riêng; họ trao đổi bằng phiếu yêu cầu (API, sự kiện), không ai vào lục tủ hồ sơ của phòng khác.
:::

::::sheet
### Chia package theo tầng hay tính năng
Chia theo tầng dễ bắt đầu nhưng không giấu được gì. Chia theo **tính năng** giữ mỗi thay đổi nghiệp vụ trong một package, class nội bộ để **package-private**.

| Cách chia | Được | Mất |
| --- | --- | --- |
| Theo tầng | Đơn giản, hợp CRUD nhỏ | Mọi class `public`, sửa rải 4–5 package |
| Theo tính năng | Đóng gói, dễ tách service | Phải chọn đúng ranh giới |
| Tính năng ngoài, tầng trong | Mặc định cho backend có nghiệp vụ | Cần chỗ cho đồ dùng chung |

### Bounded context
**Bounded context** là vùng mà mỗi từ có đúng một nghĩa và có model riêng. Hai context nói chuyện qua API công khai hoặc sự kiện, kèm **anti-corruption layer** dịch mô hình.

- Bán vé: `Booking` có hành khách và giá
- Khai thác chuyến bay: `SeatHold` trên sơ đồ ghế
- Kế toán: `Receivable`, một khoản phải thu
- Liên kết nhau bằng `bookingId` và sự kiện

### Entity và value object
**Entity** có ID và vòng đời, `equals` theo ID. **Value object** chỉ có giá trị, bất biến; Java `record` hợp nhất.

```java
public record Money(BigDecimal amount,
                    Currency currency) {
  public Money {
    if (amount.signum() < 0)
      throw new IllegalArgumentException("negative");
  }
}
```

### Thiết kế aggregate
**Aggregate** là cụm object giữ một bất biến nghiệp vụ, mọi truy cập đi qua **root**. `Flight` chứa 180 ghế thì hai khách giữ hai ghế khác vẫn tranh một khoá.

- Thiết kế nhỏ, chỉ đủ giữ bất biến
- Tham chiếu aggregate khác bằng ID
- Một transaction sửa một aggregate
- Không `setStatus()`: dùng method tên nghiệp vụ như `confirm()`

### Các tầng của DDD
Bốn tầng tách luật nghiệp vụ khỏi kỹ thuật. **Domain ở tâm**, không phụ thuộc gì; interface repository nằm ở domain, cài đặt ở infrastructure.

```mermaid
flowchart TD
  UI["User interface: controller"] --> APP["Application: điều phối use case"]
  APP --> DOM["Domain: aggregate, luật"]
  INF["Infrastructure: JPA, gọi API ngoài"] --> DOM
  INF --> APP
```

### Luật nằm ở đâu
**Application service** chỉ điều phối: nạp, gọi domain, lưu, phát sự kiện. Thấy `if` về luật ở đây là luật đặt sai chỗ.

| Thành phần | Giữ gì | Ví dụ |
| --- | --- | --- |
| Aggregate | Luật của chính nó | `Booking.confirm()` |
| Domain service | Luật không thuộc riêng ai | `FarePolicy` |
| Application service | Transaction, điều phối | `HoldSeatsService` |

### Ghi nhớ
- Tính năng ở cấp cao nhất, tầng bên trong.
- Một từ một nghĩa trong mỗi bounded context.
- Aggregate nhỏ, tham chiếu bằng ID.
- Kiểm tra ranh giới bằng ArchUnit trong CI.
### Điểm phỏng vấn
- Entity khác value object? → Entity có ID, value object so bằng giá trị.
- Aggregate to có vấn đề gì? → Tranh chấp khoá, nạp hàng nghìn dòng.
- Hai context gọi nhau thế nào? → API công khai hoặc sự kiện, qua anti-corruption layer.
### Lỗi thường gặp
- Một model `Booking` dùng chung mọi bộ phận thành God class.
- Đọc sơ đồ bốn tầng theo nghĩa đen: domain phụ thuộc infrastructure.
- Giữ ghế ở context khác, lưu booking lỗi: ghế bị giữ mồ côi.
::::

## 1. Chia package theo tầng hay theo tính năng

**Ý chính:** theo tầng không đóng gói được gì; theo tính năng giữ mỗi thay đổi trong một package và để trình biên dịch chặn truy cập chéo.

### 1.1. Package-by-layer

```text
com.example.shop
├── controller   (OrderController, ProductController, UserController, ...)
├── service      (OrderService, ProductService, UserService, ...)
├── repository   (OrderRepository, ProductRepository, ...)
├── entity
└── dto
```

### 1.2. Package-by-feature

```text
com.example.shop
├── order       (OrderController, OrderService, Order, OrderRepository, ...)
├── catalog     (ProductController, Product, ...)
├── customer
└── shared      (Money, các tiện ích thật sự dùng chung)
```

| | Package-by-layer | Package-by-feature |
| --- | --- | --- |
| Thêm mã giảm giá cho đơn | Chạm 4–5 package | Nằm trong `order` |
| Class nội bộ | Phải `public`: `ProductService` gọi thẳng `OrderRepository` | **package-private**, package khác không thấy |
| Cây thư mục nói gì | "Đây là ứng dụng Spring" | Ứng dụng làm gì ("screaming architecture") |

Mặc định cho backend có nghiệp vụ: tính năng (bounded context) ở cấp cao nhất, tầng bên trong (`order.domain`, `order.application`, `order.adapter`).

::::deep[Ba cách bố trí và khi nào dùng]
- Package-by-layer gom class cùng loại kỹ thuật; với 40 tính năng thì mọi thay đổi rải khắp nơi và tên package không kể gì về nghiệp vụ.
- Package-by-feature: Robert Martin gọi cây thư mục kể được ứng dụng làm gì là "screaming architecture".
- Cách lai ngược lại hay gặp: `api`, `app`, `domain.<tính năng>`, `infrastructure` ở trên, trong `domain` chia `booking`, `homestay`, `user`.

:::tradeoff[Package theo tầng, theo tính năng, hay lai]{level=mid}
- **Theo tầng**: hợp ứng dụng nhỏ, team mới, CRUD. Giá: không đóng gói được, thay đổi rải nhiều nơi.
- **Theo tính năng, tầng bên trong**: hợp nghiệp vụ nhiều, nhiều người sửa song song; giấu chi tiết bằng package-private, dễ tách service. Giá: phải chọn ranh giới tính năng (DDD giúp), và thứ dùng chung thật cần chỗ riêng.
- **Tầng ở ngoài, tính năng bên trong** (`domain.booking`, `infrastructure.repository`): thoả hiệp phổ biến, giữ hướng phụ thuộc giữa tầng, nhưng adapter mọi tính năng nằm chung nên ranh giới chỉ rõ ở domain.
:::

Câu hỏi còn lại: chia "tính năng" theo tiêu chí nào (`order` và `payment` là một hay hai? `flight` và `seat`?). DDD trả lời câu này.
::::

## 2. DDD là gì

**Ý chính:** DDD (Eric Evans, 2003) đặt nghiệp vụ ở trung tâm; framework và database là chi tiết.

| Phần | Làm gì |
| --- | --- |
| **Strategic design** | Chia bounded context và quan hệ giữa chúng: quyết định package cấp cao, ranh giới service |
| **Tactical design** | Khối xây dựng trong một context: entity, value object, aggregate, domain service, repository, domain event |

::::deep[DDD là cách làm việc]
DDD vừa là tập kỹ thuật vừa là cách làm việc: dev và chuyên gia nghiệp vụ cùng xây mô hình. Tên class, method trong code phải khớp với cách người nghiệp vụ nói.
::::

## 3. Strategic design

**Ý chính:** tìm vùng mà mỗi từ có một nghĩa, cho mỗi vùng model riêng, và chỉ cho chúng nói chuyện qua API công khai.

### 3.1. Bounded context

"Booking" với bán vé là đơn có hành khách và giá; với khai thác chuyến bay là một dòng giữ ghế; với kế toán là khoản phải thu. Nhét cả ba vào một class `Booking` cho ra class 60 field mà ai sửa cũng sợ.

Mỗi context có model riêng, vận hành độc lập, và là ứng viên cho package cấp cao hoặc service riêng khi tách [microservice](/posts/microservices-ranh-gioi-service).

::::deep[Ví dụ "letter", "credit" và cách tìm ranh giới bằng Event Storming]
Vận hành độc lập: context thống kê chết không kéo bán vé chết theo.

Hai ví dụ về một từ, hai nghĩa:

- "Letter" ở bưu điện là lá thư viết trên giấy; trong giáo dục (dạy đánh vần) là một chữ cái.
- "Credit" trong cho vay là khả năng mua trước trả sau dựa trên uy tín; trong thanh toán là tài khoản nhận tiền (bên có).

Model mỗi context có thể trùng tên class nhưng khác nghĩa. Cách tìm ranh giới service và tách monolith từng bước: [Microservices: khi nào tách và tìm ranh giới service](/posts/microservices-ranh-gioi-service).

Cách tìm ranh giới thường dùng:

- **Event Storming**: dev và nghiệp vụ dán các sự kiện nghiệp vụ ("Ghế đã giữ", "Thanh toán thành công", "Vé đã xuất") lên tường theo thời gian, rồi nhóm lại.
- Nhìn chỗ cùng một từ đổi nghĩa, chỗ đổi người phụ trách.
- Nhìn chỗ dữ liệu cần nhất quán ngay so với chỗ chấp nhận trễ.
::::

### 3.2. Ubiquitous language

Trong một context, dev và nghiệp vụ dùng chung một từ vựng, cả **trong code**. Nghiệp vụ nói "giữ ghế 10 phút rồi hết hạn" thì code có `Booking.hold(...)`, `holdUntil`, `EXPIRED`, không phải `insertTempRecord()` hay `status = 3`.

:::pitfall[Một model dùng chung cho mọi context biến thành "God class"]{level=senior}
Dấu hiệu: `Booking` có 50+ field, nửa null tuỳ ai dùng, mọi team sửa cùng file. Chữa: mỗi context một model (`SeatHold`, `Receivable`), liên kết bằng `bookingId`.
:::

::::deep[Lợi ích của mô hình hoá chung]
- Gọi là ngôn ngữ phổ quát: cùng từ trong họp, trong tài liệu và trong code.
- Cùng mô hình hoá ép dev hiểu bài toán, và cho nghiệp vụ thấy chỗ mô hình của họ mâu thuẫn ("vé hoàn rồi có đổi được không?").
- Sales có `Booking`, Flight Ops có `SeatHold`, Accounting có `Receivable`, liên kết bằng ID và sự kiện.
- Dấu hiệu God class còn có: migration nào cũng chạm bảng này. Trùng dữ liệu là giá cho sự độc lập.
::::

### 3.3. Quan hệ giữa các context

API công khai là interface, REST hoặc sự kiện. Phía gọi có **anti-corruption layer** dịch mô hình bên kia; ở mục 6 là `FlightSeatInventoryAdapter`.

## 4. Tactical design

**Ý chính:** luật sống trong entity, value object, aggregate; domain service giữ luật không thuộc riêng ai; application service chỉ điều phối.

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

| Khối | Là gì | Ví dụ |
| --- | --- | --- |
| Entity | Có ID và vòng đời; `equals`/`hashCode` theo ID | `User`, `Flight`, `Booking` |
| Value object | Chỉ có giá trị, bất biến, dùng chung được | `Money`, `SeatNo`, `Address`, `DateRange` |
| Domain service | Luật không thuộc entity nào; không trạng thái, không I/O | `FarePolicy` |
| Application service | Nạp, gọi domain, lưu, phát sự kiện, transaction | `BookingService` |
| Repository | Collection của aggregate; interface ở domain | `BookingRepository` |
| Factory | Tạo aggregate đúng bất biến | `Booking.hold(...)` |
| Domain event | Việc đã xảy ra, tên thì quá khứ | `BookingConfirmed`, `SeatsReleased` |

### 4.1. Entity

Cùng thuộc tính vẫn là hai entity; đổi thuộc tính vẫn là chính nó.

### 4.2. Value object

Hai `Money(100000, VND)` bằng nhau, thay được cho nhau. Java 21 `record` có sẵn bất biến và `equals`/`hashCode` theo giá trị; compact constructor kiểm tra bất biến:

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

::::deep[Khi nào bọc kiểu nguyên thuỷ thành value object]
Value object khác: cấu hình, enum. Dùng value object thay cho `String`/`BigDecimal` thuần khi khái niệm có luật (tiền, mã ghế, email, khoảng ngày) và cho ID của aggregate.

:::tradeoff[Value object hay kiểu nguyên thuỷ (primitive obsession)]{level=mid}
- **`String seat`, `BigDecimal price`, `long bookingId`**: ít class, map JPA/JSON thẳng. Giá: truyền nhầm thứ tự tham số (`book(flightId, bookingId)`) vẫn biên dịch, kiểm tra định dạng rải khắp nơi, cộng tiền khác loại không ai chặn.
- **`SeatNo`, `Money`, `BookingId`**: kiểm tra một lần trong constructor, sau đó mọi nơi tin được; trình biên dịch bắt nhầm loại; hành vi (`plus`, `convert`) có chỗ ở. Giá: thêm class, cần converter cho JPA (`@Embeddable` hoặc `AttributeConverter`) và Jackson.
- Áp dụng cho khái niệm có luật (tiền, mã ghế, email, khoảng ngày) và ID của aggregate; không cần bọc mọi chuỗi.
:::
::::

### 4.3. Aggregate

**Aggregate** là cụm entity và value object giữ một **bất biến nghiệp vụ** (invariant); mọi truy cập đi qua **aggregate root**, một transaction sửa và lưu trọn một aggregate. `Booking` chứa các `Ticket`; bất biến: 1–9 ghế, chỉ xác nhận khi đang `HELD` và chưa hết hạn.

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

Không có `setStatus()`: đổi trạng thái qua method tên nghiệp vụ có kiểm tra bất biến.

:::pitfall[Aggregate quá to làm tranh chấp khoá và tải chậm]{level=senior}
`Flight` chứa cả 180 ghế: hai khách giữ hai ghế khác nhau tranh một khoá (hoặc một version), nạp aggregate kéo hàng nghìn dòng.

Vaughn Vernon: aggregate **nhỏ**, tham chiếu **bằng ID**, **một aggregate mỗi transaction**, nhất quán giữa aggregate bằng sự kiện.
:::

::::deep[Đặt luật "không bán trùng ghế" ở đâu]
`Flight` làm root chứa mọi ghế và mọi booking nghe "đúng" vì giữ được luật không bán trùng ghế, nhưng mỗi lần giữ một ghế phải khoá và lưu cả chuyến. Nhất quán giữa aggregate là eventual consistency. Luật "không bán trùng ghế" đặt ở mức nhỏ nhất đủ giữ nó: một dòng ghế với ràng buộc unique hoặc câu lệnh có điều kiện.
::::

### 4.4. Domain service, application service

Application service **không biết luật**: thấy `if` về luật ở đây là đặt sai chỗ. Domain service nên thuần.

### 4.5. Repository

Mỗi root một repository: `BookingRepository` ở domain, `BookingRepositoryImpl` (hay `JpaBookingRepositoryAdapter`) ở infrastructure. Có `TicketRepository` là dấu hiệu ranh giới aggregate bị phá.

### 4.6. Factory, domain event

Aggregate ghi nhận event, application service phát sau khi lưu; phát tin cậy cần outbox (xem [Observer và Spring event](/posts/observer-pattern-va-spring-event)).

::::deep[Chi tiết domain service, factory, event]
- Domain service thường liên quan nhiều aggregate hoặc một chính sách: giá theo số ghế còn lại, hành khách có được bay tuyến này.
- Application service kiểu `BookingService` còn lo bảo mật và quản lý transaction.
- Repository giống collection (`findById`, `save`).
- Factory đơn giản là static method trên root (`Booking.hold(...)`), phức tạp thì class riêng.
- Context khác nghe domain event để cập nhật model của mình.
::::

## 5. Các tầng của DDD

**Ý chính:** bốn tầng tách luật khỏi kỹ thuật; domain ở tâm và không phụ thuộc tầng nào.

| Tầng | Trách nhiệm | Ví dụ |
| --- | --- | --- |
| User interface | Nhận input, trình bày output | REST controller, CLI, consumer |
| Application | Điều phối use case, transaction, bảo mật; không biết luật nghiệp vụ | `HoldSeatsService`, command, result |
| Domain | Luật nghiệp vụ và mô hình domain | aggregate, entity, value object, domain service, interface repository |
| Infrastructure | Kỹ thuật mà ứng dụng cần | repository JPA, cache, gửi message, gọi API ngoài |

::::deep[Đọc lại sơ đồ bốn tầng]
:::pitfall[Hình kim tự tháp "dependency flow" từ UI xuống infrastructure dễ hiểu sai]{level=mid}
Sơ đồ hay gặp vẽ bốn tầng chồng nhau, mũi tên phụ thuộc đi từ UI xuống Infrastructure như layered cổ điển. Theo đúng mũi tên thì domain phụ thuộc infrastructure, ngược với phần 1.

Cách đọc đúng: **domain không phụ thuộc gì**; application phụ thuộc domain; infrastructure phụ thuộc domain (để cài interface repository) và application; UI phụ thuộc application. Infrastructure nằm "dưới" theo luồng gọi lúc chạy, nhưng "ngoài" theo phụ thuộc mã nguồn. Evans viết sách năm 2003, trước khi hexagonal và onion phổ biến; các cuốn sau (Vernon 2013) đã đặt domain ở tâm.
:::
::::

## 6. Bài tập: khung codebase đặt vé máy bay

Đề: dựng codebase clean architecture + DDD cho đặt vé máy bay, chỉ cần package và class. Mình thêm logic đủ chạy một luồng (giữ hai ghế, người thứ hai giữ trùng bị từ chối) và kiểm tra bằng ArchUnit.

### 6.1. Chia bounded context

| Context | Lo gì |
| --- | --- |
| **Booking** | Giữ ghế, tính giá, xác nhận khi thanh toán xong, hết hạn sau 10 phút |
| **Flight** | Lịch bay, sơ đồ ghế, trạng thái ghế: nguồn sự thật về ghế |
| **Payment** | Chỉ là port ra từ Booking; chi tiết ở [tích hợp VNPay](/posts/tich-hop-cong-thanh-toan-vnpay) |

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

| Quyết định | Vì sao |
| --- | --- |
| Port ra trong `domain.port` | Nói ngôn ngữ Booking (`SeatInventory.holdAll`), không phải JPA hay Flight |
| `Booking` giữ `FlightRef` | Số hiệu + ngày, không giữ object `Flight` của context kia |
| Ghế đi qua `SeatInventory` → `SeatHoldApi` | Flight tách service thì chỉ adapter đổi sang HTTP |
| Use case có interface `HoldSeatsUseCase` | Controller, test phụ thuộc abstraction; team nhỏ có thể bỏ |

### 6.3. Application service

`HoldSeatsService` không có `if` nghiệp vụ nào ngoài việc chuyển lỗi. Luật số ghế ở `Booking.hold`, luật giá ở `FarePolicy`, luật trùng ghế ở `FlightSeatMap`.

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

Chạy `Main` (composition root, nơi `new` và nối mọi thứ):

```text
HoldSeatsResult[bookingId=809bf539-..., total=2400000, paymentUrl=https://pay.example/checkout?ref=809bf539-...&amount=2400000]
second hold: SEAT_UNAVAILABLE
```

::::deep[Ghế bị giữ mồ côi: ba cách xử lý]
:::pitfall[Giữ ghế ở context khác rồi lưu booking thất bại để lại ghế bị giữ mồ côi]{level=senior}
`inventory.holdAll(...)` thành công, rồi `bookings.save(...)` ném lỗi (DB chết, vi phạm ràng buộc): ghế bị giữ cho một booking không tồn tại. Trong monolith một database, `@Transactional` ở application service bọc cả hai là đủ.

Khi Flight là service riêng thì không có transaction chung. Cách xử lý: **giữ có hạn** (tự hết hạn sau 10 phút nên tự dọn), gọi `release` trong nhánh lỗi, hoặc đảo thứ tự (lưu booking `PENDING` trước, giữ ghế, rồi cập nhật) kèm outbox. Đây là saga thu nhỏ: thứ tự và đền bù phải nằm trong thiết kế.
:::
::::

### 6.4. Kiểm tra ranh giới bằng ArchUnit

Bốn quy tắc trên bytecode, đều pass, chạy trong CI qua class test `@AnalyzeClasses`:

1. Domain không phụ thuộc application, adapter hay framework.
2. Context Booking đúng hình củ hành.
3. Context khác chỉ gọi Flight qua `flight.api`.
4. Không có vòng phụ thuộc giữa các context.

::::deep[Code bốn quy tắc ArchUnit 1.4.1, output và lần chạy đầu bị lỗi]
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

- Lần chạy đầu, quy tắc 2 và 3 báo lỗi ở `Main` vì composition root biết mọi implementation. Cách sửa: dời nó vào `config` và loại trừ.
- Thêm một class domain có field kiểu adapter thì quy tắc 1 và 2 báo lỗi, kèm tên field.
::::

### 6.5. Một senior sẽ cải thiện gì

Năm hướng: Payment thật qua sự kiện, idempotency bằng `requestId`, giữ ghế bằng database, làm tròn tiền, Spring Modulith.

::::deep[Chi tiết năm cải tiến]
- Thêm context **Payment** thật với sự kiện `PaymentSucceeded` → Booking `confirm`, qua outbox; handler idempotent theo mã giao dịch.
- `requestId` trong command chưa được dùng: lưu với ràng buộc unique để request lặp (bấm hai lần, retry) không tạo hai booking (xem [idempotency key](/posts/rest-api-async-job-va-idempotency-key)).
- `FlightSeatMap` trong bộ nhớ dùng `synchronized`; bản thật là bảng ghế với `UPDATE ... WHERE holder IS NULL` hoặc `SELECT ... FOR UPDATE ORDER BY seat_no` (xem [giữ ghế đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi)).
- Giá vé trả `BigDecimal` không làm tròn: định nghĩa scale và rounding trong `Money` theo tiền tệ (VND 0 chữ số lẻ).
- Spring Modulith (`ApplicationModules.of(App.class).verify()`) thay cho quy tắc 3 và 4, kèm sơ đồ module tự sinh.
::::

## Ghi nhớ

- [ ] Tính năng (bounded context) ở cấp cao nhất, tầng bên trong; nội bộ để package-private.
- [ ] Bounded context: mỗi từ một nghĩa, nói chuyện qua API công khai hoặc sự kiện.
- [ ] Entity có ID; value object so bằng giá trị, bất biến (`record`).
- [ ] Aggregate nhỏ, tham chiếu bằng ID, một aggregate mỗi transaction.
- [ ] Application service điều phối; luật ở aggregate và domain service.
- [ ] Domain ở tâm, không phụ thuộc gì; kiểm tra ranh giới bằng ArchUnit trong CI.

Đọc thêm cho thời AI: [Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent), ranh giới package và ArchUnit giúp coding agent sửa đúng chỗ.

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
