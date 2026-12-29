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
### Đọc rồi mới ghi làm bán trùng ghế
Lỗi này gọi là **check-then-act**. Hai request cùng đọc 175, cùng qua câu `if` rồi cùng ghi 176, vì câu SELECT thường trong `@Transactional` không khoá dòng.

- Đưa điều kiện vào câu UPDATE rồi xem số dòng sửa được
- Hoặc khoá dòng trước khi đọc bằng `SELECT ... FOR UPDATE`
- Hoặc dùng optimistic lock với `version` khi ít tranh chấp

### UPDATE có điều kiện trên bộ đếm ghế
Câu **UPDATE có điều kiện** sửa được 0 dòng nghĩa là hết chỗ. Các lượt đặt chờ nhau ở một dòng, nên số lượt mỗi giây tối đa bằng 1 chia cho thời gian giữ khoá.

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

### Khoá ghế khi khách tự chọn hoặc hệ thống tự xếp
Khi hệ thống tự xếp, **SKIP LOCKED** bỏ qua ghế đang bị khoá. Khi khách tự chọn, khoá mọi ghế trong một câu theo thứ tự cố định để tránh **deadlock**.

```mermaid
flowchart TD
  A{"Khách chọn ghế thế nào?"} -->|chỉ cần số lượng| B["Bộ đếm: UPDATE có điều kiện"]
  A -->|hệ thống tự xếp| C["FOR UPDATE SKIP LOCKED"]
  A -->|khách chọn ghế cụ thể| D["ORDER BY seat_code FOR UPDATE"]
  B --> E["So số dòng, thiếu thì ROLLBACK"]
  C --> E
  D --> E
```

### Trả ghế hết hạn giữ chỗ
Câu giữ ghế coi ghế `HELD` đã quá `held_until` là trống, và mỗi phút một job trả lại các ghế đó.

| Cách | Ưu điểm | Nhược điểm |
| --- | --- | --- |
| Job định kỳ | Câu đọc đơn giản | Trả ghế trễ tới 1 phút |
| Kiểm `held_until` khi giữ ghế | Ghế trống ngay khi hết hạn | Dễ quên kiểm cả `status` và `held_until` |

### Chống bán trùng ở ứng dụng, schema và vận hành
Cần cả ba lớp, vì batch job hoặc script có thể ghi thẳng vào database.

| Lớp | Cơ chế |
| --- | --- |
| Ứng dụng | UPDATE có điều kiện, so số dòng |
| Schema | PK `(flight_id, seat_code)`, `CHECK (booked <= sell_limit)` |
| Vận hành | Truy vấn đối soát + cảnh báo |

### Ghi nhớ
- Mặc định dùng UPDATE có điều kiện, không cần SELECT trước.
- Gọi dịch vụ ngoài trước transaction, gửi email sau khi commit hoặc qua outbox.
- Đặt `lock_timeout` vài giây để không request nào chờ mãi.
- Redis chỉ giảm tải phía trước, database quyết định cuối cùng.
### Điểm phỏng vấn
- Chống bán trùng thế nào? → Đặt điều kiện trong WHERE của câu UPDATE rồi kiểm số dòng sửa được.
- Khi nào dùng `SKIP LOCKED`? → Khi hệ thống tự xếp ghế, vì ghế nào cũng được.
- Tránh deadlock khi chọn nhiều ghế? → Khoá tất cả trong một câu có ORDER BY seat_code.
### Lỗi thường gặp
- Báo hết chỗ ngay khi `SKIP LOCKED` trả thiếu, dù ghế chỉ đang bị khoá tạm.
- Khoá từng ghế theo thứ tự khách bấm nên gặp deadlock.
- Trả ghế hết hạn khi khách đang thanh toán dở.
::::

Chuyến bay được bán 176 vé, đã bán 175. Hai khách bấm đặt cách nhau vài mili giây:

```text
A: SELECT booked  -> 175        175 + 1 <= 176, OK
B: SELECT booked  -> 175        175 + 1 <= 176, OK
A: UPDATE booked = 176, COMMIT
B: UPDATE booked = 176, COMMIT
```

Cả hai có vé. Hệ thống ghi 176 trong khi thật ra đã bán 177, nên nhìn báo cáo không ai phát hiện được. Người thứ 177 chỉ biết khi ra tới sân bay.

Code có `@Transactional` đầy đủ, nhưng ở mức mặc định, một câu `SELECT` thường không khoá gì cả. Vì vậy A và B không phải chờ nhau.

## Giữ ghế bằng một câu UPDATE có điều kiện

```sql
UPDATE flight_inventory SET booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass AND booked + :q <= sell_limit
RETURNING booked;                               -- 0 dòng: hết chỗ
```

Câu này vừa kiểm tra vừa giữ chỗ. B tới sau phải chờ A commit, rồi PostgreSQL kiểm lại `WHERE` trên số mới: 176 + 1 lớn hơn 176, sửa được 0 dòng. Ứng dụng dựa vào số dòng để trả lời khách. InnoDB cũng đọc bản mới nhất khi `UPDATE`; MySQL không có `RETURNING`, bạn xem số dòng bị ảnh hưởng.

Đặt thêm `CHECK (booked <= sell_limit)` trên bảng. Khi ai đó chạy script sửa thẳng dữ liệu mà không qua service, chỉ còn ràng buộc này chặn được việc bán quá số vé.

## Giảm thời gian giữ khoá trên dòng đếm ghế

Cách trên đúng, nhưng mọi người mua cùng chuyến, cùng hạng phải chờ nhau ở một dòng. Mỗi lượt giữ dòng đó từ lúc `UPDATE` tới lúc commit. Giữ 2 ms thì mỗi giây phục vụ được khoảng 500 lượt. Nếu có một lời gọi HTTP 200 ms nằm trong transaction thì chỉ còn khoảng 5 lượt.

Vì vậy hãy hỏi giá và gọi dịch vụ khác trước khi mở transaction, còn email thì gửi sau khi commit. Đừng đổi sang cột `version` cho bộ đếm này: hàng trăm người đọc cùng một version, chỉ một người ghi được, những người còn lại phải thử lại. Khi mở bán lên tới chục nghìn lượt mỗi giây thì đặt Redis phía trước để chặn bớt, và database vẫn là nơi quyết định cuối.

## Tránh deadlock khi khách chọn nhiều ghế

Khi khách tự chọn ghế trên sơ đồ, mỗi ghế là một dòng nên ít tranh chấp hơn. Nhưng một người bấm 10A rồi 10B, người khác bấm 10B rồi 10A, code khoá theo thứ tự bấm, và một bên nhận lỗi 500 với dòng `deadlock detected`. Mỗi người giữ một ghế và chờ ghế kia.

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

Nhờ `ORDER BY`, ai cũng khoá 10A trước, nên người sau chờ ngay từ ghế đầu. Vẫn nên thử lại một lần khi gặp mã lỗi `40P01` (MySQL là 1213), vì có thể chỗ khác trong hệ thống khoá theo thứ tự khác, và đặt `lock_timeout` vài giây để không ai chờ mãi.

## Tự xếp ghế với FOR UPDATE SKIP LOCKED

Vé rẻ thường để hệ thống tự xếp. Lúc này không cần chờ một ghế đang bị khoá, vì còn ghế khác. Chọn ghế bằng `ORDER BY seat_code LIMIT :n FOR UPDATE SKIP LOCKED` thì những dòng đang khoá được bỏ qua, mọi người lấy ghế song song.

Lấy được ít hơn số cần thì rollback, vì đoàn hai người không muốn một người có ghế. Cách trả lời khách trong trường hợp này nằm ở bài tập 2.

Ghế giữ được 15 phút. Mỗi phút một job trả lại các ghế quá hạn, và câu giữ ghế cũng nên coi ghế `HELD` đã quá `held_until` là trống, để khách không bị từ chối oan trong lúc chờ job. Booking nào đang thanh toán dở thì chưa trả ghế.

```mermaid
flowchart TD
  Q{"Mô hình chỗ?"} -->|"bộ đếm"| U["UPDATE có điều kiện + đếm dòng"]
  Q -->|"tự xếp ghế"| S["FOR UPDATE SKIP LOCKED"]
  Q -->|"khách chọn ghế"| O["ORDER BY seat_code FOR UPDATE"]
  U -.-> H["Dòng nóng: tối đa ≈ 1/giữ khoá"]
  S -.->|bẫy| RC["Trả thiếu? Đếm lại không khoá"]
```

## Bài tập

### Bài 1: Tìm lỗi trong service giữ ghế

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

`markHeld` khoá từng ghế theo thứ tự khách bấm, nên sẽ có deadlock. Và từ ghế thứ hai trở đi, lời gọi `pricing` 150 ms chạy trong lúc ghế trước đang bị khoá, nên người chờ ghế đó phải chờ thêm cả lời gọi HTTP.

Hỏi giá cho cả danh sách trước, bỏ ghế trùng trong danh sách, rồi mới mở transaction với hai câu SQL ở phần chọn ghế. Test bằng 32 luồng cùng giành một cặp ghế theo hai thứ tự ngược nhau: đúng một luồng được ghế, không luồng nào thấy deadlock.
::::

### Bài 2: Trả lời khách khi SKIP LOCKED trả thiếu ghế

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
