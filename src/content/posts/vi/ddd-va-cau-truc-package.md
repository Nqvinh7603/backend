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
### Chia package theo tầng hay theo tính năng
Chia theo tầng dễ bắt đầu nhưng buộc hầu hết class phải `public`. Chia theo tính năng thì một thay đổi nghiệp vụ thường chỉ sửa trong một package.

| Cách chia | Được | Mất |
| --- | --- | --- |
| Theo tầng | Đơn giản, hợp CRUD nhỏ | Một thay đổi phải sửa ở mọi tầng |
| Theo tính năng | Ẩn class nội bộ, dễ tách service | Phải chọn đúng ranh giới |
| Tính năng ngoài, tầng trong | Hợp với backend nhiều nghiệp vụ | Cần package cho code dùng chung |

### Bounded context và anti-corruption layer
**Bounded context** là vùng nghiệp vụ mà mỗi từ có đúng một nghĩa. Hai context trao đổi qua API hoặc sự kiện, và bên nhận đổi dữ liệu sang model của mình ở **anti-corruption layer**.

- Bán vé dùng `Booking`, có hành khách và giá
- Khai thác chuyến bay dùng `SeatHold`, lưu ghế đang giữ
- Kế toán dùng `Receivable`, là khoản phải thu
- Ba model liên kết bằng `bookingId` và sự kiện

### Entity và value object
Entity có vòng đời và so sánh bằng ID. Value object chỉ có giá trị, không đổi sau khi tạo, nên viết bằng `record`.

```java
public record Money(BigDecimal amount,
                    Currency currency) {
  public Money {
    if (amount.signum() < 0)
      throw new IllegalArgumentException("negative");
  }
}
```

### Thiết kế aggregate nhỏ
**Aggregate** là cụm object phải luôn đúng luật cùng nhau, và mọi thay đổi đi qua **aggregate root**. Nếu `Flight` chứa cả 180 ghế, hai khách giữ hai ghế khác nhau vẫn tranh một lock.

- Aggregate chỉ chứa dữ liệu mà luật cần
- Tham chiếu aggregate khác bằng ID
- Một transaction chỉ sửa một aggregate
- Dùng method tên nghiệp vụ như `confirm()` thay cho `setStatus()`

### Bốn tầng trong DDD
Domain chứa luật nghiệp vụ và không phụ thuộc tầng nào. Interface repository nằm ở domain, còn phần cài đặt nằm ở infrastructure.

```mermaid
flowchart TD
  UI["User interface: controller"] --> APP["Application: điều phối use case"]
  APP --> DOM["Domain: aggregate, luật"]
  INF["Infrastructure: JPA, gọi API ngoài"] --> DOM
  INF --> APP
```

### Đặt luật nghiệp vụ trong domain
Application service chỉ nạp dữ liệu, gọi domain, lưu và phát sự kiện. Câu `if` kiểm tra luật nghiệp vụ phải nằm ở domain.

| Thành phần | Giữ gì | Ví dụ |
| --- | --- | --- |
| Aggregate | Luật của chính nó | `Booking.confirm()` |
| Domain service | Luật cần nhiều object | `FarePolicy` |
| Application service | Transaction, thứ tự các bước | `BookingService` |

### Ghi nhớ
- Chia package theo tính năng trước, theo tầng sau.
- Trong một bounded context, mỗi từ chỉ có một nghĩa.
- Giữ aggregate nhỏ, tham chiếu nhau bằng ID.
- Kiểm tra ranh giới bằng ArchUnit trong CI.
### Điểm phỏng vấn
- Entity khác value object thế nào? → Entity so sánh bằng ID, value object so sánh bằng giá trị.
- Aggregate to có vấn đề gì? → Nhiều request tranh một lock, lần nào cũng nạp cả cụm.
- Hai context gọi nhau thế nào? → Qua API công khai hoặc sự kiện, có anti-corruption layer.
### Lỗi thường gặp
- Mọi bộ phận dùng chung model `Booking`, khiến nó thành God class.
- Hiểu sai sơ đồ bốn tầng nên để domain phụ thuộc infrastructure.
- Giữ ghế xong nhưng lưu booking lỗi, nên ghế bị giữ mà không có booking.
::::

Codebase đặt vé máy bay chia thành bốn package: `controller`, `service`, `repository`, `entity`. Trong `entity` có class `Booking` với 60 field. Bên bán vé dùng phần hành khách và giá, bên khai thác chuyến bay dùng phần giữ ghế, kế toán dùng khoản phải thu. Mở một booking bất kỳ ra thì chừng nửa số field là null.

Thêm mã giảm giá phải sửa ở cả bốn package. Rồi một PR của kế toán, chẳng liên quan gì tới ghế, làm hỏng luồng giữ ghế.

## Bounded context cho mỗi bộ phận một model booking riêng

Ba bộ phận cùng nói "booking" nhưng hiểu theo ba nghĩa. Với người bán vé, "booking này có ba khách". Với người khai thác, "booking này giữ ghế 12A tới 10 giờ". Với kế toán, "booking này chưa thu tiền". Một class phải chứa dữ liệu cho cả ba nghĩa, nên nó tăng dần tới 60 field.

DDD (Domain-Driven Design) gọi vùng mà mỗi từ chỉ có một nghĩa là bounded context. Mỗi vùng có model của nó: `Booking`, `SeatHold`, `Receivable`, nối với nhau bằng `bookingId`. Vùng này cần dữ liệu của vùng kia thì gọi interface công khai của vùng đó, hoặc nghe sự kiện như `BookingConfirmed`. Phía nhận có một lớp mỏng đổi dữ liệu sang kiểu của mình, gọi là anti-corruption layer, để bên kia đổi model thì chỉ lớp đó phải sửa.

Chưa biết đặt ranh giới ở đâu thì mời các bộ phận họp chung, dán từng sự kiện nghiệp vụ lên tường theo thứ tự thời gian. Buổi họp đó gọi là event storming. Chỗ nào hai người dùng chung một từ nhưng hiểu khác nghĩa thì thường đó là ranh giới giữa hai context.

## Chia package theo nghiệp vụ, các tầng nằm bên trong

```text
flightbooking/
  booking/          bán vé
    domain/         Booking, Ticket, Money, BookingRepository (interface)
    application/    BookingService: nạp, gọi domain, lưu
    adapter/        REST, JPA, Kafka
  flight/           khai thác chuyến bay: SeatHold
  accounting/       kế toán: Receivable
```

Mã giảm giá giờ nằm gọn trong `booking/`, và PR của kế toán không phải sửa tới code giữ ghế. Class nào chỉ dùng trong package của nó thì bỏ chữ `public`. Có điều Java coi `booking.domain` và `booking.application` là hai package khác nhau, nên class dùng qua lại giữa chúng vẫn phải `public`, và về lý thuyết `accounting` import được. Trình biên dịch không chặn việc này, nên hãy viết luật bằng ArchUnit và chạy trong CI: `domain` không import Spring hay JPA, context này không import phần bên trong của context kia.

App chỉ có vài màn hình CRUD thì chia theo tầng vẫn ổn, chưa cần tới cấu trúc này.

## Aggregate Booking tự kiểm tra luật giữ ghế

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

Không có `setStatus()`. Muốn xác nhận thì gọi `confirm`, và method này luôn tự kiểm tra còn hạn giữ ghế hay không, dù được gọi từ đâu. `BookingService` ở ngoài chỉ nạp booking, gọi method và lưu lại. Nếu ở đó có câu `if` kiểm tra luật nghiệp vụ thì chuyển nó vào `Booking`. Luật cần nhiều object cùng lúc, như cách tính giá vé, thì để trong một class riêng là `FarePolicy`.

`Booking` có ID và có vòng đời, DDD gọi là entity. `SeatNo` hay `Money` chỉ có giá trị, hai cái bằng nhau là thay được cho nhau, gọi là value object và viết bằng `record` rất hợp.

`Booking` cùng các `Ticket` bên trong làm thành một aggregate: muốn sửa gì cũng đi qua `Booking`, và một transaction chỉ sửa một aggregate. Để ý field `flight` chỉ giữ ID của chuyến bay. Giữ cả object `Flight` thì tiện lúc viết code, nhưng khi nhiều người đặt cùng lúc thì họ tranh nhau một khoá, như ở Bài 1.

Chuyện tầng nào được import tầng nào, [phần 1](https://steelreed.com/posts/kien-truc-layered-hexagonal-clean/) nói kỹ hơn.

## Bài tập

### Bài 1: Thiết kế lại aggregate `Flight` chứa 180 ghế

AI thiết kế `Flight` làm aggregate root, chứa `List<Seat>` (180 ghế) và method `book(seatNo, passenger)`, kèm câu "đúng DDD: mọi thay đổi đi qua root". Giờ mở bán, 300 người cùng đặt một chuyến. Chuyện gì xảy ra, và bạn thiết kế lại thế nào?

::::deep[Lời giải Bài 1]
Mỗi lượt đặt nạp cả 180 ghế, sửa một ghế, rồi lưu cả aggregate dưới một version. 300 người tranh nhau một khoá: dùng optimistic lock thì hầu hết thất bại, dùng pessimistic lock thì xếp hàng.

Aggregate chỉ cần chứa phần dữ liệu phải nhất quán ngay trong một transaction. "Một ghế một người" là luật của từng ghế, không liên quan tới 179 ghế còn lại.

Thiết kế khác: `Booking` là aggregate. Mỗi ghế là một dòng trong bảng `seat_availability`, giữ bằng câu UPDATE có điều kiện. `Flight` chỉ còn lịch bay và sức chứa. Luật "không bán quá sức chứa" giữ bằng một bộ đếm có điều kiện, khỏi nạp danh sách ghế.
::::

### Bài 2: Chọn một model `Booking` chung hay ba model riêng

Bán vé, khai thác chuyến bay và kế toán đều cần "booking". AI đưa hai phương án: (A) một entity `Booking` dùng chung, cần gì thêm field nấy; (B) ba model `Booking`, `SeatHold`, `Receivable` ở ba context, nối bằng `bookingId` và sự kiện. Bạn chọn cái nào, và khi nào thì đổi ý?

::::deep[Lời giải Bài 2]
Chọn B. Mỗi bộ phận hiểu "booking" một kiểu, nên model chung sẽ thành class mà team nào cũng sửa và ai sửa cũng có thể làm hỏng việc của người khác. Với B, kế toán nghe `BookingConfirmed` để tạo `Receivable`, không đụng tới code bán vé.

Chọn A khi hệ thống còn nhỏ, một team, nghiệp vụ chưa tách nhau: lúc đó công sức cho ba model và sự kiện lớn hơn lợi ích. Khi bắt đầu thấy field null tuỳ người dùng, và PR của team này làm hỏng luồng của team kia, thì tách.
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
