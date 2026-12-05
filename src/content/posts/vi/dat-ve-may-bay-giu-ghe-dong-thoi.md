---
title: "Đặt vé máy bay: giữ ghế đúng khi nhiều người cùng đặt"
description: "Case study hãng bay phần 2: vì sao check-then-act gây bán trùng, conditional update cho counter và throughput tối đa của dòng nóng, SKIP LOCKED để tự xếp ghế và cái bẫy báo hết chỗ oan, deadlock khi khách chọn ghế và cách lock theo thứ tự, hết hạn giữ chỗ, code Spring Boot 3 và khác biệt MySQL 8."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [seat-hold, conditional-update, skip-locked, deadlock, hot-row]
---

> Cụm bài **Thiết kế database đặt vé máy bay**: [1. Chuyến bay, ghế và overbooking](/posts/thiet-ke-database-dat-ve-may-bay) · **2. Giữ ghế khi đặt đồng thời** · [3. Booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su)

:::summary
```mermaid
flowchart TD
  Q{"Mô hình chỗ?"} -->|"bộ đếm"| U["UPDATE có điều kiện + đếm dòng"]
  Q -->|"tự xếp ghế"| S["FOR UPDATE SKIP LOCKED"]
  Q -->|"khách chọn ghế"| O["ORDER BY seat_code FOR UPDATE"]
  U -.-> H["Dòng nóng: tối đa ≈ 1/giữ khoá"]
  S -.->|bẫy| RC["Trả thiếu? Đếm lại không khoá"]
```

- Check-then-act bán trùng kể cả trong `@Transactional`; dùng `UPDATE ... WHERE booked + :q <= sell_limit` rồi đếm dòng.
- Dòng nóng: throughput tối đa ≈ 1 / thời gian giữ lock. Giữ 2 ms ≈ 500 lượt/giây, giữ 200 ms chỉ còn 5.
- Tự xếp ghế: `FOR UPDATE SKIP LOCKED`; trả thiếu thì đếm lại không khoá trước khi báo hết chỗ.
- Khách tự chọn ghế: khoá mọi ghế trong một câu `ORDER BY seat_code FOR UPDATE`.
- Ba lớp phòng thủ: ứng dụng, schema, đối soát; Redis chỉ chắn tải.

**Đọc tiếp nếu:** vài trăm người cùng đặt một chuyến, một suất, một phòng trong hệ thống của bạn.
:::

::::sheet
### Vì sao đọc rồi ghi bán trùng
**Check-then-act** (đọc, kiểm tra trong Java, rồi ghi): hai request cùng đọc 175, cùng qua `if`, cùng ghi 176. `@Transactional` không cứu được vì SELECT thường **không khoá**.

- Gộp kiểm tra vào câu ghi, rồi đếm số dòng
- Khoá trước khi đọc: `SELECT ... FOR UPDATE`
- Optimistic lock bằng `version` khi ít tranh chấp

### Counter và dòng nóng
Một **UPDATE có điều kiện** là đủ: 0 dòng là hết chỗ, 1 dòng là đã giữ. Mọi lượt đặt xếp hàng trên một row lock, nên throughput tối đa ≈ **1 / thời gian giữ lock**.

```sql
UPDATE flight_inventory
SET booked = booked + :q
WHERE flight_id = :flightId
  AND fare_class = :fareClass
  AND booked + :q <= sell_limit
RETURNING booked;
-- giữ khoá 2 ms ≈ 500 lượt/giây
-- giữ khoá 200 ms ≈ 5 lượt/giây
```

### Chọn kỹ thuật theo cách chọn ghế
Ghế "nào cũng được" thì bỏ qua ghế đang khoá; khách tự chọn ghế thì **khoá mọi ghế trong một câu, theo thứ tự cố định** để tránh deadlock.

```mermaid
flowchart TD
  A{"Khách chọn ghế thế nào?"} -->|chỉ cần số lượng| B["Bộ đếm: UPDATE có điều kiện"]
  A -->|hệ thống tự xếp| C["FOR UPDATE SKIP LOCKED"]
  A -->|khách chọn ghế cụ thể| D["ORDER BY seat_code FOR UPDATE"]
  B --> E["So số dòng, thiếu thì ROLLBACK"]
  C --> E
  D --> E
```

### Hết hạn giữ chỗ
Ghế `HELD` có `held_until`. Dùng **cả hai**: điều kiện lazy khi giữ ghế để không từ chối oan, job dọn mỗi phút để bảng gọn.

| Cách | Ưu | Nhược |
| --- | --- | --- |
| Job định kỳ | Câu đọc đơn giản | Trễ tới 1 phút |
| Hết hạn lazy khi đọc | Trống đúng giây hết hạn | Dễ quên điều kiện kép |

### Ba lớp phòng thủ
Không lớp nào đủ một mình, vì luôn có batch job hay script sửa tay đi vòng qua service.

| Lớp | Cơ chế |
| --- | --- |
| Ứng dụng | Conditional update, so số dòng |
| Schema | PK `(flight_id, seat_code)`, `CHECK (booked <= sell_limit)` |
| Vận hành | Truy vấn đối soát + cảnh báo |

### Ghi nhớ
- Mặc định dùng conditional update, không SELECT trước.
- Gọi ngoài, gửi email trước transaction hoặc qua outbox.
- Đặt `lock_timeout` để thất bại nhanh.
- Redis chỉ chắn tải, DB có tiếng nói cuối.
### Điểm phỏng vấn
- Chống bán trùng thế nào? → UPDATE có điều kiện trong WHERE, kiểm tra số dòng.
- Khi nào dùng `SKIP LOCKED`? → Khi "ghế nào cũng được", vô nghĩa với ghế cụ thể.
- Tránh deadlock khi chọn nhiều ghế? → Khoá tất cả trong một câu, ORDER BY seat_code.
### Lỗi thường gặp
- `SKIP LOCKED` báo hết chỗ oan khi ghế chỉ đang bị giữ tạm.
- Khoá ghế lần lượt theo thứ tự khách bấm: deadlock.
- Trả ghế hết hạn khi thanh toán đang dở.
::::

## 1. Vấn đề

Chuyến còn 1 ghế hạng phổ thông. Code đọc `booked = 175`, kiểm `175 + 1 <= 176`, rồi ghi `176`. Hai request làm cùng lúc: cả hai qua `if`, cả hai ghi `176`, bán **177** vé mà số liệu ghi 176. Cùng tuần, hai khách chọn cặp ghế 10A, 10B theo thứ tự ngược nhau và một người nhận lỗi 500 `deadlock detected`.

## 2. Ý chính

`@Transactional` không cứu được vì `SELECT` thường không khoá. Gộp kiểm tra vào câu ghi: một `UPDATE` có điều kiện, 0 dòng là hết chỗ, 1 dòng là đã giữ. PostgreSQL ở READ COMMITTED chờ người sửa trước rồi đánh giá lại `WHERE` trên bản mới; InnoDB luôn đọc bản mới nhất khi UPDATE.

Mọi lượt đặt cùng chuyến, cùng hạng xếp hàng trên **một row lock** tới khi commit, nên throughput ≈ `1 / thời gian giữ lock`. Gọi dịch vụ khác, tính giá, gửi email **trước** transaction.

| Kỹ thuật | Dùng khi | Không dùng khi |
| --- | --- | --- |
| UPDATE có điều kiện | mặc định cho counter và ghế chọn sẵn | logic quá phức tạp cho `WHERE` |
| `FOR UPDATE SKIP LOCKED` | tự xếp ghế, hàng đợi công việc | khách cần "đúng ghế này" |
| Khoá trong một câu `ORDER BY` | khách chọn nhiều ghế | một dòng duy nhất |
| Optimistic lock `version` | ít tranh chấp | counter nóng: bão retry |
| Redis chắn trước, DB sau | flash sale chục nghìn lượt/giây | Redis làm nguồn sự thật |

## 3. Trong SQL

```sql
-- Bộ đếm: kiểm tra và ghi trong một câu
UPDATE flight_inventory SET booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass AND booked + :q <= sell_limit
RETURNING booked;                               -- 0 dòng: hết chỗ

-- Khách chọn ghế: khoá mọi ghế theo cùng thứ tự, rồi UPDATE có điều kiện
SELECT seat_code FROM seat_availability
WHERE  flight_id = :flightId AND seat_code = ANY(:seats)
ORDER  BY seat_code FOR UPDATE;
UPDATE seat_availability
SET    status = 'HELD', booking_id = :bookingId, held_until = now() + interval '15 minutes'
WHERE  flight_id = :flightId AND seat_code = ANY(:seats) AND status = 'AVAILABLE';
-- số dòng khác số ghế yêu cầu: ROLLBACK, trả 409 "ghế vừa có người chọn"
```

Lớp schema: primary key `(flight_id, seat_code)`, `CHECK (booked <= sell_limit)`. Lớp vận hành: truy vấn đối soát định kỳ. MySQL 8.4 có `SKIP LOCKED` nhưng không có partial index, và phải tách "chọn rồi UPDATE cùng bảng" thành hai câu.

::::deep[SKIP LOCKED, hết hạn giữ chỗ và retry deadlock]
- **Tự xếp ghế**: CTE `SELECT ... WHERE status = 'AVAILABLE' ORDER BY seat_code LIMIT :n FOR UPDATE SKIP LOCKED`, rồi UPDATE các ghế đã chọn. Trả về ít hơn `n` thì rollback cả transaction: đoàn 2 người không muốn chỉ 1 người có ghế.
- **Bẫy**: `SKIP LOCKED` bỏ qua cả ghế bị khoá bởi transaction chưa biết commit hay rollback. Trả thiếu thì chạy câu đếm không khoá (`AVAILABLE` và `HELD` chưa hết hạn) rồi mới báo hết chỗ.
- **Hết hạn giữ chỗ**: job mỗi phút trả ghế `HELD` có `held_until < now()`, theo lô 1.000 dòng với `SKIP LOCKED` để nhiều pod chia nhau; câu giữ ghế coi ghế quá hạn là trống. Không trả ghế khi thanh toán đang dở.
- **Retry deadlock**: vẫn giữ một lần retry cho SQLSTATE `40P01` (MySQL lỗi 1213), đặt `lock_timeout` vài giây.
::::

## 4. Làm việc với AI

**Giao cho AI:** test đồng thời 32 client trên Testcontainers, truy vấn đối soát, câu đếm phân biệt hết chỗ với đang bị giữ.

**Tự kiểm trong code AI viết:**

- [ ] Không có đọc rồi `if` rồi ghi trên counter; kiểm tra nằm trong `WHERE` và có so số dòng.
- [ ] Transaction giữ khoá không gọi HTTP, không tính giá, không gửi email.
- [ ] Danh sách ghế được sắp xếp và loại trùng trước khi khoá.
- [ ] `SKIP LOCKED` trả thiếu thì đếm lại trước khi báo hết chỗ.
- [ ] Có constraint schema làm lớp chặn cuối.

## 5. Bài tập

### Bài 1: Duyệt service giữ ghế

AI viết đoạn dưới, ghi "trong `@Transactional` nên an toàn". Tìm lỗi khi 200 người cùng đặt, sửa.

```java
@Transactional
public void hold(long flightId, List<String> seats, long bookingId) {
    for (String s : seats) {                                  // thứ tự khách bấm
        SeatAvailability seat = repo.find(flightId, s);
        if (!seat.isAvailable()) throw new SeatTakenException(s);
        pricing.quote(flightId, s);                           // gọi HTTP ~150 ms
        repo.markHeld(flightId, s, bookingId);
    }
}
```

::::deep[Lời giải Bài 1]
- **Check-then-act**: `find` không khoá; hai khách cùng thấy ghế trống, cùng `markHeld`. Dùng UPDATE có điều kiện `status = 'AVAILABLE'` và so số dòng.
- **Deadlock**: khoá từng ghế theo thứ tự khách bấm; hai khách chọn 10A/10B ngược nhau là deadlock. Sắp xếp danh sách, khoá trong một câu `ORDER BY seat_code`.
- **Giữ khoá khi gọi HTTP**: 150 ms mỗi ghế trong transaction; gọi `pricing` trước khi mở transaction.
- **Giữ nửa vời**: ghế thứ hai đã có người thì ném exception nên rollback được, nhưng chỉ sau khi đã chờ khoá ghế đầu. Bản mục 3 kiểm cả cụm trong hai câu.
::::

### Bài 2: Báo "hết vé" hay "thử lại"

Tự xếp ghế bằng `SKIP LOCKED` trả 1 ghế cho đoàn 2 người. AI đề xuất trả ngay "Chuyến đã hết chỗ". Bạn sửa thế nào?

::::deep[Lời giải Bài 2]
Rollback, rồi đếm không khoá:

```sql
SELECT count(*) FILTER (WHERE status = 'AVAILABLE')                 AS free_now,
       count(*) FILTER (WHERE status = 'HELD' AND held_until > now()) AS held_temporarily
FROM   seat_availability WHERE flight_id = :flightId AND fare_class = :fareClass;
```

- `free_now >= 2`: ghế đang bị khoá bởi transaction chưa xong; retry sau vài trăm ms có jitter.
- `free_now < 2` nhưng `held_temporarily` lớn: báo "đang có người giữ, thử lại sau vài phút".
- Cả hai nhỏ: hết chỗ thật.
::::

## Tóm tắt

- Check-then-act bán trùng kể cả trong `@Transactional`; gộp kiểm tra vào câu ghi.
- Dòng nóng: throughput ≈ 1 / thời gian giữ lock; gọi ngoài trước transaction.
- `SKIP LOCKED` cho "ghế nào cũng được"; trả thiếu thì đếm lại không khoá.
- Khách chọn ghế: khoá trong một câu `ORDER BY seat_code`, giữ retry deadlock.
- Ba lớp: ứng dụng, schema, đối soát; Redis chỉ chắn tải.

Đọc thêm: [Transaction, isolation level và locking](/posts/transaction-isolation-locking).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| check-then-act | /tʃek ðen ækt/ | đọc rồi mới ghi | "Check-then-act in application code oversells under concurrency." |
| lost update | /lɔːst ˈʌp.deɪt/ | mất cập nhật | "Both requests wrote 176, so we oversold and lost an update." |
| conditional update | /kənˈdɪʃ.ən.əl ˈʌp.deɪt/ | cập nhật có điều kiện | "A conditional update checks and writes in one atomic statement." |
| hot row | /hɑːt roʊ/ | dòng bị tranh chấp nhiều | "A single counter per flight becomes a hot row during peak sales." |
| contention | /kənˈten.ʃən/ | tranh chấp | "The problem isn't total throughput, it's contention on one flight." |
| row-level lock | /roʊ ˈlev.əl lɑːk/ | khoá mức dòng | "Two customers picking different seats never block each other's row-level locks." |
| skip locked | /skɪp lɑːkt/ | bỏ qua dòng đang khoá | "Auto-assignment uses SKIP LOCKED so requests don't queue on the first free seats." |
| deadlock | /ˈded.lɑːk/ | khoá chết | "Locking seats in click order caused deadlocks; we now lock them in sorted order." |
| lock timeout | /lɑːk ˈtaɪm.aʊt/ | thời gian chờ khoá tối đa | "We set a lock timeout so a stuck request fails fast instead of draining the pool." |
| hold expiry | /hoʊld ɪkˈspaɪ.ri/ | hết hạn giữ chỗ | "Held seats carry an expiry, and a job releases them every minute." |
| current read | /ˈkɝː.ənt riːd/ | đọc phiên bản mới nhất (InnoDB) | "In InnoDB an UPDATE is a current read, so it sees the latest committed row." |
