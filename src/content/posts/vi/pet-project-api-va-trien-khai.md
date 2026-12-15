---
title: "Ví dụ đặt phòng khách sạn: API, chống overbooking và kế hoạch triển khai Spring Boot"
description: "Danh sách API, chống overbooking bằng update có điều kiện, idempotency key, cấu trúc package, controller, service, truy vấn tìm kiếm, các mốc triển khai và chiến lược test với Testcontainers."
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
```mermaid
flowchart LR
  R["POST /bookings<br/>+ Idempotency-Key"] --> U["UPDATE room_inventory<br/>WHERE total - booked >= qty"]
  U -->|"số dòng = số đêm"| OK["201 + Location"]
  U -->|"thiếu đêm"| RB["rollback, 409"]
  R -.->|"gửi lại"| UQ["UNIQUE (user_id, key):<br/>trả booking cũ"]
```

- Tìm: `GET` + query param; đặt: `POST /bookings` + `Idempotency-Key` → 201 + `Location`, hết phòng 409.
- Chống overbooking bằng **một UPDATE có điều kiện** `total - booked >= qty`; số dòng ≠ số đêm thì rollback.
- Chốt chặn idempotency thật là `UNIQUE (user_id, idempotency_key)`, không phải câu `findBy...` đầu method.
- Package theo tính năng, trong chia layer controller → service → repository; khoá bằng ArchUnit.
- Test trên MySQL thật (Testcontainers): 20 thread tranh 1 phòng → đúng 1 thành công.

**Đọc tiếp nếu:** pet project của bạn có chức năng đặt chỗ và chưa có test đồng thời nào.
:::

::::sheet
### Hai API quan trọng nhất
Tìm kiếm là **`GET` với query param** (chỉ đọc, cache được, chia sẻ link được). Đặt phòng là **`POST /bookings`** kèm header `Idempotency-Key`.

| API | Thành công | Lỗi chính |
| --- | --- | --- |
| `GET /api/v1/hotels?city=&sleeps=…` | 200 | 400 |
| `GET /api/v1/hotels/{hotelId}` | 200 | 404 |
| `POST /api/v1/bookings` | 201 + `Location` | 409 hết phòng |

### Chống overbooking
Check-then-act (đọc "còn phòng" rồi mới ghi) để hai request cùng lọt. Gộp kiểm tra và trừ vào **một câu UPDATE có điều kiện** cho mọi đêm.

```sql
UPDATE room_inventory
SET    booked_rooms = booked_rooms + :qty
WHERE  room_type_id = :roomTypeId
  AND  stay_date >= :checkin
  AND  stay_date <  :checkout
  AND  total_rooms - booked_rooms >= :qty;
-- số dòng == số đêm, sai thì rollback
```

### Luồng đặt phòng
Mọi bước nằm trong một `@Transactional`; ném `RuntimeException` là rollback cả các đêm đã trừ. Chốt chặn idempotency thật là **`UNIQUE (user_id, idempotency_key)`**.

```mermaid
flowchart TD
  A["POST /bookings + Idempotency-Key"] --> B{"Key đã có booking?"}
  B -->|"Có"| C["Trả booking cũ"]
  B -->|"Chưa"| D["UPDATE có điều kiện"]
  D --> E{"Số dòng == số đêm?"}
  E -->|"Không"| F["Rollback, 409"]
  E -->|"Đúng"| G["Lưu PENDING 15 phút, 201"]
```

### Cấu trúc package
**Package theo tính năng** (`hotel`, `inventory`, `booking`), bên trong chia layer. Thay đổi về booking chỉ chạm thư mục `booking`.

- Controller → service → repository, không đi ngược, không nhảy cóc.
- Entity không ra khỏi service; controller trả DTO.
- Khoá quy tắc bằng test kiến trúc ArchUnit.
- "Hôm nay" tính theo múi giờ khách sạn, inject `Clock`.

### Test cái gì
Nhiều unit test ở đáy, ít E2E ở đỉnh. Giá trị nhất là **test đồng thời** trên MySQL thật qua Testcontainers.

| Loại | Ví dụ |
| --- | --- |
| Unit | Tính giá nhiều đêm, coupon |
| `@WebMvcTest` | Thiếu `Idempotency-Key` → 400 |
| Concurrency | 20 thread tranh 1 phòng → đúng 1 thắng |

### Ghi nhớ
- Đêm theo nửa mở `[checkin, checkout)`, nhất quán mọi nơi.
- Job trả phòng hết hạn cũng dùng update có điều kiện.
- Tiền là `BigDecimal`, so sánh bằng `compareTo`.
- Danh sách dùng projection DTO để tránh N+1.
### Điểm phỏng vấn
- Hai người đặt phòng cuối? → UPDATE có điều kiện, số dòng bằng số đêm.
- Vì sao test MySQL thật, không H2? → H2 khác cú pháp, CHECK, hành vi khoá.
- Job hết hạn chạy 3 instance? → `WHERE status = 'PENDING'` hoặc ShedLock.
### Lỗi thường gặp
- Tin câu `findBy...` đầu method là đủ chặn request trùng key.
- Dùng `@FutureOrPresent`, "hôm nay" lấy theo timezone của JVM.
- Gọi `this.create(...)` trong cùng class, bỏ qua transaction.
::::

## 1. Vấn đề

Bản đầu của `create` đọc số phòng trống, đủ thì trừ và lưu booking. Test một luồng xanh. Chạy 20 thread cùng đặt phòng cuối cùng: 3 booking thành công. App mobile gửi lại request khi mạng chập: thêm booking thứ tư.

## 2. Ý chính

Như quầy vé: chỉ xé vé khi ghế còn trống **ngay lúc xé**, không phải lúc khách hỏi "còn ghế không". Đọc rồi mới ghi (**check-then-act**) để hở một khoảng cho request khác chen vào.

Gộp "kiểm tra" và "trừ" vào **một câu UPDATE có điều kiện** trên mọi đêm. InnoDB `UPDATE` đọc bản mới nhất và giữ khoá ghi tới commit, nên request thứ hai chờ rồi không cập nhật được dòng nào. Thành công **khi và chỉ khi số dòng bị ảnh hưởng bằng số đêm**; thiếu thì ném `RuntimeException` để rollback cả các đêm đã trừ.

| Cách chống overbooking | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Update có điều kiện** | mặc định: một câu SQL, không đọc trước | điều kiện quá phức tạp để viết trong SQL |
| `SELECT ... FOR UPDATE` | kiểm tra nhiều bước trong Java | khoá nhiều dòng không cùng thứ tự: deadlock |
| Khoá lạc quan (`version`) | contention thấp | phòng hot, ngày lễ: retry liên tục |
| Giữ chỗ trên Redis có TTL | tải rất cao (flash sale) | pet project: thêm hệ thống, hai nguồn sự thật |

### 2.1 API và cấu trúc code

- **Tìm** là `GET /api/v1/hotels?city=&sleeps=&checkin=&checkout=`: chỉ đọc, cache được, chia sẻ link được. Lỗi dạng **Problem Details** (RFC 9457).
- **Đặt** là `POST /api/v1/bookings` kèm header `Idempotency-Key`: 201 + `Location`, hết phòng 409, coupon không hợp lệ 422.
- **Package theo tính năng** (`hotel`, `inventory`, `booking`), bên trong `api → application → infra`: không đi ngược, không nhảy cóc; entity không ra khỏi service. Khoá quy tắc bằng **ArchUnit**.
- **Số đêm** theo nửa mở `[checkin, checkout)`, nhất quán giữa tồn kho, số đêm và giá. "Hôm nay" theo múi giờ khách sạn: inject `Clock`, không dùng `@FutureOrPresent` với JVM chạy UTC.

## 3. Trong Java

```java
public interface RoomInventoryRepository extends JpaRepository<RoomInventory, RoomInventoryId> {
    @Modifying
    @Query(value = """
        UPDATE room_inventory SET booked_rooms = booked_rooms + :qty
        WHERE room_type_id = :roomTypeId AND stay_date >= :checkin AND stay_date < :checkout
          AND total_rooms - booked_rooms >= :qty""", nativeQuery = true)
    int reserve(long roomTypeId, LocalDate checkin, LocalDate checkout, int qty);
}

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

Hai request cùng key đến đồng thời đều không thấy booking cũ qua `findBy...`; request thứ hai vi phạm `UNIQUE`, bắt `DataIntegrityViolationException` ở **ngoài** `create` (transaction đó đã bị đánh dấu rollback-only, nhờ vậy số đêm vừa trừ cũng được trả lại) rồi đọc booking đã có trong transaction mới. Tiền là `BigDecimal`, so bằng `compareTo` (`2.0` không `equals` `2.00`).

::::deep[Chiến lược test]
- **Unit**: `PricingService` (giá theo đêm, phí, coupon, làm tròn), quy tắc trạng thái booking.
- **Integration trên MySQL thật** (Testcontainers): H2 không giống MySQL về khoá và `CHECK`. Test chính: khoá còn 1 phòng, 20 thread đặt cùng lúc qua `CountDownLatch`, kỳ vọng đúng 1 thành công, 19 nhận `RoomUnavailableException`, `booked_rooms` = `total_rooms`.
- **Idempotency**: hai request cùng key song song, kỳ vọng một booking.
- **API**: MockMvc kiểm 201 + `Location`, 409 dạng `application/problem+json`, 400 khi `checkout <= checkin`.
- **Kiến trúc**: ArchUnit test controller không gọi repository, `domain` không phụ thuộc `api`.
- Các mốc M0 (skeleton, CI) tới M6 (load test p95 < 300 ms ở 50 req/s): mốc nào cũng có định nghĩa "xong" đo được.
::::

## 4. Làm việc với AI

**Giao cho AI:** controller, DTO có Bean Validation, mapper, test MockMvc, cấu hình Testcontainers.

**Tự kiểm:**

- [ ] Không có check-then-act trên tồn kho; số dòng bị đổi được so với số đêm.
- [ ] Có `UNIQUE (user_id, idempotency_key)` và xử lý `DataIntegrityViolationException`.
- [ ] Ngoại lệ nghiệp vụ là unchecked; `create` được gọi qua proxy.
- [ ] Test đồng thời chạy trên MySQL thật, không H2.
- [ ] "Hôm nay" lấy từ `Clock` theo múi giờ khách sạn.

## 5. Bài tập

### Bài 1: Duyệt `create` "đã chống overbooking"

AI viết: `if (inventoryRepo.available(roomTypeId, checkin, checkout) >= qty) { inventoryRepo.decrement(...); bookings.save(...); }` trong `@Transactional`, kèm test một luồng xanh. Tìm lỗi, nêu test chứng minh, sửa.

::::deep[Lời giải Bài 1]
- Check-then-act: hai request cùng đọc "còn 1", cùng trừ. `@Transactional` ở isolation mặc định không chặn (đọc thường là snapshot).
- Test: Testcontainers MySQL, phòng còn 1, 20 thread qua `CountDownLatch`; đếm booking: > 1.
- Sửa: một `UPDATE ... WHERE total_rooms - booked_rooms >= :qty` trên mọi đêm, so số dòng với số đêm, thiếu thì ném `RuntimeException`. Giữ `CHECK (booked_rooms BETWEEN 0 AND total_rooms)` làm lưới cuối.
::::

### Bài 2: Mở rộng yêu cầu: huỷ phòng

Product muốn "huỷ miễn phí nếu còn hơn 24 giờ trước check-in". Viết BDD và chỉ ra những gì phải đổi.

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

Phải đổi: thêm chuyển `CONFIRMED/PENDING → CANCELLED`; câu trả phòng có điều kiện `WHERE status IN ('PENDING','CONFIRMED')` để chỉ trả một lần; "24 giờ trước check-in" tính theo múi giờ khách sạn, nên cần cột `time_zone` cho hotel. Yêu cầu nhỏ kéo theo đổi schema: nên phát hiện ở bước spec.
::::

## Tóm tắt

- Check-then-act gây overbooking; một UPDATE có điều kiện thì không.
- So số dòng bị đổi với số đêm; `RuntimeException` rollback các đêm đã trừ.
- Chốt chặn idempotency là `UNIQUE`, không phải `findBy`.
- Package theo tính năng, ba layer, khoá bằng ArchUnit.
- Test trên MySQL thật: 20 thread tranh 1 phòng, đúng 1 thắng.

Đọc tiếp: [Phần 3: Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2).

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
