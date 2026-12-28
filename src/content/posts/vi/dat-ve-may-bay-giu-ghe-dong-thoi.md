---
title: "Đặt vé máy bay: giữ ghế đúng khi nhiều người cùng đặt"
description: "Hai người cùng mua ghế cuối của một chuyến bay và cả hai đều có vé, dù code nằm trong @Transactional. Cách giữ ghế trong một câu UPDATE, vì sao cả chuyến phải xếp hàng, khoá nhiều ghế mà không deadlock, và lúc nào được nói là hết chỗ."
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
Đọc số ghế, kiểm tra trong Java rồi mới ghi thì sẽ bán trùng, kể cả trong `@Transactional`. Đưa điều kiện vào `WHERE` của câu `UPDATE` rồi xem nó sửa được mấy dòng. Mọi lượt đặt của một chuyến chờ nhau ở đúng dòng đó, nên trong transaction đừng gọi HTTP; còn khi khách tự chọn ghế thì khoá các ghế theo cùng một thứ tự.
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

Chuyến bay được bán 176 vé, đã bán 175. Hai khách bấm đặt cách nhau vài mili giây:

```text
A: SELECT booked  -> 175        175 + 1 <= 176, OK
B: SELECT booked  -> 175        175 + 1 <= 176, OK
A: UPDATE booked = 176, COMMIT
B: UPDATE booked = 176, COMMIT
```

Cả hai có vé. Hệ thống ghi 176, thật ra đã bán 177, nên không báo cáo nào thấy lạ. Người thứ 177 chỉ biết khi ra tới sân bay.

Code có `@Transactional` đầy đủ, nhưng ở mức mặc định, một câu `SELECT` thường không khoá gì cả. A và B không ai phải chờ ai.

## Hỏi và giữ trong cùng một câu

```sql
UPDATE flight_inventory SET booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass AND booked + :q <= sell_limit
RETURNING booked;                               -- 0 dòng: hết chỗ
```

B tới sau phải chờ A commit, rồi PostgreSQL kiểm lại `WHERE` trên số mới: 176 + 1 lớn hơn 176, sửa được 0 dòng. Ứng dụng nhìn số dòng mà trả lời khách. InnoDB cũng đọc bản mới nhất khi `UPDATE`; MySQL không có `RETURNING`, bạn xem số dòng bị ảnh hưởng.

Đặt thêm `CHECK (booked <= sell_limit)` trên bảng. Rồi sẽ có ngày một script sửa tay đi vòng qua service, và lúc đó chỉ còn database chặn lại.

## Cả chuyến bay chờ ở một dòng

Cách trên đúng, và nó bắt mọi người mua cùng chuyến, cùng hạng xếp hàng. Mỗi lượt giữ dòng đó từ lúc `UPDATE` tới lúc commit. Giữ 2 ms thì mỗi giây phục vụ được khoảng 500 lượt. Để một lời gọi HTTP 200 ms lọt vào giữa thì chỉ còn 5.

Vì vậy hỏi giá, gọi dịch vụ khác thì làm trước khi mở transaction, gửi email thì để sau khi commit. Đừng đổi sang cột `version` cho bộ đếm này: hàng trăm người đọc cùng một version, một người ghi được, còn lại quay về thử lại. Khi mở bán lên tới chục nghìn lượt mỗi giây thì đặt Redis phía trước để chặn bớt, và database vẫn là nơi quyết định cuối.

## Người chọn 10A trước, người chọn 10B trước

Khi khách tự chọn ghế trên sơ đồ, mỗi ghế là một dòng nên ít tranh nhau hơn. Nhưng một người bấm 10A rồi 10B, người khác bấm 10B rồi 10A, code khoá theo thứ tự bấm, và một bên nhận lỗi 500 với dòng `deadlock detected`. Mỗi người giữ một ghế và chờ ghế kia.

```sql
-- khoá mọi ghế theo cùng thứ tự, rồi UPDATE có điều kiện
SELECT seat_code FROM seat_availability
WHERE  flight_id = :flightId AND seat_code = ANY(:seats)
ORDER  BY seat_code FOR UPDATE;
UPDATE seat_availability
SET    status = 'HELD', booking_id = :bookingId, held_until = now() + interval '15 minutes'
WHERE  flight_id = :flightId AND seat_code = ANY(:seats) AND status = 'AVAILABLE';
-- số dòng khác số ghế yêu cầu: ROLLBACK, trả 409 "ghế vừa có người chọn"
```

`ORDER BY` làm ai cũng xin 10A trước, nên người sau chờ ngay từ ghế đầu. Vẫn nên thử lại một lần khi gặp mã lỗi `40P01` (MySQL là 1213), vì có thể chỗ khác trong hệ thống khoá theo thứ tự khác, và đặt `lock_timeout` vài giây để không ai chờ mãi.

## Ghế nào cũng được

Vé rẻ thường để hệ thống tự xếp. Lúc này chờ một ghế đang bị khoá là phí, vì còn ghế khác. Chọn ghế bằng `ORDER BY seat_code LIMIT :n FOR UPDATE SKIP LOCKED` thì những dòng đang khoá được bỏ qua, mọi người lấy ghế song song.

Lấy được ít hơn số cần thì rollback, vì đoàn hai người không muốn một người có ghế. Còn trả lời khách thế nào thì để bài tập 2.

Ghế giữ được 15 phút. Mỗi phút một job trả lại các ghế quá hạn, và câu giữ ghế cũng nên coi ghế `HELD` đã quá `held_until` là trống, để khách không bị từ chối oan trong lúc chờ job. Booking nào đang thanh toán dở thì khoan trả ghế.

```mermaid
flowchart TD
  Q{"Mô hình chỗ?"} -->|"bộ đếm"| U["UPDATE có điều kiện + đếm dòng"]
  Q -->|"tự xếp ghế"| S["FOR UPDATE SKIP LOCKED"]
  Q -->|"khách chọn ghế"| O["ORDER BY seat_code FOR UPDATE"]
  U -.-> H["Dòng nóng: tối đa ≈ 1/giữ khoá"]
  S -.->|bẫy| RC["Trả thiếu? Đếm lại không khoá"]
```

## Bài tập

### Bài 1: Service giữ ghế

AI viết đoạn này và ghi "trong `@Transactional` nên an toàn". Có gì hỏng khi 200 người cùng đặt?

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
`find` không khoá, nên hai khách cùng thấy ghế trống rồi cùng `markHeld`. Đây là lỗi nặng nhất, vì nó bán trùng mà không báo gì.

`markHeld` khoá từng ghế theo thứ tự khách bấm, nên sẽ có deadlock. Và từ ghế thứ hai trở đi, lời gọi `pricing` 150 ms chạy trong lúc ghế trước đang bị khoá, người chờ ghế đó phải chờ luôn cả HTTP.

Hỏi giá cho cả danh sách trước, bỏ ghế trùng trong danh sách, rồi mới mở transaction với hai câu SQL ở phần chọn ghế. Test bằng 32 luồng cùng giành một cặp ghế theo hai thứ tự ngược nhau: đúng một luồng được ghế, không luồng nào thấy deadlock.
::::

### Bài 2: Hết vé, hay thử lại

Đoàn hai người nhờ hệ thống tự xếp, `SKIP LOCKED` chỉ trả về 1 ghế. AI đề nghị báo luôn "Chuyến đã hết chỗ". Bạn có đồng ý không?

::::deep[Lời giải Bài 2]
Chưa. `SKIP LOCKED` bỏ qua cả những ghế đang nằm trong transaction chưa xong, và transaction đó có thể rollback. Rollback phần mình trước, rồi đếm bằng một câu không khoá:

```sql
SELECT count(*) FILTER (WHERE status = 'AVAILABLE')                 AS free_now,
       count(*) FILTER (WHERE status = 'HELD' AND held_until > now()) AS held_temporarily
FROM   seat_availability WHERE flight_id = :flightId AND fare_class = :fareClass;
```

`free_now` từ 2 trở lên thì ghế chỉ đang bị khoá trong chốc lát, chờ vài trăm mili giây, cộng thêm một chút ngẫu nhiên, rồi thử lại. `free_now` ít mà `held_temporarily` nhiều thì nói thật với khách là đang có người giữ, vài phút nữa quay lại. Cả hai đều ít thì mới là hết chỗ.
::::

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
