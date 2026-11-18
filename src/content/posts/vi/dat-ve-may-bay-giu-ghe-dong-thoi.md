---
title: "Đặt vé máy bay: giữ ghế đúng khi nhiều người cùng đặt"
description: "Case study hãng bay phần 2: vì sao check-then-act gây bán trùng, conditional update cho bộ đếm và trần thông lượng của dòng nóng, SKIP LOCKED để tự xếp ghế và cái bẫy báo hết chỗ oan, deadlock khi khách chọn ghế và cách khoá theo thứ tự, hết hạn giữ chỗ, code Spring Boot 3 và khác biệt MySQL 8."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [seat-hold, conditional-update, skip-locked, deadlock, hot-row]
---

> Cụm bài **Thiết kế database đặt vé máy bay**: [1. Chuyến bay, ghế và overbooking](/posts/thiet-ke-database-dat-ve-may-bay) · **2. Giữ ghế khi đặt đồng thời** · [3. Booking, ledger và lịch sử](/posts/dat-ve-may-bay-booking-ledger-lich-su)

[Phần 1](/posts/thiet-ke-database-dat-ve-may-bay) đã chọn mô hình cho ghế trống: hoặc **mỗi ghế mỗi chuyến một dòng** (`seat_availability`, trạng thái `AVAILABLE`/`HELD`/`BOOKED`/`BLOCKED`, có `booking_id` và `held_until`), hoặc **một bộ đếm mỗi chuyến mỗi hạng** (`flight_inventory` với `capacity`, `sell_limit` là cột sinh từ tỉ lệ overbook, và `booked`). Phần này trả lời câu hỏi mà mọi buổi phỏng vấn system design về đặt chỗ đều hỏi: **khi vài trăm người cùng đặt một chuyến, làm sao không bán trùng, không deadlock, không từ chối oan, và vẫn đủ nhanh?**

Mọi câu SQL trong bài đã chạy thử trên PostgreSQL 16 với dữ liệu 6.480 chuyến và 1,17 triệu dòng ghế, có kịch bản đồng thời bằng `pgbench` và các phiên `psql` chạy song song; phần MySQL đã chạy thử trên MySQL 8.4.

Nên đọc trước: [phần 1](/posts/thiet-ke-database-dat-ve-may-bay) (schema), và [transaction và locking](/posts/transaction-isolation-locking) (isolation level, khoá dòng, MVCC).

## 1. Vì sao "đọc rồi mới ghi" bán trùng

Cách viết tự nhiên nhất là đọc, kiểm tra trong Java, rồi ghi:

```java
// SAI dưới tải đồng thời
Inventory inv = repo.find(flightId, "ECONOMY");          // booked = 175, sell_limit = 176
if (inv.booked() + qty <= inv.sellLimit()) {             // hai request cùng thấy 175 + 1 <= 176
    repo.setBooked(flightId, "ECONOMY", inv.booked() + qty);   // cả hai cùng ghi 176
}
```

Hai request đọc cùng một giá trị, cùng qua `if`, cùng ghi. Kết quả không chỉ là bán vượt mà còn là **lost update**: cả hai ghi `176`, nên số liệu nói đã bán 176 trong khi thực tế có 177 vé. `@Transactional` không cứu được: ở READ COMMITTED (mặc định của PostgreSQL) hay REPEATABLE READ (mặc định của MySQL), câu SELECT thường không khoá gì cả.

Có ba cách đúng, và phần còn lại của bài là khi nào dùng cách nào:

1. **Gộp kiểm tra vào câu ghi** (conditional update), rồi đếm số dòng bị ảnh hưởng.
2. **Khoá trước khi đọc** (`SELECT ... FOR UPDATE`), có thể kèm `SKIP LOCKED` khi "dòng nào cũng được".
3. **Phát hiện xung đột lúc ghi** (khoá lạc quan bằng `version`), hợp khi tranh chấp thấp.

:::pitfall[Check-then-act trong một @Transactional vẫn bán trùng]{level=mid}
Bọc "SELECT số ghế đã bán, kiểm tra trong Java, UPDATE giá trị mới" trong `@Transactional` không làm nó an toàn: ở READ COMMITTED của PostgreSQL và REPEATABLE READ của MySQL, câu SELECT thường không khoá dòng, nên hai transaction cùng đọc `booked = 175`, cùng qua điều kiện, cùng ghi `176`. Kết quả là bán vượt và mất luôn một lượt cập nhật. Đưa điều kiện vào câu ghi (`UPDATE ... SET booked = booked + :q WHERE ... AND booked + :q <= sell_limit`, rồi kiểm tra số dòng), hoặc khoá dòng trước khi đọc bằng `SELECT ... FOR UPDATE`.
:::

## 2. Bộ đếm: conditional update và dòng nóng

```sql
UPDATE flight_inventory
SET    booked = booked + :q
WHERE  flight_id = :flightId AND fare_class = :fareClass
  AND  booked + :q <= sell_limit
RETURNING booked;
-- 0 dòng: hết chỗ để bán. 1 dòng: đã giữ q chỗ.
```

Với mô hình bộ đếm, một câu UPDATE có điều kiện như trên là đủ, không cần `SELECT ... FOR UPDATE` trước. Lý do câu này đúng dưới đồng thời: ở READ COMMITTED của PostgreSQL, khi UPDATE gặp dòng vừa bị transaction khác sửa, nó chờ transaction đó kết thúc, rồi **đánh giá lại điều kiện WHERE trên phiên bản mới** của dòng (cơ chế EvalPlanQual). Ở MySQL InnoDB, UPDATE luôn là "current read" trên phiên bản mới nhất đã commit, kể cả ở REPEATABLE READ mặc định. Chi tiết hơn về hai cơ chế này ở [transaction và locking](/posts/transaction-isolation-locking).

### 2.1. Dòng nóng: bộ đếm chịu được bao nhiêu

Với bộ đếm, mọi transaction đặt vé của cùng chuyến và hạng phải lần lượt giữ khoá ghi trên **cùng một dòng** cho tới khi commit. Thông lượng tối đa trên dòng đó xấp xỉ `1 / thời gian giữ khoá`. Transaction chỉ có một câu UPDATE rồi commit ngay (vài trăm micro giây đến 1–2 ms) thì được hàng trăm tới hàng nghìn lượt mỗi giây. Nhưng nếu trong transaction còn gọi tính giá, gọi dịch vụ khác, hoặc gửi email, mỗi lượt giữ khoá 200 ms là trần chỉ còn **5 lượt mỗi giây** cho cả chuyến.

Khi chạy thử trên laptop, 32 client cùng bắn 640 lượt đặt (mỗi lượt 1–3 ghế) vào một bộ đếm có `capacity = 168`, `overbook_rate = 0.05`: kết thúc với `booked = 176 = sell_limit`, tổng số ghế của các lượt thành công đúng bằng 176, không lượt nào vượt. Con số tps đo được trong bài thử tí hon này không có ý nghĩa cho production; điều có ý nghĩa là tính đúng.

:::pitfall[Làm việc chậm bên trong transaction đang giữ khoá dòng bộ đếm]{level=senior}
Với bảng ghế trống dạng bộ đếm, mọi lượt đặt của cùng một chuyến xếp hàng trên một khoá dòng. Thông lượng của chuyến đó xấp xỉ 1 chia cho thời gian giữ khoá: giữ 2 ms thì được khoảng 500 lượt/giây, giữ 200 ms vì gọi dịch vụ giá, gọi cổng thanh toán hay gửi email trong cùng transaction thì chỉ còn khoảng 5 lượt/giây, và hàng chờ khoá kéo theo cạn connection pool. Quy tắc: tính toán và gọi bên ngoài **trước** transaction; transaction chỉ chứa câu UPDATE có điều kiện và các INSERT liên quan; tác dụng phụ đi qua outbox sau khi commit. Đặt `lock_timeout` để request chờ quá lâu thất bại nhanh thay vì treo.
:::

## 3. Hệ thống tự xếp ghế: `FOR UPDATE SKIP LOCKED`

Khách không chọn ghế, chỉ cần "2 ghế phổ thông bất kỳ". Nếu mọi request cùng `SELECT ... LIMIT 2 FOR UPDATE` thì tất cả nhắm vào **hai ghế đầu tiên**, xếp hàng chờ nhau, rồi phần lớn phải đọc lại. `SKIP LOCKED` cho mỗi transaction bỏ qua các dòng đang bị khoá và lấy các ghế kế tiếp:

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

Ứng dụng phải đếm kết quả: ít hơn `n` dòng thì rollback cả transaction, vì đoàn 2 người không muốn chỉ 1 người có ghế. Khi chạy thử 32 client đặt 160 lượt mỗi lượt 2 ghế vào khoang thương gia 12 ghế: đúng 6 lượt thành công, mỗi lượt đúng 2 ghế, 154 lượt bị từ chối sạch sẽ, không ghế nào bị giữ hai lần.

:::pitfall[SKIP LOCKED có thể báo hết ghế trong khi vẫn còn ghế]{level=senior}
`SKIP LOCKED` bỏ qua cả những dòng đang bị khoá bởi transaction **chưa biết sẽ commit hay rollback**. Nếu chuyến còn đúng 2 ghế và transaction A đang khoá cả hai rồi sau đó rollback (thanh toán lỗi, timeout, validate thất bại), transaction B chạy đúng lúc đó không thấy ghế nào và trả "hết chỗ", dù một giây sau hai ghế lại trống. Đã chạy thử trên PostgreSQL 16: B nhận kết quả rỗng trong lúc A đang giữ, C chạy sau khi A rollback lấy được cả hai ghế. Cách xử lý: khi `SKIP LOCKED` trả thiếu, kiểm tra bằng một câu đếm không khoá (`count(*)` các ghế `AVAILABLE` hoặc `HELD` chưa hết hạn) để phân biệt "hết thật" với "đang bị giữ tạm", và trả cho người dùng "đang có người giữ chỗ, thử lại sau ít giây" thay vì "hết vé".
:::

Kế hoạch thực thi của câu chọn ghế cho thấy một chi tiết thú vị:

```text
Limit
  -> LockRows
       -> Index Scan using seat_avail_free_idx on seat_availability
            Index Cond: ((flight_id = 100) AND (fare_class = 'ECONOMY'))
            Filter: (status = 'AVAILABLE')
```

:::til[Câu FOR UPDATE trên partial index vẫn lọc lại điều kiện trạng thái]{level=senior}
Partial index `WHERE status = 'AVAILABLE'` chỉ chứa ghế trống, vậy mà EXPLAIN của `SELECT ... WHERE status = 'AVAILABLE' ... FOR UPDATE SKIP LOCKED` vẫn có dòng `Filter: (status = 'AVAILABLE')`. Lý do: index có thể trỏ tới phiên bản dòng đã cũ, và khi khoá được dòng (nút `LockRows`), PostgreSQL phải kiểm tra lại điều kiện trên **phiên bản mới nhất** của dòng (EvalPlanQual) vì một transaction khác có thể vừa đổi ghế sang `HELD` và commit. Nhờ lần kiểm tra lại này mà câu chọn ghế không bao giờ trả về ghế vừa bị người khác giữ, dù index chưa kịp phản ánh thay đổi.
:::

## 4. Khách tự chọn ghế: khoá theo thứ tự cố định

Khách chọn đúng 10A và 10B. Cách viết hay gặp là vòng lặp: với mỗi ghế khách bấm, chạy một câu UPDATE. Nếu khách thứ nhất bấm 10A rồi 10B, còn khách thứ hai bấm 10B rồi 10A, hai transaction khoá chéo nhau:

```text
T1: UPDATE ... seat_code = '10A'   -- khoá 10A
T2: UPDATE ... seat_code = '10B'   -- khoá 10B
T1: UPDATE ... seat_code = '10B'   -- chờ T2
T2: UPDATE ... seat_code = '10A'   -- chờ T1 → ERROR: deadlock detected
```

Chạy thử thật trên PostgreSQL 16: sau khoảng 1 giây (`deadlock_timeout` mặc định), một transaction bị huỷ với `deadlock detected`, transaction kia thắng. Không mất dữ liệu, nhưng người dùng thấy lỗi 500 nếu không có retry. Sửa bằng cách khoá **tất cả ghế cần giữ trong một câu, theo thứ tự cố định**, rồi mới cập nhật có điều kiện:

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

Chạy thử với hai khách chọn `{10C,10D}` và `{10D,10C}` cùng lúc: không còn deadlock; transaction thứ hai chờ, rồi `FOR UPDATE` trả về trạng thái mới nhất là `HELD`, UPDATE cập nhật 0 dòng, ứng dụng rollback và báo cho khách chọn lại.

:::pitfall[Khoá ghế lần lượt theo thứ tự khách bấm gây deadlock]{level=senior}
Giữ nhiều ghế bằng vòng lặp "mỗi ghế một câu UPDATE theo thứ tự người dùng chọn" sẽ deadlock khi hai khách chọn cùng cặp ghế theo thứ tự ngược nhau: T1 khoá 10A rồi chờ 10B, T2 khoá 10B rồi chờ 10A. PostgreSQL phát hiện sau `deadlock_timeout` (mặc định 1 giây) và huỷ một transaction; MySQL InnoDB phát hiện gần như ngay và rollback transaction nhỏ hơn. Cách sửa: khoá toàn bộ ghế trong **một** câu `SELECT ... WHERE seat_code = ANY(:seats) ORDER BY seat_code FOR UPDATE`, sau đó UPDATE có điều kiện `status = 'AVAILABLE'` và so số dòng. Vẫn nên có retry cho lỗi deadlock (SQLSTATE `40P01` ở PostgreSQL, lỗi 1213 ở MySQL) vì các đường code khác có thể khoá theo thứ tự khác.
:::

## 5. Hết hạn giữ chỗ

Ghế `HELD` có `held_until`. Có hai cách trả ghế khi khách không thanh toán:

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

:::tradeoff[Trả ghế hết hạn bằng job định kỳ hay coi là trống ngay khi đọc]{level=mid}
- **Job định kỳ**: câu đọc và index đơn giản (chỉ `status = 'AVAILABLE'`), nhưng ghế hết hạn vẫn "bị giữ" tới lần chạy kế tiếp (tới 1 phút), và job phải chạy an toàn khi có nhiều instance (conditional update như trên là đủ, xem [Cron job](/posts/cron-job)).
- **Hết hạn lười khi đọc**: ghế trống lại đúng giây hết hạn, không phụ thuộc job; nhưng mọi câu đọc và câu giữ ghế phải nhớ điều kiện kép, partial index `WHERE status = 'AVAILABLE'` không còn phủ hết, và dễ có một đường code quên.
- Thực tế hay dùng **cả hai**: điều kiện lười ở câu giữ ghế để không từ chối oan, và job dọn để trạng thái trong bảng gọn và báo cáo đúng. Lưu ý quan trọng: trước khi trả ghế của booking đang chờ thanh toán, phải chắc rằng không có giao dịch thanh toán đang bay (xem [bài tích hợp cổng thanh toán](/posts/tich-hop-cong-thanh-toan-vnpay)).
:::

## 6. Gọi từ Spring Boot 3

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

Đoạn Java này minh hoạ cách gọi và chưa được chạy trong bài (SQL bên trong thì đã chạy thử trực tiếp trên PostgreSQL). Truyền mảng Java vào `ANY(:s)` cần driver PostgreSQL hỗ trợ `String[]` như tham số mảng; với MySQL thì dùng `IN (:s)` với `List`.

Các hàm SQL này nên nằm sau một repository của context bán vé, còn quy tắc "giữ tối đa 10 phút, hết hạn thì nhả ghế" nằm trong aggregate booking; cách chia bounded context (Booking, Flight, Payment) và cây package cho chính bài toán này có ở [DDD và cấu trúc package](/posts/ddd-va-cau-truc-package).

## 7. Khác biệt khi dùng MySQL 8

| Điểm | PostgreSQL 16 | MySQL 8.4 |
| --- | --- | --- |
| `SKIP LOCKED`, `NOWAIT` | Có | Có (từ 8.0.1), đã chạy thử |
| Partial index `WHERE status = 'AVAILABLE'` | Có | Không có; dùng index ghép `(flight_id, status, fare_class, seat_code)` |
| Chọn và cập nhật trong một câu (CTE `FOR UPDATE SKIP LOCKED` + UPDATE) | Có | Không cho subquery đọc chính bảng đang UPDATE (lỗi 1093); cách đơn giản, đã chạy thử: `SELECT ... FOR UPDATE SKIP LOCKED` rồi `UPDATE ... WHERE seat_code IN (...)` trong cùng transaction |
| CHECK constraint | Có | Được thực thi từ 8.0.16 (trước đó bị bỏ qua âm thầm); đã chạy thử `booked <= sell_limit` bị từ chối |
| Cột sinh `STORED` | Có | Có |
| UPDATE có điều kiện dưới đồng thời | Đánh giá lại WHERE trên phiên bản mới | Current read, cũng an toàn; cẩn thận gap lock khi WHERE theo khoảng |
| Index cho khoá ngoại | **Không tự tạo** | InnoDB tự tạo nếu chưa có |

## 8. Chọn kỹ thuật nào, và các lớp phòng thủ

:::tradeoff[Giữ chỗ bằng conditional update, khoá bi quan, khoá lạc quan hay Redis]{level=senior}
- **Conditional update** (`UPDATE ... WHERE booked + q <= sell_limit` hoặc `WHERE status = 'AVAILABLE'`, rồi đếm số dòng): một câu, không đọc trước, giữ khoá ngắn nhất. Lựa chọn mặc định cho cả bộ đếm và ghế chọn sẵn.
- **Khoá bi quan** (`SELECT ... FOR UPDATE` rồi quyết định trong Java): cần khi logic kiểm tra quá phức tạp để viết trong WHERE; nhớ `ORDER BY` để khoá theo thứ tự cố định, và giữ transaction ngắn.
- **`SKIP LOCKED`**: chỉ hợp khi "dòng nào cũng được" (tự xếp ghế, hàng đợi công việc); với "đúng ghế này" thì vô nghĩa.
- **Khoá lạc quan bằng `version`**: tốt khi tranh chấp thấp (sửa thông tin booking); tệ với bộ đếm nóng vì hàng trăm request cùng retry.
- **Giữ chỗ trên Redis** (DECR hoặc Lua có TTL) trước, ghi DB sau: chịu được flash sale cỡ chục nghìn lượt/giây, đổi lại hai nguồn sự thật phải đối soát. Chỉ đáng khi đo được DB là nút thắt.
:::

Nếu giữ chỗ trên Redis thì Redis vẫn không được là nguồn sự thật của lượt giữ: replication bất đồng bộ nên một lệnh DECR đã trả "OK" có thể mất khi failover, và RDB/AOF tuỳ cấu hình còn mất thêm vài giây dữ liệu khi restart. DB phải có tiếng nói cuối, Redis chỉ là lớp chắn tải; Redis mất gì trong từng trường hợp có ở [Redis: persistence, replication, Sentinel và Cluster](/posts/redis-persistence-replication-cluster).

Không lớp nào đủ một mình, vì luôn có batch job, script sửa tay hay một đường code mới đi vòng qua service. Một hệ thống đặt chỗ đáng tin có ba lớp:

| Lớp | Cơ chế | Chặn được |
| --- | --- | --- |
| Ứng dụng | Conditional update hoặc khoá theo thứ tự, so số dòng | Gần như mọi trường hợp đồng thời |
| Schema | Khoá chính `(flight_id, seat_code)`, CHECK nối trạng thái với `booking_id`, `CHECK (booked <= sell_limit)`, unique index một phần trên vé còn hiệu lực ([phần 3](/posts/dat-ve-may-bay-booking-ledger-lich-su)) | Bug trong code, script sửa tay |
| Vận hành | Truy vấn đối soát định kỳ + cảnh báo | Sai lệch giữa các bảng mà ràng buộc không diễn tả được |

Khi thứ cần giữ là một khoảng thời gian chứ không phải một dòng (phòng theo đêm, phòng họp theo khung giờ), `UNIQUE` không diễn tả được "không chồng lấn". PostgreSQL làm được việc đó ở tầng schema bằng exclusion constraint trên GiST (`EXCLUDE USING gist (room_id WITH =, during WITH &&)`), xem [Các loại index ngoài B-tree](/posts/cac-loai-index-gin-gist-lsm-bitmap).

Ví dụ truy vấn đối soát: ghế `BOOKED` mà không có vé còn hiệu lực, hoặc bộ đếm lệch so với số vé đã xuất:

```sql
SELECT sa.flight_id, sa.seat_code
FROM   seat_availability sa
LEFT JOIN ticket t ON t.flight_id = sa.flight_id AND t.seat_code = sa.seat_code
                  AND t.status IN ('ISSUED', 'USED')
WHERE  sa.status = 'BOOKED' AND t.ticket_id IS NULL
  AND  sa.flight_id IN (SELECT flight_id FROM flight WHERE departure_time > now());
```

Muốn xem các lựa chọn này được đo cạnh nhau (naive, `FOR UPDATE`, conditional update, version, Redis lock có và không có fencing token) trên một chuyến 100 ghế với 400 request đồng thời, xem bài [Optimistic hay pessimistic locking](/posts/optimistic-va-pessimistic-locking).

## Bài tập

### Bài 1: Chọn ghế an toàn

Đề: viết service "giữ các ghế khách chọn" sao cho không deadlock, không giữ nửa vời, và báo đúng lỗi khi ghế vừa bị người khác lấy.

Lời giải: xem mục 4 và 6: sắp xếp và loại trùng danh sách ghế; `SELECT ... ORDER BY seat_code FOR UPDATE`; UPDATE có điều kiện `status = 'AVAILABLE'`; so số dòng; sai thì ném exception để rollback và trả `409 Conflict`. Senior thêm: retry một lần cho lỗi deadlock hoặc serialization; `lock_timeout` vài giây; metric số lượt 409 theo chuyến để phát hiện chuyến nóng.

### Bài 2: Job trả ghế chạy trên nhiều instance

Đề: service chạy 4 pod, mỗi pod có `@Scheduled` trả ghế hết hạn mỗi phút. Có lúc vài chục nghìn ghế hết hạn cùng lúc (một đợt khuyến mãi bị bỏ dở). Viết câu SQL sao cho các pod không chặn nhau, mỗi lượt chạy giữ khoá ngắn, và không trả một ghế hai lần.

Lời giải: xử lý theo lô, mỗi lô lấy ghế bằng `SKIP LOCKED` để các pod chia nhau:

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

Lặp tới khi trả về 0 dòng, mỗi lô một transaction. Hai pod chạy cùng lúc lấy hai lô khác nhau; điều kiện `status = 'HELD'` được kiểm tra lại sau khi khoá nên không có ghế nào bị trả hai lần. Partial index `(held_until) WHERE status = 'HELD'` giữ câu chọn lô rẻ. Senior thêm: nếu bảng dùng bộ đếm thay vì từng ghế, trả chỗ là `UPDATE flight_inventory SET booked = booked - :q`, phải gắn với việc chuyển booking sang `EXPIRED` trong cùng transaction (conditional update trên trạng thái booking) để không trừ hai lần; và không trả chỗ của booking đang có thanh toán dở dang ([bài cổng thanh toán](/posts/tich-hop-cong-thanh-toan-vnpay)).

### Bài 3: Báo "hết vé" hay "thử lại"

Đề: tự xếp ghế bằng `SKIP LOCKED` trả thiếu ghế. Viết câu kiểm tra để phân biệt hết thật với đang bị giữ tạm.

Lời giải:

```sql
SELECT count(*) FILTER (WHERE status = 'AVAILABLE')                       AS free_now,
       count(*) FILTER (WHERE status = 'HELD' AND held_until > now())       AS held_temporarily
FROM   seat_availability
WHERE  flight_id = :flightId AND fare_class = :fareClass;
```

Câu này không khoá gì (đọc snapshot), nên không bị chặn. `free_now >= n` nghĩa là ghế đang bị khoá bởi transaction chưa kết thúc: retry sau vài trăm mili giây có jitter. `free_now + held_temporarily >= n` nghĩa là có thể trống lại khi người khác bỏ dở: báo "đang có người giữ chỗ". Chỉ khi cả hai đều nhỏ hơn `n` mới báo hết vé.

## Câu hỏi phỏng vấn

### Junior

:::interview[Check-then-act là gì và vì sao nó sai khi đồng thời?]{level=junior}
Đọc trạng thái, kiểm tra điều kiện trong code, rồi ghi dựa trên giá trị đã đọc. Giữa lúc đọc và lúc ghi, request khác có thể đã đổi dữ liệu, nên hai request cùng qua điều kiện và cùng ghi: bán trùng và mất cập nhật. Sửa bằng cách đưa điều kiện vào câu ghi và kiểm tra số dòng, hoặc khoá dòng trước khi đọc.
:::

### Mid

:::interview[Viết câu SQL giữ chỗ cho bộ đếm sao cho đúng khi đồng thời]{level=mid}
`UPDATE flight_inventory SET booked = booked + :q WHERE flight_id = :f AND fare_class = :c AND booked + :q <= sell_limit`, rồi kiểm tra số dòng: 1 là giữ được, 0 là hết. Không SELECT trước rồi mới UPDATE (check-then-act). Đúng vì PostgreSQL đánh giá lại WHERE trên phiên bản mới sau khi chờ khoá, còn MySQL UPDATE là current read.
:::

:::interview[SKIP LOCKED dùng khi nào, và cạm bẫy của nó?]{level=mid}
Khi "dòng nào cũng được": tự xếp ghế, hàng đợi công việc nhiều worker. Mỗi transaction bỏ qua dòng đang bị khoá thay vì chờ, nên không xếp hàng trên cùng vài dòng đầu. Cạm bẫy: nó bỏ qua cả dòng bị khoá bởi transaction sắp rollback, nên có thể báo hết chỗ trong khi lát nữa còn chỗ; cần kiểm tra lại bằng câu đếm không khoá. Không dùng cho "đúng ghế 12A".
:::

:::interview[Hai khách cùng chọn hai ghế giống nhau, làm sao không deadlock?]{level=mid}
Khoá tất cả ghế cần giữ trong một câu với thứ tự cố định (`ORDER BY seat_code FOR UPDATE`), sau đó UPDATE có điều kiện `status = 'AVAILABLE'` và so số dòng. Khoá lần lượt theo thứ tự khách bấm sẽ khoá chéo. Vẫn giữ retry cho lỗi deadlock vì đường code khác có thể khoá khác thứ tự.
:::

### Senior

:::interview[Chuyến bay dịp Tết có vài trăm người cùng đặt. Thiết kế của bạn chịu thế nào?]{level=senior}
Tải dồn vào một chuyến nên vấn đề là tranh chấp, không phải tổng thông lượng. Giữ transaction giữ chỗ cực ngắn (chỉ UPDATE có điều kiện và INSERT, tính giá và gọi ngoài trước đó, tác dụng phụ qua outbox), đặt `lock_timeout`. Với mô hình ghế, tranh chấp rải theo ghế; tự xếp ghế dùng SKIP LOCKED. Với bộ đếm, trần xấp xỉ 1 chia thời gian giữ khoá; nếu đo thấy chưa đủ thì giữ chỗ trước trên Redis có TTL rồi ghi DB, hoặc hàng đợi ảo trước trang đặt vé. Đo bằng load test trên đúng một chuyến, không phải trải đều.
:::

:::interview[Bạn sẽ đảm bảo không bao giờ bán một ghế cho hai người bằng những lớp nào?]{level=senior}
Lớp ứng dụng: UPDATE có điều kiện trên trạng thái và so số dòng. Lớp schema: khoá chính `(flight_id, seat_code)` trên bảng ghế trống, CHECK gắn trạng thái với `booking_id`, và unique index một phần `(flight_id, seat_code)` trên bảng vé cho các vé còn hiệu lực. Lớp vận hành: truy vấn đối soát định kỳ tìm ghế có hai vé hoặc vé không khớp trạng thái ghế, có cảnh báo. Không tin một lớp duy nhất vì sẽ có batch job hay script sửa tay đi vòng qua code.
:::

:::interview[Khi nào bạn chấp nhận hết hạn giữ chỗ bằng job định kỳ, khi nào cần chính xác tới giây?]{level=senior}
Job mỗi phút đơn giản, index gọn, chấp nhận được khi một ghế "bị giữ thêm" tối đa một phút không đáng kể. Khi chuyến đang cháy vé hoặc giữ chỗ ngắn (vài phút), thêm điều kiện lười "HELD nhưng held_until < now() coi như trống" ở câu giữ ghế để không từ chối oan. Dù cách nào, trước khi trả chỗ của booking chờ thanh toán phải kiểm tra không có thanh toán đang bay, nếu không sẽ có khách trả tiền cho ghế đã bán cho người khác.
:::

:::interview[Vì sao UPDATE có điều kiện vẫn đúng ở READ COMMITTED, dù không có khoá trước?]{level=senior}
UPDATE tự khoá dòng nó sửa. Ở PostgreSQL, nếu dòng đang bị transaction khác sửa, UPDATE chờ transaction đó kết thúc rồi đánh giá lại WHERE trên phiên bản mới (EvalPlanQual): nếu điều kiện không còn đúng, dòng bị bỏ qua và số dòng ảnh hưởng là 0. Ở MySQL InnoDB, UPDATE luôn đọc phiên bản mới nhất đã commit (current read) và khoá nó. Vì kiểm tra và ghi nằm trong một câu trên phiên bản mới nhất, không có khe hở giữa đọc và ghi. Ở SERIALIZABLE hay REPEATABLE READ của PostgreSQL thì thay vì đánh giá lại, transaction nhận lỗi serialization và phải retry.
:::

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

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
