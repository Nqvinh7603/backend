---
title: "Ví dụ đặt phòng khách sạn: API, chống overbooking và kế hoạch triển khai Spring Boot"
description: "20 luồng tranh một phòng cuối cùng và 3 người đặt được. Bài này sửa bằng một câu UPDATE có điều kiện, xử lý việc app gửi lại request, rồi viết test nhiều luồng để biết chắc là đã hết."
date: 2026-11-17
area: system-design
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [overbooking, idempotency-key, conditional-update, testcontainers, archunit, n-plus-1]
coverIcon: "springboot"
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · **2. API và chống overbooking** · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · [4. Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep) · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

:::summary
Đọc số phòng rồi mới trừ là để hở một khe cho người khác chen vào, nên gộp cả hai vào một câu `UPDATE` có điều kiện và so số dòng bị đổi với số đêm. Request gửi lại được chặn bằng khoá duy nhất trong database, rồi trả về đơn đã có. Cả hai chỉ đáng tin khi có test nhiều luồng chạy trên đúng loại database của production.
:::

::::sheet
### API tìm phòng và API đặt phòng
Tìm phòng dùng `GET` với điều kiện trên URL, nên chia sẻ link được. Đặt phòng dùng `POST /bookings` kèm header `Idempotency-Key`.

| API | Thành công | Lỗi chính |
| --- | --- | --- |
| `GET /api/v1/hotels?city=&sleeps=…` | 200 | 400 |
| `GET /api/v1/hotels/{hotelId}` | 200 | 404 |
| `POST /api/v1/bookings` | 201 + `Location` | 409 hết phòng |

### Chống overbooking bằng UPDATE có điều kiện
Nếu đọc số phòng rồi mới ghi, hai request có thể cùng thấy còn phòng. Một câu **UPDATE có điều kiện** vừa kiểm tra vừa trừ phòng nên tránh được lỗi này.

```sql
UPDATE room_inventory
SET    booked_rooms = booked_rooms + :qty
WHERE  room_type_id = :roomTypeId
  AND  stay_date >= :checkin
  AND  stay_date <  :checkout
  AND  total_rooms - booked_rooms >= :qty;
-- số dòng == số đêm, sai thì rollback
```

### Luồng đặt phòng với Idempotency-Key
Trừ phòng và lưu đơn nằm chung một `@Transactional`, nên có lỗi thì các đêm đã trừ được trả lại. Khoá `UNIQUE (user_id, idempotency_key)` chặn đơn gửi trùng.

```mermaid
flowchart TD
  A["POST /bookings + Idempotency-Key"] --> B{"Key đã có booking?"}
  B -->|"Có"| C["Trả booking cũ"]
  B -->|"Chưa"| D["UPDATE có điều kiện"]
  D --> E{"Số dòng == số đêm?"}
  E -->|"Không"| F["Rollback, 409"]
  E -->|"Đúng"| G["Lưu PENDING 15 phút, 201"]
```

### Chia package theo tính năng
Mỗi tính năng `hotel`, `inventory`, `booking` có package riêng gồm controller, service, repository. Sửa việc đặt phòng thì chỉ mở `booking`.

- Controller gọi service, service gọi repository, không gọi tắt.
- Entity không ra khỏi service, controller trả DTO.
- Test ArchUnit tự kiểm các quy tắc này.
- Truyền `Clock` vào, tính "hôm nay" theo múi giờ khách sạn.

### Unit test, @WebMvcTest và test đồng thời
Viết nhiều unit test và ít test E2E. Test đáng viết nhất là **test đồng thời** trên MySQL thật, chạy bằng **Testcontainers**.

| Loại | Ví dụ |
| --- | --- |
| Unit | Tính giá nhiều đêm, coupon |
| `@WebMvcTest` | Thiếu `Idempotency-Key` → 400 |
| Concurrency | 20 luồng đặt 1 phòng → đúng 1 đơn thành công |

### Ghi nhớ
- Tính đêm theo `[checkin, checkout)`, không gồm ngày trả phòng.
- Job dọn đơn quá hạn cũng dùng UPDATE có điều kiện.
- Tiền dùng `BigDecimal`, so sánh bằng `compareTo`.
- API danh sách đọc thẳng ra DTO để tránh N+1.
### Điểm phỏng vấn
- Hai người cùng đặt phòng cuối thì sao? → UPDATE có điều kiện chỉ cho một người trừ được phòng.
- Vì sao test trên MySQL thật, không dùng H2? → H2 khoá dòng khác MySQL.
- Job dọn đơn chạy trên 3 instance được không? → Được, nhờ `WHERE status = 'PENDING'`.
### Lỗi thường gặp
- Chỉ dùng `findBy...` để chặn trùng key mà thiếu `UNIQUE`.
- Dùng `@FutureOrPresent` nên "hôm nay" tính theo múi giờ của JVM.
- Gọi `this.create(...)` trong cùng class nên không có transaction.
::::

Bản đầu của hàm đặt phòng viết rất tự nhiên: đọc số phòng trống, còn đủ thì trừ đi và lưu đơn. Test một luồng xanh. Bạn viết thêm một test cho 20 luồng cùng đặt căn phòng cuối, và có 3 đơn thành công.

`@Transactional` không chặn được lỗi này, vì hàm vốn đã có annotation đó. Transaction giữ cho mọi thứ cùng lưu hoặc cùng bỏ, nó không ngăn hai người cùng đọc thấy "còn 1".

## Chống overbooking bằng UPDATE có điều kiện

Lỗi xảy ra vì giữa lúc đọc và lúc ghi, luồng khác kịp đọc cùng số phòng cũ. Nếu database vừa kiểm tra vừa trừ trong một câu thì không còn khoảng hở đó:

```java
public interface RoomInventoryRepository extends JpaRepository<RoomInventory, RoomInventoryId> {
    @Modifying
    @Query(value = """
        UPDATE room_inventory SET booked_rooms = booked_rooms + :qty
        WHERE room_type_id = :roomTypeId AND stay_date >= :checkin AND stay_date < :checkout
          AND total_rooms - booked_rooms >= :qty""", nativeQuery = true)
    int reserve(long roomTypeId, LocalDate checkin, LocalDate checkout, int qty);
}
```

Bảng `room_inventory` từ [phần 1](https://steelreed.com/posts/pet-project-thuc-hanh/) có một dòng cho mỗi đêm. Khách ở ba đêm thì câu này phải đổi được ba dòng. Người tới sau chờ khoá dòng của người tới trước, và khi được chạy thì MySQL kiểm điều kiện trên số liệu mới nhất, thấy hết phòng, nên không đổi dòng nào.

Đổi được ít hơn số đêm nghĩa là có đêm đã kín. Lúc đó ném một `RuntimeException`, những đêm vừa trừ cũng được trả lại. Để ý `stay_date < :checkout`: khách trả phòng ngày 5 thì không chiếm đêm mùng 5. Viết nhầm thành `<=` là lệch một đêm ở mọi đơn.

Khoá trước bằng `SELECT … FOR UPDATE` cũng đúng, và cần tới khi phải kiểm tra nhiều bước bằng Java. Mình để nó làm lựa chọn thứ hai, vì khoá bị giữ lâu hơn. Khoá lạc quan với cột `version` thì hợp chỗ ít tranh chấp. Phòng ngày lễ có nhiều người đặt cùng lúc thì phần lớn sẽ phải thử lại.

## Dùng Idempotency-Key để chống đặt phòng trùng

Khách bấm đặt trên điện thoại, mạng chập chờn, app không nhận được câu trả lời nên gửi lại. Server thấy hai yêu cầu hợp lệ và tạo hai đơn. Muốn nhận ra yêu cầu gửi lại, app phải gửi kèm một mã sinh ra lúc khách bấm, để trong header `Idempotency-Key`, và gửi lại thì giữ nguyên mã cũ. Database giữ khoá duy nhất trên cặp người dùng và mã đó.

```java
@Transactional
public BookingResponse create(long userId, String idemKey, CreateBookingRequest req) {
    int nights = (int) ChronoUnit.DAYS.between(req.checkin(), req.checkout());
    int updated = inventory.reserve(req.roomTypeId(), req.checkin(), req.checkout(), req.quantity());
    if (updated != nights) throw new RoomUnavailableException(req.roomTypeId());  // rollback mọi đêm
    PriceBreakdown price = pricing.calculate(inventory.pricesFor(req), req.quantity());
    Booking booking = Booking.pending(userId, req, nights, price, idemKey,
            Instant.now(clock).plus(Duration.ofMinutes(15)));
    return BookingResponse.from(bookings.saveAndFlush(booking));  // UNIQUE (user_id, idempotency_key)
}
```

Lần thứ hai vi phạm `UNIQUE`, cả transaction bị bỏ, số phòng vừa trừ cũng được trả lại. Bắt lỗi đó ở bên ngoài `create`, đọc đơn đã có rồi trả về cho app. Bắt ở bên trong thì không được, vì transaction ấy đã hỏng. Chỗ gọi phải nằm ở một bean khác, nếu không `@Transactional` sẽ [không chạy](https://steelreed.com/posts/phong-van-bi-hoi-transactional-khong-chay/). Đoạn này còn một lỗi nữa, bạn sẽ tìm nó ở Bài 1.

Đơn mới ở trạng thái chờ và giữ phòng 15 phút. Một job dọn những đơn quá hạn, cũng bằng câu lệnh có điều kiện `WHERE status = 'PENDING'`, để khách vừa trả tiền xong thì job không huỷ mất.

## Thiết kế API đặt phòng, mã lỗi 409 và múi giờ

Tìm phòng là `GET /api/v1/hotels` với điều kiện nằm trên URL, nên khách chép link gửi cho người khác được. Đặt phòng là `POST /api/v1/bookings`, thành công trả 201 kèm địa chỉ của đơn mới, hết phòng trả 409. Nên phân biệt 409 với 400: 400 nghĩa là request sai định dạng hoặc thiếu dữ liệu, còn 409 nghĩa là request đúng nhưng phòng đã hết. Nhờ vậy app hiện được hai thông báo khác nhau.

Ngày "hôm nay" cũng dễ bị tính sai. Server chạy giờ UTC, khách sạn ở Hà Nội, lúc 6 giờ sáng thì server vẫn nghĩ là hôm qua. Truyền `Clock` vào và tính theo múi giờ của khách sạn.

## Test đồng thời 20 luồng với Testcontainers và MySQL

Test đáng viết nhất của dự án này: còn đúng 1 phòng, 20 luồng cùng chờ ở một `CountDownLatch` rồi cùng chạy. Mong đợi 1 đơn thành công, 19 lần `RoomUnavailableException`, và `booked_rooms` bằng `total_rooms`. Chạy test này trên bản cũ trước để thấy nó đỏ, nếu không bạn chưa biết nó có bắt được lỗi không.

Dùng Testcontainers để chạy đúng MySQL. H2 khoá dòng theo cách khác, nên test xanh trên H2 chưa chứng minh được code đúng trên MySQL. Kể được test này lúc phỏng vấn, kèm con số 3 đơn trước khi sửa, thuyết phục hơn nhiều so với câu "em có xử lý đồng thời".

## Chia package theo tính năng và thứ tự triển khai

Code chia theo tính năng: `hotel`, `inventory`, `booking`, mỗi thư mục có controller, service, repository của nó. Sửa chuyện đặt phòng thì chỉ mở một thư mục. Nên làm theo từng mốc, mỗi mốc đều chạy được: bộ khung có CI, tìm phòng, đặt phòng kèm test nhiều luồng, rồi mới đo tải xem có đạt 300 ms ở 50 request mỗi giây không.

## Bài tập

### Bài 1: Gửi lại cùng Idempotency-Key bị trả 409

Hàm bọc ngoài `create` do AI viết như sau. Khách đặt được căn phòng cuối cùng, mạng chập chờn, app gửi lại với cùng mã, và nhận 409 hết phòng. Vì sao, và sửa thế nào?

```java
public BookingResponse book(long userId, String idemKey, CreateBookingRequest req) {
    try {
        return bookingService.create(userId, idemKey, req);
    } catch (DataIntegrityViolationException e) {
        return bookings.findByUserIdAndIdempotencyKey(userId, idemKey)
                .map(BookingResponse::from).orElseThrow(() -> e);
    }
}
```

::::deep[Lời giải Bài 1]
Lần gửi lại chạy `reserve` trước. Phòng cuối đã bị chính khách này lấy, nên `reserve` đổi 0 dòng và ném `RoomUnavailableException`. Code chưa kịp tới lúc chèn đơn, nên khoá `UNIQUE` không được kiểm tới.

Tìm đơn theo mã trước khi đặt, và khi gặp một trong hai lỗi thì tìm lại lần nữa:

```java
public BookingResponse book(long userId, String idemKey, CreateBookingRequest req) {
    var existing = bookings.findByUserIdAndIdempotencyKey(userId, idemKey);
    if (existing.isPresent()) return BookingResponse.from(existing.get());
    try {
        return bookingService.create(userId, idemKey, req);
    } catch (DataIntegrityViolationException | RoomUnavailableException e) {
        return bookings.findByUserIdAndIdempotencyKey(userId, idemKey)
                .map(BookingResponse::from).orElseThrow(() -> e);
    }
}
```

Câu tìm đầu tiên lo cho lần gửi lại tới sau. Câu tìm trong `catch` lo cho hai request tới cùng lúc, khi cả hai đều chưa thấy đơn nào. Test: còn 1 phòng, gửi hai lần cùng mã, một lần nối tiếp và một lần song song, lần nào cũng phải nhận về cùng một đơn.
::::

### Bài 2: Thêm API huỷ đặt phòng

Sản phẩm muốn "huỷ miễn phí nếu còn hơn 24 giờ trước giờ nhận phòng". Viết các kịch bản, rồi chỉ ra những gì phải đổi.

::::deep[Lời giải Bài 2]
```gherkin
Scenario: Huỷ miễn phí
  Given booking CONFIRMED với check-in sau 3 ngày
  When chủ booking gọi POST /api/v1/bookings/1001/cancel
  Then trạng thái CANCELLED, số phòng mỗi đêm được trả lại
Scenario: Quá hạn
  Given check-in sau 10 giờ
  When huỷ
  Then 422 "cancellation window closed"
Scenario: Huỷ hai lần
  Given booking đã CANCELLED
  When huỷ lại
  Then 200 cùng trạng thái, số phòng không bị cộng lần nữa
```

Đơn cần thêm bước chuyển trạng thái từ chờ hoặc đã xác nhận sang đã huỷ. Trả phòng phải đi kèm điều kiện: đổi trạng thái với `WHERE status IN ('PENDING','CONFIRMED')`, được 1 dòng mới cộng phòng lại. Nếu không, huỷ hai lần là dư ra một phòng không có thật.

Câu "24 giờ trước giờ nhận phòng" tính theo giờ của khách sạn, nên bảng khách sạn cần thêm cột múi giờ. Một dòng yêu cầu mà phải đổi bảng, và viết kịch bản trước là để thấy điều đó sớm.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| overbooking | /ˌoʊvərˈbʊkɪŋ/ | đặt vượt số phòng | "A conditional update prevents overbooking under concurrent requests." |
| race condition | /reɪs kənˈdɪʃn/ | tranh chấp đồng thời | "Check-then-act logic creates a race condition." |
| idempotency key | /ˌaɪdemˈpoʊtənsi kiː/ | khoá chống xử lý trùng | "Clients send an idempotency key so retries don't create duplicate bookings." |
| conditional update | /kənˈdɪʃ.ən.əl ˈʌp.deɪt/ | câu update kèm điều kiện | "A conditional update checks and decrements the inventory in one atomic statement." |
| row lock | /roʊ lɑːk/ | khoá dòng | "InnoDB holds the row lock until the transaction commits, so the second request waits." |
| layered architecture | /ˈleɪərd ˈɑːrkɪtektʃər/ | kiến trúc phân lớp | "We follow a layered architecture and enforce it with ArchUnit." |
| data transfer object (DTO) | /ˈdeɪtə ˈtrænsfɜːr ˈɑːbdʒekt/ | đối tượng truyền dữ liệu | "Controllers only expose DTOs, never JPA entities." |
| test pyramid | /test ˈpɪrəmɪd/ | kim tự tháp test | "Most of our tests sit at the bottom of the test pyramid as fast unit tests." |
| trade-off | /ˈtreɪd ɔːf/ | đánh đổi | "Optimistic locking avoids holding locks, but the trade-off is retries under contention." |
| distributed lock | /dɪˈstrɪb.juː.tɪd lɑːk/ | khoá phân tán | "We use ShedLock as a distributed lock so the expiry job runs on one instance at a time." |
