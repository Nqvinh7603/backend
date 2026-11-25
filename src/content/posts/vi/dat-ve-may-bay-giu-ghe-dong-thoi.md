---
title: "Đặt vé máy bay: giữ ghế đúng khi nhiều người cùng đặt"
description: "Case study hãng bay phần 2: vì sao check-then-act gây bán trùng, conditional update cho bộ đếm và thông lượng tối đa của dòng nóng, SKIP LOCKED để tự xếp ghế và cái bẫy báo hết chỗ oan, deadlock khi khách chọn ghế và cách khoá theo thứ tự, hết hạn giữ chỗ, code Spring Boot 3 và khác biệt MySQL 8."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [seat-hold, conditional-update, skip-locked, deadlock, hot-row]
---

> Cụm bài **Thiết kế database đặt vé máy bay**: [1. Chuyến bay, ghế và overbooking](/posts/thiet-ke-database-dat-ve-may-bay) · **2. Giữ ghế khi đặt đồng thời** · [3. Booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su)

[Phần 1](/posts/thiet-ke-database-dat-ve-may-bay) đã chọn hai mô hình chỗ: **mỗi ghế mỗi chuyến một dòng** (`seat_availability`) và **một bộ đếm mỗi chuyến mỗi hạng** (`flight_inventory`). Bài này trả lời câu phỏng vấn quen thuộc: **vài trăm người cùng đặt một chuyến, làm sao không bán trùng, không deadlock, không từ chối oan?** Nên đọc trước [transaction và locking](/posts/transaction-isolation-locking) (isolation level, khoá dòng, MVCC).

:::summary
- Check-then-act bán trùng kể cả trong `@Transactional`; dùng `UPDATE ... WHERE booked + :q <= sell_limit` rồi đếm dòng.
- Dòng nóng: thông lượng tối đa ≈ 1 / thời gian giữ khoá. Giữ 2 ms ≈ 500 lượt/giây, giữ 200 ms chỉ còn 5.
- Tự xếp ghế: `FOR UPDATE SKIP LOCKED`; trả thiếu thì đếm lại không khoá trước khi báo hết chỗ.
- Khách tự chọn ghế: khoá mọi ghế trong một câu `ORDER BY seat_code FOR UPDATE`.
- Hết hạn giữ chỗ: job dọn cộng điều kiện lười; không trả ghế khi thanh toán đang dở.
- Ba lớp phòng thủ: ứng dụng, schema, đối soát; Redis chỉ chắn tải.

**Hình dung:** bộ đếm là một quầy vé duy nhất, ai đứng ở quầy càng lâu thì cả hàng càng chậm; bảng ghế là mỗi ghế một quầy riêng.
:::

::::deep[Hai mô hình chỗ của phần 1]
- **Mỗi ghế mỗi chuyến một dòng**: `seat_availability`, trạng thái `AVAILABLE`/`HELD`/`BOOKED`/`BLOCKED`, có `booking_id`, `held_until`.
- **Một bộ đếm mỗi chuyến mỗi hạng**: `flight_inventory` với `capacity`, `booked` và `sell_limit` là cột sinh từ tỉ lệ overbook.

Schema đầy đủ ở [phần 1](/posts/thiet-ke-database-dat-ve-may-bay).
::::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  X[Check-then-act] -->|bán trùng| BAD[Sai]
  Q{Mô hình chỗ?} -->|bộ đếm| U["UPDATE có điều kiện + đếm dòng"]
  Q -->|tự xếp ghế| S["FOR UPDATE SKIP LOCKED"]
  Q -->|khách chọn ghế| O["ORDER BY seat_code FOR UPDATE"]
  U -.-> H["Dòng nóng: tối đa ≈ 1/giữ khoá"]
  S -.->|bẫy| RC["Hết chỗ? Đếm lại không khoá"]
  EX[Hết hạn giữ chỗ] --> J["Job dọn + điều kiện lười"]
  LY["Nhiều lớp: app, schema, đối soát"]
```

::::sheet
### Vì sao đọc rồi ghi bán trùng
**Check-then-act** (đọc, kiểm tra trong Java, rồi ghi): hai request cùng đọc 175, cùng qua `if`, cùng ghi 176. `@Transactional` không cứu được vì SELECT thường **không khoá**.

- Gộp kiểm tra vào câu ghi, rồi đếm số dòng
- Khoá trước khi đọc: `SELECT ... FOR UPDATE`
- Khoá lạc quan bằng `version` khi ít tranh chấp

### Bộ đếm và dòng nóng
Một **UPDATE có điều kiện** là đủ: 0 dòng là hết chỗ, 1 dòng là đã giữ. Mọi lượt đặt xếp hàng trên một khoá dòng, nên thông lượng tối đa ≈ **1 / thời gian giữ khoá**.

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
Ghế `HELD` có `held_until`. Dùng **cả hai**: điều kiện lười khi giữ ghế để không từ chối oan, job dọn mỗi phút để bảng gọn.

| Cách | Ưu | Nhược |
| --- | --- | --- |
| Job định kỳ | Câu đọc đơn giản | Trễ tới 1 phút |
| Hết hạn lười khi đọc | Trống đúng giây hết hạn | Dễ quên điều kiện kép |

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

## 1. Vì sao "đọc rồi mới ghi" bán trùng

**Ý chính:** hai request cùng đọc, cùng qua `if`, cùng ghi; `@Transactional` không cứu được vì SELECT thường không khoá.

```java
// SAI dưới tải đồng thời
Inventory inv = repo.find(flightId, "ECONOMY");          // booked = 175, sell_limit = 176
if (inv.booked() + qty <= inv.sellLimit()) {             // hai request cùng thấy 175 + 1 <= 176
    repo.setBooked(flightId, "ECONOMY", inv.booked() + qty);   // cả hai cùng ghi 176
}
```

Không chỉ bán vượt mà còn **lost update** (bên ghi sau đè mất phần bên trước): cả hai ghi `176`, số liệu nói đã bán 176 trong khi có 177 vé.

| Cách đúng | Khi nào |
| --- | --- |
| 1. Gộp kiểm tra vào câu ghi (conditional update), đếm số dòng | Mặc định |
| 2. Khoá trước khi đọc (`SELECT ... FOR UPDATE`), có thể kèm `SKIP LOCKED` | Logic phức tạp, hoặc "dòng nào cũng được" |
| 3. Khoá lạc quan bằng cột `version` | Ít tranh chấp |

::::deep[Vì sao @Transactional không cứu]
:::pitfall[Check-then-act trong một @Transactional vẫn bán trùng]{level=mid}
Ở READ COMMITTED (mặc định PostgreSQL) và REPEATABLE READ (mặc định MySQL), SELECT thường không khoá dòng. Hai transaction cùng đọc `booked = 175`, cùng qua điều kiện, cùng ghi `176`: bán vượt và mất một lượt cập nhật. Sửa: đưa điều kiện vào câu ghi (`... WHERE ... AND booked + :q <= sell_limit`, rồi kiểm tra số dòng), hoặc khoá trước bằng `SELECT ... FOR UPDATE`.
:::
::::

## 2. Bộ đếm: conditional update và dòng nóng

**Ý chính:** một UPDATE có điều kiện là đủ: 0 dòng là hết chỗ, 1 dòng là đã giữ; kiểm tra và ghi nằm trong một câu nên không có khe hở.

```sql
UPDATE flight_inventory
SET    booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass
  AND  booked + :q <= sell_limit
RETURNING booked;
-- 0 dòng: hết chỗ để bán. 1 dòng: đã giữ q chỗ.
```

| Database | Vì sao đúng dưới đồng thời |
| --- | --- |
| PostgreSQL (READ COMMITTED) | Chờ người sửa trước, rồi **đánh giá lại WHERE trên phiên bản mới** (EvalPlanQual) |
| MySQL InnoDB | UPDATE luôn là "current read" (đọc bản mới nhất đã commit và khoá), kể cả ở REPEATABLE READ |

::::deep[Cùng mẫu ở các bài khác]
Chi tiết hai cơ chế ở [transaction và locking](/posts/transaction-isolation-locking). [Bài giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) dùng đúng mẫu này để trừ tồn kho từ Spring Data JPA (`UPDATE ... WHERE stock >= :qty`), kèm bẫy `clearAutomatically` của `@Modifying`.
::::

### 2.1. Dòng nóng: bộ đếm chịu được bao nhiêu

**Ý chính:** mọi lượt đặt cùng chuyến, cùng hạng xếp hàng trên **một khoá dòng** tới khi commit, nên thông lượng ≈ `1 / thời gian giữ khoá`.

| Trong transaction | Giữ khoá | Thông lượng cả chuyến |
| --- | --- | --- |
| Chỉ một UPDATE rồi commit | Vài trăm micro giây đến 1–2 ms | Hàng trăm tới hàng nghìn lượt mỗi giây |
| Gọi tính giá, dịch vụ khác, gửi email | 200 ms | **5 lượt mỗi giây** |

:::pitfall[Làm việc chậm bên trong transaction đang giữ khoá dòng bộ đếm]{level=senior}
Hàng chờ khoá kéo theo cạn connection pool. Gọi bên ngoài **trước** transaction, transaction chỉ chứa UPDATE và INSERT liên quan; đặt `lock_timeout`.
:::

::::deep[Kết quả chạy thử bộ đếm với 32 client]
Mọi câu SQL trong bài đã chạy thử trên PostgreSQL 16 với 6.480 chuyến và 1,17 triệu dòng ghế. Kịch bản đồng thời chạy bằng `pgbench` và các phiên `psql` song song; phần MySQL chạy thử trên MySQL 8.4.

Trên laptop, 32 client bắn 640 lượt đặt (mỗi lượt 1–3 ghế) vào một bộ đếm `capacity = 168`, `overbook_rate = 0.05`. Kết thúc với `booked = 176 = sell_limit`, tổng ghế của các lượt thành công đúng 176, không lượt nào vượt. Con số tps của bài thử tí hon này không có ý nghĩa cho production; điều nó chứng minh là tính đúng.

Giữ khoá 200 ms vì gọi dịch vụ giá, cổng thanh toán hay gửi email thì chuyến đó chỉ còn ~5 lượt/giây. Tác dụng phụ đi qua outbox (bảng ghi sự kiện cùng transaction, gửi đi sau khi commit). `lock_timeout` là thời gian chờ khoá tối đa: request chờ quá lâu thất bại nhanh thay vì treo.
::::

## 3. Hệ thống tự xếp ghế: `FOR UPDATE SKIP LOCKED`

**Ý chính:** khách chỉ cần "2 ghế bất kỳ" thì mỗi transaction bỏ qua ghế đang bị khoá, lấy ghế kế tiếp, không xếp hàng chờ hai ghế đầu.

```sql
WITH picked AS (
  SELECT seat_code
  FROM   seat_availability
  WHERE  flight_id = :flightId AND fare_class = :fareClass AND status = 'AVAILABLE'
  ORDER  BY seat_code
  LIMIT  :n
  FOR UPDATE SKIP LOCKED
)
UPDATE seat_availability s
SET    status = 'HELD', booking_id = :bookingId, held_until = now() + interval '15 minutes'
FROM   picked
WHERE  s.flight_id = :flightId AND s.seat_code = picked.seat_code
RETURNING s.seat_code;
-- Số dòng trả về < n: ROLLBACK, không giữ nửa vời.
```

Trả về ít hơn `n` dòng thì rollback cả transaction: đoàn 2 người không muốn chỉ 1 người có ghế.

:::pitfall[SKIP LOCKED có thể báo hết ghế trong khi vẫn còn ghế]{level=senior}
`SKIP LOCKED` bỏ qua cả dòng bị khoá bởi transaction **chưa biết sẽ commit hay rollback**. Khi trả thiếu, chạy câu đếm không khoá (ghế `AVAILABLE` và `HELD` chưa hết hạn, xem Bài 3) rồi mới báo hết chỗ.
:::

::::deep[Chạy thử SKIP LOCKED và báo hết chỗ oan]
- 32 client, 160 lượt mỗi lượt 2 ghế, vào khoang thương gia 12 ghế: đúng 6 lượt thành công, 154 lượt bị từ chối sạch, không ghế nào bị giữ hai lần.
- Báo hết chỗ oan: chuyến còn đúng 2 ghế, A đang khoá cả hai rồi rollback (thanh toán lỗi, timeout). B chạy đúng lúc đó thấy rỗng và báo "hết chỗ", dù một giây sau hai ghế lại trống.
- Đã chạy thử trên PostgreSQL 16: B nhận rỗng, C chạy sau khi A rollback lấy được cả hai.
- Câu đếm phân biệt "hết thật" với "đang bị giữ tạm"; nếu đang bị giữ, báo "đang có người giữ chỗ, thử lại sau ít giây".
::::

::::deep[EXPLAIN: vì sao partial index vẫn có dòng Filter]
Kế hoạch thực thi của câu chọn ghế:

```text
Limit
  -> LockRows
       -> Index Scan using seat_avail_free_idx on seat_availability
            Index Cond: ((flight_id = 100) AND (fare_class = 'ECONOMY'))
            Filter: (status = 'AVAILABLE')
```

:::til[Câu FOR UPDATE trên partial index vẫn lọc lại điều kiện trạng thái]{level=senior}
Partial index `WHERE status = 'AVAILABLE'` (index chỉ chứa các dòng thoả điều kiện) chỉ có ghế trống, vậy mà EXPLAIN vẫn có `Filter: (status = 'AVAILABLE')`. Lý do: index có thể trỏ tới phiên bản dòng đã cũ. Khoá được dòng (nút `LockRows`) xong, PostgreSQL kiểm tra lại điều kiện trên **phiên bản mới nhất** (EvalPlanQual), vì người khác có thể vừa đổi ghế sang `HELD` và commit. Nhờ vậy câu chọn ghế không bao giờ trả ghế vừa bị giữ, dù index chưa kịp phản ánh.
:::
::::

## 4. Khách tự chọn ghế: khoá theo thứ tự cố định

**Ý chính:** khoá từng ghế theo thứ tự khách bấm sẽ deadlock khi hai khách chọn cùng cặp ghế theo thứ tự ngược nhau; khoá **tất cả ghế trong một câu, theo thứ tự cố định**, rồi mới UPDATE có điều kiện.

```text
T1: UPDATE ... seat_code = '10A'   -- khoá 10A
T2: UPDATE ... seat_code = '10B'   -- khoá 10B
T1: UPDATE ... seat_code = '10B'   -- chờ T2
T2: UPDATE ... seat_code = '10A'   -- chờ T1 → ERROR: deadlock detected
```

PostgreSQL huỷ một transaction sau `deadlock_timeout` (mặc định 1 giây); không có retry thì người dùng thấy lỗi 500. Cách sửa:

```sql
BEGIN;
SELECT seat_code, status
FROM   seat_availability
WHERE  flight_id = :flightId AND seat_code = ANY(:seats)
ORDER  BY seat_code
FOR UPDATE;                                   -- mọi transaction khoá theo cùng thứ tự

UPDATE seat_availability
SET    status = 'HELD', booking_id = :bookingId, held_until = now() + interval '15 minutes'
WHERE  flight_id = :flightId AND seat_code = ANY(:seats) AND status = 'AVAILABLE';
-- số dòng cập nhật phải bằng số ghế yêu cầu, nếu không: ROLLBACK, báo "ghế vừa có người chọn"
COMMIT;
```

:::pitfall[Khoá ghế lần lượt theo thứ tự khách bấm gây deadlock]{level=senior}
Vẫn giữ retry cho lỗi deadlock (SQLSTATE `40P01` ở PostgreSQL, lỗi 1213 ở MySQL): đường code khác có thể khoá theo thứ tự khác.
:::

::::deep[Chạy thử deadlock trên PostgreSQL 16 và MySQL]
- Deadlock (khoá chết): mỗi transaction giữ một khoá và chờ khoá bên kia. Kịch bản T1/T2 ở trên: sau khoảng 1 giây một transaction bị huỷ, bên kia thắng. Không mất dữ liệu.
- MySQL InnoDB phát hiện deadlock gần như ngay và rollback transaction nhỏ hơn.
- Sau khi sửa: khoá toàn bộ ghế trong **một** câu `SELECT ... WHERE seat_code = ANY(:seats) ORDER BY seat_code FOR UPDATE`, rồi UPDATE có điều kiện `status = 'AVAILABLE'` và so số dòng.
- Hai khách chọn `{10C,10D}` và `{10D,10C}` cùng lúc: không còn deadlock. Transaction thứ hai chờ, `FOR UPDATE` trả trạng thái mới nhất `HELD`, UPDATE được 0 dòng, ứng dụng rollback và mời khách chọn lại.
::::

## 5. Hết hạn giữ chỗ

**Ý chính:** ghế `HELD` có `held_until`; dùng cả hai: điều kiện lười ở câu giữ ghế để không từ chối oan, job dọn để bảng gọn.

```sql
-- Cách 1: job định kỳ trả ghế (chạy mỗi phút)
UPDATE seat_availability
SET    status = 'AVAILABLE', booking_id = NULL, held_until = NULL
WHERE  status = 'HELD' AND held_until < now();

-- Cách 2: coi ghế giữ quá hạn là trống ngay trong câu đọc
SELECT seat_code FROM seat_availability
WHERE  flight_id = :flightId
  AND (status = 'AVAILABLE' OR (status = 'HELD' AND held_until < now()));
```

| Cách | Ưu | Nhược |
| --- | --- | --- |
| Job định kỳ | Câu đọc, index đơn giản (`status = 'AVAILABLE'`) | Trễ tới 1 phút |
| Hết hạn lười khi đọc | Trống đúng giây hết hạn | Mọi câu phải nhớ điều kiện kép |

Không trả ghế khi thanh toán còn đang bay ([cổng thanh toán](/posts/tich-hop-cong-thanh-toan-vnpay)).

::::deep[Job dọn trên nhiều instance]
Với job định kỳ, ghế hết hạn vẫn "bị giữ" tới lần chạy kế. Với hết hạn lười, partial index không còn phủ hết. Job phải an toàn khi chạy trên nhiều instance: conditional update như trên là đủ, xem [Cron job](/posts/cron-job). Với hết hạn lười, cái giá lớn nhất là dễ có một đường code quên điều kiện kép. Bản chạy theo lô với `SKIP LOCKED` ở Bài 2.
::::

## 6. Gọi từ Spring Boot 3

**Ý chính:** repository chạy hai câu của mục 4 và so số dòng; service ném exception để `@Transactional` rollback và controller trả `409 Conflict`.

Sắp xếp và loại trùng danh sách ghế trong Java trước khi khoá; MySQL dùng `IN (:s)` với `List`.

::::deep[Code đầy đủ: SeatHoldRepository và SeatHoldService]
Truyền mảng vào `ANY(:s)` cần driver PostgreSQL hỗ trợ `String[]` làm tham số mảng. Đoạn Java chỉ minh hoạ cách gọi, chưa được chạy (SQL bên trong thì đã chạy trực tiếp trên PostgreSQL).

```java
@Repository
@RequiredArgsConstructor
class SeatHoldRepository {
    private final JdbcClient jdbc;   // Spring Framework 6.1+

    /** Giữ đúng các ghế khách chọn; trả về false nếu có ghế đã bị người khác giữ. */
    boolean holdChosenSeats(long flightId, List<String> seats, long bookingId) {
        String[] sorted = seats.stream().sorted().distinct().toArray(String[]::new);
        jdbc.sql("""
                SELECT seat_code FROM seat_availability
                WHERE flight_id = :f AND seat_code = ANY(:s)
                ORDER BY seat_code FOR UPDATE""")
            .param("f", flightId).param("s", sorted)
            .query(String.class).list();
        int held = jdbc.sql("""
                UPDATE seat_availability
                SET status = 'HELD', booking_id = :b, held_until = now() + interval '15 minutes'
                WHERE flight_id = :f AND seat_code = ANY(:s) AND status = 'AVAILABLE'""")
            .param("b", bookingId).param("f", flightId).param("s", sorted)
            .update();
        return held == sorted.length;
    }
}

@Service
@RequiredArgsConstructor
class SeatHoldService {
    private final SeatHoldRepository seats;

    @Transactional
    public void hold(long flightId, List<String> chosen, long bookingId) {
        if (!seats.holdChosenSeats(flightId, chosen, bookingId)) {
            // ném exception để @Transactional rollback, controller map sang 409 Conflict
            throw new SeatTakenException(flightId, chosen);
        }
    }
}
```
::::

::::deep[Đặt các câu này ở đâu trong DDD]
Các câu SQL này nằm sau repository của context bán vé; quy tắc "giữ tối đa 10 phút, hết hạn thì nhả ghế" nằm trong aggregate booking. Cách chia bounded context (Booking, Flight, Payment) và cây package cho chính bài toán này ở [DDD và cấu trúc package](/posts/ddd-va-cau-truc-package).
::::

## 7. Khác biệt khi dùng MySQL 8

**Ý chính:** MySQL 8.4 có `SKIP LOCKED`, conditional update cũng an toàn, nhưng không có partial index và phải tách "chọn rồi UPDATE cùng bảng" thành hai câu.

::::deep[Bảng so sánh PostgreSQL 16 và MySQL 8.4]
| Điểm | PostgreSQL 16 | MySQL 8.4 |
| --- | --- | --- |
| `SKIP LOCKED`, `NOWAIT` | Có | Có (từ 8.0.1), đã chạy thử |
| Partial index `WHERE status = 'AVAILABLE'` | Có | Không có; dùng index ghép `(flight_id, status, fare_class, seat_code)` |
| Chọn và cập nhật trong một câu (CTE `FOR UPDATE SKIP LOCKED` + UPDATE) | Có | Không cho subquery đọc chính bảng đang UPDATE (lỗi 1093); cách đơn giản, đã chạy thử: `SELECT ... FOR UPDATE SKIP LOCKED` rồi `UPDATE ... WHERE seat_code IN (...)` trong cùng transaction |
| CHECK constraint | Có | Được thực thi từ 8.0.16 (trước đó bị bỏ qua âm thầm); đã chạy thử `booked <= sell_limit` bị từ chối |
| Cột sinh `STORED` | Có | Có |
| UPDATE có điều kiện dưới đồng thời | Đánh giá lại WHERE trên phiên bản mới | Current read, cũng an toàn; cẩn thận gap lock (khoá cả khoảng trống giữa các giá trị index) khi WHERE theo khoảng |
| Index cho khoá ngoại | **Không tự tạo** | InnoDB tự tạo nếu chưa có |
::::

## 8. Chọn kỹ thuật nào, và các lớp phòng thủ

**Ý chính:** mặc định conditional update; khoá bi quan khi logic quá phức tạp cho WHERE; luôn có ba lớp phòng thủ.

| Kỹ thuật | Hợp khi | Lưu ý |
| --- | --- | --- |
| Conditional update | Mặc định cho bộ đếm và ghế chọn sẵn | Giữ khoá ngắn nhất |
| Khoá bi quan | Logic quá phức tạp cho WHERE | Nhớ `ORDER BY` |
| `SKIP LOCKED` | Tự xếp ghế, hàng đợi công việc | Vô nghĩa với "đúng ghế này" |
| Khoá lạc quan `version` | Ít tranh chấp | Tệ với bộ đếm nóng |
| Redis trước, DB sau | Flash sale chục nghìn lượt/giây | Hai nguồn sự thật phải đối soát |

Redis không được là nguồn sự thật: DB có tiếng nói cuối, Redis chỉ chắn tải.

| Lớp | Cơ chế | Chặn được |
| --- | --- | --- |
| Ứng dụng | Conditional update hoặc khoá theo thứ tự, so số dòng | Gần như mọi trường hợp đồng thời |
| Schema | Khoá chính `(flight_id, seat_code)`, `CHECK (booked <= sell_limit)` | Bug trong code, script sửa tay |
| Vận hành | Truy vấn đối soát định kỳ + cảnh báo | Sai lệch ràng buộc không diễn tả được |

::::deep[Chi tiết từng kỹ thuật, Redis và schema]
- **Conditional update** (`WHERE booked + q <= sell_limit` hoặc `WHERE status = 'AVAILABLE'`, rồi đếm số dòng): một câu, không đọc trước.
- **Khoá bi quan** (`SELECT ... FOR UPDATE` rồi quyết định trong Java): khoá theo thứ tự cố định, giữ transaction ngắn.
- **Khoá lạc quan bằng `version`**: tốt khi sửa thông tin booking; tệ với bộ đếm nóng vì hàng trăm request cùng retry.
- **Giữ chỗ trên Redis** (DECR hoặc Lua có TTL) trước, ghi DB sau: chỉ đáng khi đo được DB là nút thắt.
- Schema còn có CHECK nối trạng thái với `booking_id` và unique index một phần trên vé còn hiệu lực ([phần 3](/posts/dat-ve-may-bay-booking-ledger-lich-su)). Đối soát bắt sai lệch giữa các bảng.
- Redis: replication bất đồng bộ nên một DECR đã trả "OK" có thể mất khi failover; tuỳ cấu hình RDB/AOF, restart còn mất thêm vài giây dữ liệu. Chi tiết ở [Redis: persistence, replication, Sentinel và Cluster](/posts/redis-persistence-replication-cluster).
- Không lớp nào đủ một mình, vì luôn có batch job, script sửa tay hay đường code mới đi vòng qua service.
- Khi thứ cần giữ là một khoảng thời gian (phòng theo đêm, phòng họp theo khung giờ), `UNIQUE` không diễn tả được "không chồng lấn". PostgreSQL làm được ở tầng schema bằng exclusion constraint trên GiST (`EXCLUDE USING gist (room_id WITH =, during WITH &&)`).
- Bài [Optimistic hay pessimistic locking](/posts/optimistic-va-pessimistic-locking) đo cạnh nhau các lựa chọn này trên chuyến 100 ghế với 400 request đồng thời: naive, `FOR UPDATE`, conditional update, version, Redis lock có và không có fencing token.
::::

::::deep[Ví dụ truy vấn đối soát]
Tìm ghế `BOOKED` mà không có vé còn hiệu lực (tương tự cho bộ đếm lệch so với số vé đã xuất):

```sql
SELECT sa.flight_id, sa.seat_code
FROM   seat_availability sa
LEFT JOIN ticket t ON t.flight_id = sa.flight_id AND t.seat_code = sa.seat_code
                  AND t.status IN ('ISSUED', 'USED')
WHERE  sa.status = 'BOOKED' AND t.ticket_id IS NULL
  AND  sa.flight_id IN (SELECT flight_id FROM flight WHERE departure_time > now());
```
::::

## Bài tập

### Bài 1: Chọn ghế an toàn

Đề: viết service "giữ các ghế khách chọn" sao cho không deadlock, không giữ nửa vời, và báo đúng lỗi khi ghế vừa bị người khác lấy.

::::deep[Lời giải Bài 1]
Xem mục 4 và 6: sắp xếp và loại trùng danh sách ghế; `SELECT ... ORDER BY seat_code FOR UPDATE`; UPDATE có điều kiện `status = 'AVAILABLE'`; so số dòng; sai thì ném exception để rollback và trả `409 Conflict`. Senior thêm: retry một lần cho lỗi deadlock hoặc serialization; `lock_timeout` vài giây; metric số lượt 409 theo chuyến để phát hiện chuyến nóng.
::::

### Bài 2: Job trả ghế chạy trên nhiều instance

Đề: service chạy 4 pod, mỗi pod có `@Scheduled` trả ghế hết hạn mỗi phút. Có lúc vài chục nghìn ghế hết hạn cùng lúc (một đợt khuyến mãi bị bỏ dở). Viết câu SQL sao cho các pod không chặn nhau, mỗi lượt chạy giữ khoá ngắn, và không trả một ghế hai lần.

::::deep[Lời giải Bài 2]
Xử lý theo lô, mỗi lô lấy ghế bằng `SKIP LOCKED` để các pod chia nhau:

```sql
WITH batch AS (
  SELECT flight_id, seat_code
  FROM   seat_availability
  WHERE  status = 'HELD' AND held_until < now()
  ORDER  BY held_until
  LIMIT  1000
  FOR UPDATE SKIP LOCKED
)
UPDATE seat_availability s
SET    status = 'AVAILABLE', booking_id = NULL, held_until = NULL
FROM   batch
WHERE  s.flight_id = batch.flight_id AND s.seat_code = batch.seat_code
RETURNING s.flight_id, s.seat_code;
```

Lặp tới khi trả về 0 dòng, mỗi lô một transaction. Hai pod chạy cùng lúc lấy hai lô khác nhau; điều kiện `status = 'HELD'` được kiểm tra lại sau khi khoá nên không ghế nào bị trả hai lần. Partial index `(held_until) WHERE status = 'HELD'` giữ câu chọn lô rẻ.

Senior thêm:

- Nếu dùng bộ đếm thay vì từng ghế, trả chỗ là `UPDATE flight_inventory SET booked = booked - :q`. Câu này phải gắn với việc chuyển booking sang `EXPIRED` trong cùng transaction (conditional update trên trạng thái booking) để không trừ hai lần.
- Không trả chỗ của booking đang có thanh toán dở dang ([bài cổng thanh toán](/posts/tich-hop-cong-thanh-toan-vnpay)).
::::

### Bài 3: Báo "hết vé" hay "thử lại"

Đề: tự xếp ghế bằng `SKIP LOCKED` trả thiếu ghế. Viết câu kiểm tra để phân biệt hết thật với đang bị giữ tạm.

::::deep[Lời giải Bài 3]
```sql
SELECT count(*) FILTER (WHERE status = 'AVAILABLE')                       AS free_now,
       count(*) FILTER (WHERE status = 'HELD' AND held_until > now())       AS held_temporarily
FROM   seat_availability
WHERE  flight_id = :flightId AND fare_class = :fareClass;
```

Câu này không khoá gì (đọc snapshot), nên không bị chặn.

- `free_now >= n`: ghế đang bị khoá bởi transaction chưa kết thúc, retry sau vài trăm mili giây có jitter.
- `free_now + held_temporarily >= n`: có thể trống lại khi người khác bỏ dở, báo "đang có người giữ chỗ".
- Chỉ khi cả hai đều nhỏ hơn `n` mới báo hết vé.
::::

## Ghi nhớ

- [ ] Check-then-act bán trùng kể cả trong `@Transactional`; gộp kiểm tra vào câu ghi.
- [ ] Bộ đếm: UPDATE có điều kiện, so số dòng; đúng trên cả PostgreSQL và MySQL.
- [ ] Dòng nóng: thông lượng ≈ 1 / thời gian giữ khoá; gọi ngoài trước transaction.
- [ ] `SKIP LOCKED` cho "ghế nào cũng được"; trả thiếu thì đếm lại không khoá.
- [ ] Khách chọn ghế: khoá trong một câu `ORDER BY seat_code`, vẫn giữ retry deadlock.
- [ ] Ba lớp: ứng dụng, schema, đối soát; không trả ghế khi thanh toán đang dở.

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
