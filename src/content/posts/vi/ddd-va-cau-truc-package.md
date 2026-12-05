---
title: "DDD và cấu trúc package: bounded context, aggregate và khung codebase đặt vé máy bay"
description: "Chia codebase theo nghiệp vụ: package-by-layer và package-by-feature, bounded context, ubiquitous language, entity, value object, aggregate, các tầng DDD, rồi dựng khung codebase đặt vé máy bay và kiểm tra ranh giới bằng ArchUnit."
date: 2026-11-18
area: oop-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [domain-driven-design, bounded-context, aggregate, value-object, package-by-feature, archunit]
---

> Cụm bài **Kiến trúc codebase**: [1. Layered, hexagonal, onion, clean](/posts/kien-truc-layered-hexagonal-clean) · **2. DDD và cấu trúc package**

:::summary
```mermaid
flowchart LR
  AS["Application service"] -->|"nạp, lưu"| REPO["Repository"]
  AS -->|"gọi method"| AR["Aggregate root Booking"]
  AS -->|"dùng luật"| DS["Domain service FarePolicy"]
  AR --> E["Entity Ticket"]
  E --> VO["Value object SeatNo, Money"]
```

- Chia package theo **tính năng (bounded context) ở cấp cao nhất, tầng bên trong**: thay đổi nằm gọn một chỗ, class nội bộ để package-private.
- **Bounded context**: vùng mà mỗi từ có đúng một nghĩa, có model riêng; các context nói chuyện qua API công khai hoặc sự kiện.
- **Entity** có ID và vòng đời; **value object** chỉ có giá trị, immutable (Java `record`).
- **Aggregate** là ranh giới nhất quán: đi qua root, một transaction sửa một aggregate, thiết kế nhỏ, tham chiếu aggregate khác bằng ID.
- Application service điều phối, không chứa luật; interface repository ở domain.

**Đọc tiếp nếu:** codebase của bạn có class `Booking` 60 field mà team nào cũng sửa, hoặc bạn sắp chia package cho service mới.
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
**Entity** có ID và vòng đời, `equals` theo ID. **Value object** chỉ có giá trị, immutable; Java `record` hợp nhất.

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
**Aggregate** là cụm object giữ một invariant nghiệp vụ, mọi truy cập đi qua **root**. `Flight` chứa 180 ghế thì hai khách giữ hai ghế khác vẫn tranh một lock.

- Thiết kế nhỏ, chỉ đủ giữ invariant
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
- Aggregate to có vấn đề gì? → Lock contention, nạp hàng nghìn dòng.
- Hai context gọi nhau thế nào? → API công khai hoặc sự kiện, qua anti-corruption layer.
### Lỗi thường gặp
- Một model `Booking` dùng chung mọi bộ phận thành God class.
- Đọc sơ đồ bốn tầng theo nghĩa đen: domain phụ thuộc infrastructure.
- Giữ ghế ở context khác, lưu booking lỗi: ghế bị giữ mồ côi.
::::

## 1. Vấn đề

Codebase đặt vé chia theo tầng: `controller`, `service`, `repository`, `entity`. Class `Booking` có 60 field, nửa null tuỳ ai dùng: bán vé cần hành khách và giá, khai thác chuyến bay cần giữ ghế, kế toán cần khoản phải thu. Thêm mã giảm giá chạm 5 package, và một PR của team kế toán làm hỏng luồng giữ ghế.

## 2. Ý chính

**DDD** (Domain-Driven Design) đặt nghiệp vụ ở trung tâm. Phần chiến lược: tìm **bounded context**, vùng mà mỗi từ có một nghĩa, cho mỗi vùng model riêng (`SeatHold`, `Receivable` thay cho một `Booking` dùng chung), liên kết bằng `bookingId`. Trong một context, code dùng đúng từ của nghiệp vụ (**ubiquitous language**): "giữ ghế 10 phút rồi hết hạn" là `Booking.hold(...)`, `holdUntil`, `EXPIRED`, không phải `status = 3`.

| Khối | Là gì | Ví dụ |
| --- | --- | --- |
| Entity | có ID và vòng đời; `equals` theo ID | `Flight`, `Booking` |
| Value object | chỉ có giá trị, immutable | `Money`, `SeatNo` |
| Aggregate | cụm giữ một invariant, sửa qua root | `Booking` chứa các `Ticket` |
| Domain service | luật không thuộc entity nào, không I/O | `FarePolicy` |
| Application service | nạp, gọi domain, lưu, transaction | `BookingService` |

### 2.1 Chia package thế nào?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Theo tầng (`controller`, `service`) | CRUD nhỏ, ít nghiệp vụ | nhiều tính năng, nhiều team |
| Theo tính năng, tầng bên trong (`booking.domain`, `booking.application`, `booking.adapter`) | backend có nghiệp vụ | ứng dụng vài màn hình |
| Aggregate lớn (Flight chứa mọi ghế) | | hàng trăm người cùng đặt một chuyến: mọi lượt tranh một khoá |

## 3. Trong Java

```java
public class Booking {                                    // aggregate root
    private final BookingId id;
    private final FlightRef flight;                       // aggregate khác: chỉ giữ ID
    private final List<Ticket> tickets;
    private BookingStatus status;
    private final Instant holdUntil;

    public static Booking hold(FlightRef flight, Map<SeatNo, Passenger> seats, Instant now) {
        if (seats.isEmpty() || seats.size() > 9) throw new DomainException("1–9 seats");
        return new Booking(BookingId.next(), flight, Ticket.of(seats), HELD, now.plus(Duration.ofMinutes(10)));
    }

    public void confirm(Instant now) {                    // bất biến nằm ở đây, không ở service
        if (status != HELD) throw new DomainException("not held");
        if (now.isAfter(holdUntil)) throw new DomainException("hold expired");
        status = CONFIRMED;
    }
}
```

Class nội bộ của một context để package-private, package khác không thấy. Ngôn ngữ khác: Go chia theo package nghiệp vụ và thư mục `internal/`; TypeScript dùng module theo tính năng kèm eslint-plugin-boundaries.

::::deep[Context map, các tầng DDD và kiểm ranh giới]
- Hai context nói chuyện qua interface công khai, REST hoặc sự kiện. Phía gọi có **anti-corruption layer** dịch mô hình bên kia (ví dụ `FlightSeatInventoryAdapter` đổi DTO của context chuyến bay sang `SeatAvailability` của context đặt vé).
- **Tầng**: domain (aggregate, value object, interface repository) không phụ thuộc gì; application điều phối; adapter (REST, JPA, Kafka) cài đặt interface của domain.
- **Domain event** tên thì quá khứ (`BookingConfirmed`); context khác nghe sự kiện thay vì gọi thẳng.
- ArchUnit kiểm: domain không import Spring hay JPA; context A không import package nội bộ của context B; không có vòng phụ thuộc giữa các context.
- Tìm ranh giới context bằng Event Storming: dán các sự kiện nghiệp vụ lên tường, nhóm theo nơi từ ngữ đổi nghĩa.
::::

## 4. Làm việc với AI

**Giao cho AI:** khung package theo context, value object từ primitive type, rule ArchUnit cho ranh giới, test invariant của aggregate.

**Tự kiểm trong code AI viết:**

- [ ] Package cấp cao là context, không phải `controller`/`service`.
- [ ] Invariant nằm trong aggregate, không rải trong application service.
- [ ] Aggregate tham chiếu aggregate khác bằng ID, không bằng object.
- [ ] Một transaction sửa một aggregate; cần nhiều thì dùng domain event.
- [ ] Domain không import Spring, JPA hay class của context khác (ArchUnit kiểm).

## 5. Bài tập

### Bài 1: Duyệt aggregate `Flight`

AI thiết kế `Flight` là aggregate root chứa `List<Seat>` (180 ghế) và method `book(seatNo, passenger)`, ghi "đúng DDD: mọi thay đổi đi qua root". Vào giờ mở bán, 300 người cùng đặt một chuyến. Chuyện gì xảy ra? Đề xuất thiết kế khác.

::::deep[Lời giải Bài 1]
- Mỗi lượt đặt nạp cả 180 ghế, sửa một ghế, lưu cả aggregate với một version: 300 người tranh **một** khoá (hoặc một version), hầu hết thất bại với optimistic lock hay xếp hàng với pessimistic lock.
- Aggregate nên **nhỏ**, ôm đúng invariant phải nhất quán tức thì. "Một ghế một người" là invariant của từng ghế, không của cả chuyến.
- Thiết kế khác: `Booking` là aggregate, ghế là một dòng `seat_availability` giữ bằng UPDATE có điều kiện; `Flight` chỉ chứa lịch bay, sức chứa. Invariant "không bán quá sức chứa" giữ bằng bộ đếm có điều kiện, không bằng nạp cả danh sách ghế.
::::

### Bài 2: Chọn model cho ba bộ phận

Bán vé, khai thác chuyến bay và kế toán đều cần "booking". AI đề xuất (A) một entity `Booking` dùng chung, thêm field theo nhu cầu; (B) ba model `Booking`, `SeatHold`, `Receivable` ở ba context, nối bằng `bookingId` và sự kiện. Chọn, nêu lý do và khi nào lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **B**. Mỗi bộ phận hiểu "booking" khác nhau; một model chung thành God class mà mọi team sửa, mọi thay đổi có thể làm hỏng bộ phận khác. Với B, kế toán nghe `BookingConfirmed` để tạo `Receivable`, không đụng code bán vé.

Chọn A khi hệ thống nhỏ, một team, nghiệp vụ chưa tách: ba model và sự kiện là chi phí chưa đáng. Tách khi bắt đầu thấy field null tuỳ người dùng và PR của team này làm hỏng luồng của team kia.
::::

## Tóm tắt

- Package cấp cao theo context, tầng bên trong; class nội bộ package-private.
- Bounded context: một từ một nghĩa, mỗi context một model.
- Entity có ID; value object immutable, kiểm tra khi tạo.
- Aggregate nhỏ, sửa qua root, một transaction một aggregate, tham chiếu bằng ID.
- Luật ở domain; application service chỉ điều phối.

Đọc thêm: [Layered, hexagonal, onion, clean](/posts/kien-truc-layered-hexagonal-clean).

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
