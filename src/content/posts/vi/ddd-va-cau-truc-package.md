---
title: "DDD và cấu trúc package: bounded context, aggregate và khung codebase đặt vé máy bay"
description: "Class Booking có 60 field, nửa null tuỳ ai đang dùng, team kế toán sửa là luồng giữ ghế hỏng. Chia lại codebase đặt vé theo nghiệp vụ, cho mỗi bộ phận một model, và đặt luật giữ ghế vào đúng object của nó."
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
Chia package theo nghiệp vụ trước, còn các tầng kỹ thuật để bên trong. Mỗi vùng nghiệp vụ có model riêng cho từ ngữ của mình và nối với vùng khác bằng ID hoặc sự kiện. Luật nằm trong object giữ dữ liệu, và object đó chỉ nên to vừa đủ để luật luôn đúng.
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

Codebase đặt vé máy bay chia thành bốn package: `controller`, `service`, `repository`, `entity`. Trong `entity` có class `Booking` với 60 field. Bên bán vé dùng phần hành khách và giá, bên khai thác chuyến bay dùng phần giữ ghế, kế toán dùng khoản phải thu. Mở một booking bất kỳ ra thì chừng nửa số field là null.

Thêm mã giảm giá phải chạm 5 package. Rồi một PR của kế toán, chẳng liên quan gì tới ghế, làm hỏng luồng giữ ghế.

## Ba bộ phận, ba nghĩa của chữ booking

Ngồi nghe họ nói chuyện là thấy. Với người bán vé, "booking này có ba khách". Với người khai thác, "booking này giữ ghế 12A tới 10 giờ". Với kế toán, "booking này chưa thu tiền". Một class không thể vừa lòng cả ba, nên nó phình ra tới 60 field.

DDD (Domain-Driven Design) gọi vùng mà mỗi từ chỉ có một nghĩa là bounded context. Mỗi vùng có model của nó: `Booking`, `SeatHold`, `Receivable`, nối với nhau bằng `bookingId`. Vùng này cần biết chuyện bên kia thì gọi interface công khai của họ, hoặc nghe sự kiện như `BookingConfirmed`. Phía nhận có một lớp mỏng dịch dữ liệu sang kiểu của mình, gọi là anti-corruption layer, để bên kia đổi model thì chỉ lớp đó phải sửa.

Chưa biết cắt ở đâu thì mời các bên vào một phòng, dán từng sự kiện nghiệp vụ lên tường theo thứ tự thời gian. Buổi đó gọi là event storming. Chỗ nào hai người dùng chung một từ mà cãi nhau về nghĩa, thường đó là đường cắt.

## Mở thư mục ra thấy nghiệp vụ

```text
flightbooking/
  booking/          bán vé
    domain/         Booking, Ticket, Money, BookingRepository (interface)
    application/    BookingService: nạp, gọi domain, lưu
    adapter/        REST, JPA, Kafka
  flight/           khai thác chuyến bay: SeatHold
  accounting/       kế toán: Receivable
```

Mã giảm giá giờ nằm gọn trong `booking/`, và PR của kế toán khó mà chạm tới ghế. Class nào chỉ dùng trong package của nó thì bỏ chữ `public`. Có điều Java coi `booking.domain` và `booking.application` là hai package khác nhau, nên class dùng qua lại giữa chúng vẫn phải `public`, và về lý thuyết `accounting` import được. Chỗ hở đó để ArchUnit canh trong CI: `domain` không import Spring hay JPA, context này không import phần bên trong của context kia.

App vài màn hình CRUD thì chia theo tầng vẫn ổn, khoan dựng cả bộ này.

## Luật giữ ghế ở trong Booking

Nghiệp vụ nói "giữ ghế 10 phút rồi hết hạn". Code nên đọc lên gần giống vậy:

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

Không có `setStatus()`. Muốn xác nhận thì gọi `confirm`, và nó tự xem còn hạn không, dù ai gọi. `BookingService` ở ngoài chỉ nạp, gọi, lưu; thấy ở đó một câu `if` về luật thì chuyển nó vào trong. Luật cần nhiều object cùng lúc, như cách tính giá vé, thì để trong một class riêng là `FarePolicy`.

`Booking` có ID và có vòng đời, DDD gọi là entity. `SeatNo` hay `Money` chỉ có giá trị, hai cái bằng nhau là thay được cho nhau, gọi là value object và viết bằng `record` rất hợp.

`Booking` cùng các `Ticket` bên trong làm thành một aggregate: muốn sửa gì cũng đi qua `Booking`, và một transaction chỉ sửa một aggregate. Để ý field `flight` chỉ giữ ID của chuyến bay. Kéo cả object `Flight` vào thì tiện lúc viết, tới giờ mở bán mới thấy giá phải trả, như ở bài tập đầu tiên.

Chuyện tầng nào được import tầng nào, [phần 1](https://steelreed.com/posts/kien-truc-layered-hexagonal-clean/) nói kỹ hơn.

## Bài tập

### Bài 1: Duyệt aggregate `Flight`

AI thiết kế `Flight` làm aggregate root, chứa `List<Seat>` (180 ghế) và method `book(seatNo, passenger)`, kèm câu "đúng DDD: mọi thay đổi đi qua root". Giờ mở bán, 300 người cùng đặt một chuyến. Chuyện gì xảy ra, và bạn thiết kế lại thế nào?

::::deep[Lời giải Bài 1]
Mỗi lượt đặt nạp cả 180 ghế, sửa một ghế, rồi lưu cả aggregate dưới một version. 300 người tranh nhau một khoá: dùng optimistic lock thì hầu hết thất bại, dùng pessimistic lock thì xếp hàng.

Aggregate chỉ cần ôm đúng phần phải luôn nhất quán ngay lập tức. "Một ghế một người" là luật của từng ghế, không liên quan tới 179 ghế còn lại.

Thiết kế khác: `Booking` là aggregate. Mỗi ghế là một dòng trong bảng `seat_availability`, giữ bằng câu UPDATE có điều kiện. `Flight` chỉ còn lịch bay và sức chứa. Luật "không bán quá sức chứa" giữ bằng một bộ đếm có điều kiện, khỏi nạp danh sách ghế.
::::

### Bài 2: Chọn model cho ba bộ phận

Bán vé, khai thác chuyến bay và kế toán đều cần "booking". AI đưa hai phương án: (A) một entity `Booking` dùng chung, cần gì thêm field nấy; (B) ba model `Booking`, `SeatHold`, `Receivable` ở ba context, nối bằng `bookingId` và sự kiện. Bạn chọn cái nào, và khi nào thì đổi ý?

::::deep[Lời giải Bài 2]
Chọn B. Mỗi bộ phận hiểu "booking" một kiểu, nên model chung sẽ thành class mà team nào cũng sửa và ai sửa cũng có thể làm hỏng việc của người khác. Với B, kế toán nghe `BookingConfirmed` để tạo `Receivable`, không đụng tới code bán vé.

Chọn A khi hệ thống còn nhỏ, một team, nghiệp vụ chưa tách nhau: ba model cộng sự kiện lúc đó tốn hơn là được. Khi bắt đầu thấy field null tuỳ người dùng, và PR của team này làm hỏng luồng của team kia, thì tách.
::::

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
