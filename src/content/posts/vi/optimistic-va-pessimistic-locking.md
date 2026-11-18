---
title: "Optimistic hay pessimistic locking: đo trên bài đặt vé 100 ghế"
description: "Pessimistic, optimistic (version), conditional update và Redis lock kèm fencing token, đo trên bài đặt vé 100 ghế với 400 request đồng thời trên MySQL 8.4: cái nào đúng, cái nào nhanh, cái nào từ chối oan; kèm best practice khoá và bốn điều kiện deadlock."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [optimistic-locking, pessimistic-locking, conditional-update, fencing-token, deadlock]
---

> Cụm bài **Transaction và locking chuyên sâu**: [1. Transaction từ bên trong](/posts/transaction-ben-trong-mvcc-undo-log) · [2. Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim) · [3. Lock trong InnoDB](/posts/innodb-lock-va-data-locks) · **4. Optimistic, pessimistic và bài đặt vé**

[Phần 3](/posts/innodb-lock-va-data-locks) cho thấy InnoDB khoá gì cho từng câu lệnh. Phần này trả lời câu hỏi thực tế hơn: **khi nhiều request cùng sửa một dòng, nên khoá thế nào?** Khoá trước (pessimistic), phát hiện xung đột lúc ghi (optimistic), gộp kiểm tra vào câu ghi (conditional update), hay xếp hàng bằng distributed lock?

Thay vì tranh luận, mình đo tất cả trên một bài tập: chuyến bay 100 ghế, 400 request đặt vé đồng thời từ 32 thread, MySQL 8.4.11 và Redis 7 trong Docker, Java 21 + JDBC. Nên đọc trước [phần 3](/posts/innodb-lock-va-data-locks) (lock và contention) và bài [transaction, isolation level và locking](/posts/transaction-isolation-locking) (retry đúng cách).

## 1. Pessimistic và optimistic locking

**Pessimistic** ("bi quan", giả định sẽ có xung đột): khoá trước khi làm. `SELECT ... FOR UPDATE`/`FOR SHARE` trong database, `synchronized` hay `ReentrantLock` trong Java.

**Optimistic** ("lạc quan", giả định hiếm xung đột): không khoá khi đọc, chỉ **phát hiện** xung đột lúc ghi bằng compare-and-swap trên một cột `version`:

```sql
SELECT available_seats, version FROM flight WHERE id = 1;          -- 100, version 7
UPDATE flight SET available_seats = 99, version = version + 1
WHERE id = 1 AND version = 7;                                      -- 1 dòng: thắng; 0 dòng: có người sửa trước
```

Với JPA chỉ cần một field `@Version`; Hibernate tự thêm `AND version = ?` vào câu `UPDATE` và ném `OptimisticLockException` (Spring dịch thành `ObjectOptimisticLockingFailureException`) khi 0 dòng bị ảnh hưởng.

:::tradeoff[Optimistic hay pessimistic: chọn theo mức contention, không theo sở thích]{level=senior}
| | Pessimistic (`FOR UPDATE`) | Optimistic (`version`) |
| --- | --- | --- |
| Khi xung đột | Người sau **chờ** | Người sau **thất bại**, phải đọc lại và thử lại |
| Hợp với | Contention cao, mỗi lần thử lại tốn kém | Contention thấp, đọc nhiều ghi ít |
| Chi phí khi không có xung đột | Vẫn trả giá giữ lock | Gần như bằng 0 |
| Giữ qua nhiều request HTTP | Không (lock chết theo transaction) | Có (gửi `version` cho client, như ETag) |
| Rủi ro | Deadlock, pool cạn khi giữ lock lâu | Retry storm khi contention cao, người dùng bị từ chối dù còn hàng |

Trên bài đặt vé (phần Bài tập), dòng `flight` là dòng nóng: optimistic tốn 1.028 lần retry và 176 trên 400 request bỏ cuộc sau 5 lần thử, trong khi pessimistic không retry lần nào. Với bộ đếm, lựa chọn tốt nhất lại không phải cả hai: câu `UPDATE` có điều kiện vừa đúng vừa nhanh nhất.
:::

:::pitfall[Optimistic locking không có nghĩa là không có lock và không bao giờ deadlock]{level=senior}
Câu `UPDATE ... WHERE version = ?` vẫn lấy X lock trên dòng và giữ tới khi commit, như mọi câu `UPDATE`. "Không khoá" chỉ đúng ở giai đoạn đọc và suy nghĩ. Nếu một transaction cập nhật **nhiều** dòng có version (ví dụ hai chặng bay nối chuyến) theo thứ tự khác nhau ở hai request, deadlock vẫn xảy ra y như pessimistic. Quy tắc khoá theo thứ tự cố định vẫn áp dụng.
:::

:::pitfall[Dùng timestamp thay version cho optimistic locking dễ bỏ lọt xung đột]{level=mid}
Slide ghi "timestamp: không khuyến khích", và lý do là: cột `TIMESTAMP`/`DATETIME` mặc định chỉ chính xác tới giây, hai lần cập nhật trong cùng một giây cho cùng giá trị nên xung đột không bị phát hiện; nếu ứng dụng tự gán thời gian thì đồng hồ các máy lệch nhau, thậm chí chạy lùi khi đồng bộ NTP. Số nguyên `version` tăng dần không có những vấn đề đó. Timestamp chỉ chấp nhận được khi database tự gán với độ chính xác micro giây và hệ thống chấp nhận rủi ro nhỏ còn lại.
:::

Slide cũng nhắc: **lock của database khác lock của ngôn ngữ lập trình**. `synchronized` chỉ có tác dụng trong một JVM; chạy hai instance sau load balancer là hai lock độc lập, và race condition quay lại. Dữ liệu dùng chung trong database thì phải khoá trong database (hoặc dùng distributed lock).

## 2. Các best practice, giải thích từng ý

- **Trừ trước, cộng sau.** Trong chuyển tiền, bước trừ có điều kiện (`amount >= x`) chạy đầu tiên: không đủ tiền thì dừng trước khi chạm vào tài khoản nhận, ít lock bị giữ vô ích hơn, và không có lúc nào tiền "xuất hiện" ở B trước khi rời A.
- **Khoá qua khoá chính.** Như [phần 3](/posts/innodb-lock-va-data-locks) đo được: so sánh bằng trên khoá chính chỉ tạo một record lock ở cả RR và RC.
- **Tránh `UPDATE` lọc bằng index phụ không unique.** Nó tạo hai bộ khoá và gap lock ([phần 3](/posts/innodb-lock-va-data-locks)). Cách hay dùng: tìm khoá chính bằng `SELECT` thường, rồi `UPDATE ... WHERE id IN (...)`, nhưng **lặp lại điều kiện nghiệp vụ** trong `WHERE` vì dữ liệu có thể đã đổi giữa hai bước. Đây là tối ưu cho bảng nóng, không phải luật cấm.
- **Kiểm tra lock thật.** Trước khi đưa một câu lệnh vào luồng nóng, chạy nó trong transaction và đọc `data_locks`.
- **Ưu tiên optimistic** khi contention thấp (sửa hồ sơ, sửa đơn hàng chưa thanh toán).
- **Kết hợp distributed lock + optimistic locking.** Distributed lock (ví dụ Redis) xếp hàng các request **trước** khi chạm database, giảm xung đột và bảo vệ cả phần việc ngoài DB. Nhưng nó có thể hết hạn giữa chừng (GC pause, TTL ngắn, mạng chậm), nên cột `version` đóng vai **fencing token**: lớp chặn cuối cùng ở database. Bài tập đo đúng kịch bản này. Bài [review distributed lock bằng Redis](/posts/redis-distributed-lock-review) phân tích kỹ cách cài Redis lock.

:::pitfall["Trừ trước, cộng sau" không chống được deadlock]{level=senior}
Hai lệnh chuyển ngược chiều nhau, A→B và B→A, cùng làm theo quy tắc "trừ trước": T1 khoá A (trừ), T2 khoá B (trừ), rồi T1 xin B (cộng) còn T2 xin A (cộng): vòng chờ, InnoDB rollback một bên với lỗi 1213. Thứ chống deadlock là **khoá theo thứ tự cố định** (ví dụ khoá tài khoản có id nhỏ trước, bất kể chiều chuyển), phá điều kiện "chờ vòng tròn". "Trừ trước" là quy tắc về nghiệp vụ và lượng lock bị giữ, không phải về thứ tự lock.
:::

## Bài tập

### Bài 1: Đặt vé máy bay với nhiều cơ chế khoá

**Đề (diễn đạt lại):** cài chức năng đặt vé gồm hai bước: tạo booking và giảm số ghế còn lại của chuyến bay. Bản cơ bản dùng pessimistic locking trong database; bản nâng cao kết hợp optimistic locking (version) với distributed lock.

**Lời giải:** mình cài 7 chiến lược trên cùng một harness: chuyến bay 100 ghế, 400 request đặt 1 ghế, 32 thread, mỗi thread một connection riêng. Bất biến kiểm tra cuối: `số booking + ghế còn lại = 100` và `ghế còn lại >= 0`.

```java
// 2. Pessimistic: khoá dòng flight trong lúc quyết định
static Outcome pessimistic(Connection c, long flightId, long userId) throws SQLException {
    c.setAutoCommit(false);
    try {
        int available = queryInt(c, "SELECT available_seats FROM flight WHERE id = ? FOR UPDATE", flightId);
        if (available <= 0) { c.rollback(); return Outcome.SOLD_OUT; }
        update(c, "UPDATE flight SET available_seats = available_seats - 1 WHERE id = ?", flightId);
        update(c, "INSERT INTO booking(flight_id, user_id) VALUES (?, ?)", flightId, userId);
        c.commit();
        return Outcome.BOOKED;
    } catch (SQLException e) { c.rollback(); throw e; }
}

// 4. Optimistic: so version khi ghi, thử lại có giới hạn
static Outcome optimistic(Connection c, long flightId, long userId, int maxAttempts, long workMillis)
        throws SQLException, InterruptedException {
    c.setAutoCommit(false);
    for (int attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            int[] row = queryTwoInts(c, "SELECT available_seats, version FROM flight WHERE id = ?", flightId);
            int available = row[0], version = row[1];
            if (available <= 0) { c.rollback(); return Outcome.SOLD_OUT; }
            if (workMillis > 0) Thread.sleep(workMillis);          // tính giá, gọi dịch vụ chậm...
            int rows = update(c,
                "UPDATE flight SET available_seats = ?, version = version + 1 WHERE id = ? AND version = ?",
                available - 1, flightId, version);
            if (rows == 1) {
                update(c, "INSERT INTO booking(flight_id, user_id) VALUES (?, ?)", flightId, userId);
                c.commit();
                return Outcome.BOOKED;
            }
            c.rollback();                                           // có người thắng trước: đọc lại
            Thread.sleep(ThreadLocalRandom.current().nextLong(1, 5L * attempt));
        } catch (SQLException e) { c.rollback(); throw e; }
    }
    return Outcome.GAVE_UP;
}

// 5. Distributed lock (Redis) bọc ngoài, version làm fencing token
static Outcome lockedOptimistic(Connection c, Redis redis, long flightId, long userId,
                                long ttlMillis, long workMillis) throws Exception {
    String key = "lock:flight:" + flightId, token = UUID.randomUUID().toString();
    long deadline = System.currentTimeMillis() + 5_000;
    while (!redis.setNxPx(key, token, ttlMillis)) {                 // SET key token NX PX ttl
        if (System.currentTimeMillis() > deadline) return Outcome.GAVE_UP;
        Thread.sleep(ThreadLocalRandom.current().nextLong(1, 4));
    }
    try {
        return optimistic(c, flightId, userId, 5, workMillis);
    } finally {
        redis.releaseIfOwner(key, token);   // Lua: chỉ DEL nếu value vẫn là token của mình
    }
}
```

Ngoài ra có: (1) **naive**, đọc rồi ghi `available_seats = <giá trị đã đọc> - 1`; (3) **conditional**, `UPDATE flight SET available_seats = available_seats - 1 WHERE id = ? AND available_seats > 0` rồi xem affected rows; (6) Redis lock với TTL 5 ms nhưng phần việc mất 10 ms và **không** kiểm version; (7) như (6) nhưng có version. Client Redis là một lớp RESP tối giản tự viết (`SET ... NX PX` và một script Lua compare-and-delete).

Kết quả một lần chạy (số liệu dao động giữa các lần, xu hướng thì ổn định):

| Chiến lược | Booking | Ghế còn | Bất biến | Hết vé | Bỏ cuộc | Retry | Thời gian |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1. Naive đọc rồi ghi | **400** | 87 | **SAI** | 0 | 0 | 0 | 571 ms |
| 2. Pessimistic `FOR UPDATE` | 100 | 0 | đúng | 300 | 0 | 0 | 266 ms |
| 3. Conditional `UPDATE` | 100 | 0 | đúng | 300 | 0 | 0 | **203 ms** |
| 4. Optimistic (5 lần thử) | 100 | 0 | đúng | 124 | **176** | 1.028 | 484 ms |
| 5. Redis lock + optimistic | 100 | 0 | đúng | 300 | 0 | 0 | 472 ms |
| 6. Redis TTL 5 ms, không version | **311** | 0 | **SAI** | 89 | 0 | 0 | 1.997 ms |
| 7. Redis TTL 5 ms + version | 100 | 0 | đúng | 89 | 211 | 1.257 | 2.351 ms |

Phân tích:

- **Naive** bán 400 vé cho 100 ghế mà vẫn báo còn 87 ghế: vừa bán quá, vừa lost update trên bộ đếm. Transaction không giúp gì.
- **Pessimistic** đúng và đơn giản; 32 thread xếp hàng trên một dòng, nhưng mỗi lượt giữ lock rất ngắn.
- **Conditional update** đúng và nhanh nhất: kiểm tra và ghi nằm trong một câu, lock chỉ giữ trong thời gian câu `UPDATE` + `INSERT`. Với bộ đếm, đây là lựa chọn mặc định.
- **Optimistic** đúng nhưng tệ ở đây: dòng `flight` là dòng nóng, mỗi lượt thắng kéo theo ~31 lượt thua. 176 khách bị báo "thử lại sau" trong lúc **vẫn còn ghế** (chỉ 124 người nhận "hết vé" thật). Đúng như slide nói: optimistic cho contention thấp.
- **Redis lock + optimistic** đúng, không retry nào vì Redis đã xếp hàng trước, nhưng chậm gấp đôi conditional update và thêm một hệ thống phải vận hành. Đáng giá khi phần việc bên trong lock có cả thứ ngoài database (gọi hãng bay đối tác, giữ chỗ bên thứ ba).
- **Kịch bản 6 và 7** là lý do phải kết hợp: khi lock hết hạn trước khi việc xong, hai request cùng "giữ" lock; không có version thì bán 311 vé. Có version thì database chặn lại: 324 lần mình đếm được một request đang giữ lock (tưởng là độc quyền) vẫn bị version từ chối.

:::tradeoff[Đặt vé: chọn cơ chế nào cho bộ đếm ghế]{level=senior}
- **Bộ đếm một dòng (số ghế còn lại):** conditional `UPDATE ... WHERE available_seats > 0` là mặc định; đúng, nhanh nhất trong thí nghiệm, không retry. Pessimistic `FOR UPDATE` khi cần đọc nhiều thứ rồi mới quyết định trong cùng transaction.
- **Optimistic version:** dành cho thao tác ít tranh chấp (sửa thông tin hành khách, đổi ghế trong booking của chính mình), hoặc khi phải giữ "phiên bản" qua nhiều request HTTP. Trên dòng nóng nó sinh retry storm và từ chối oan.
- **Distributed lock:** khi đoạn cần độc quyền vượt ra ngoài database. Luôn kèm fencing token (version) ở nơi ghi cuối cùng, vì lock có TTL thì sẽ có lúc hết hạn giữa chừng.
- Khi một chuyến chịu tải vượt trần của một dòng nóng, đổi mô hình (mỗi ghế một dòng, giữ chỗ trước trên Redis, hàng đợi ảo) chứ không đổi kiểu lock. Bài [đặt vé máy bay: giữ ghế khi nhiều người cùng đặt](/posts/dat-ve-may-bay-giu-ghe-dong-thoi) đi sâu phần này.
:::

**Bản Spring Boot 3** của hai chiến lược chính (viết theo Spring Data JPA, chưa chạy; logic tương đương đã chạy bằng JDBC ở trên):

```java
public interface FlightRepository extends JpaRepository<Flight, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)              // SELECT ... FOR UPDATE
    @Query("select f from Flight f where f.id = :id")
    Optional<Flight> findForUpdate(@Param("id") long id);

    @Modifying
    @Query("update Flight f set f.availableSeats = f.availableSeats - 1 where f.id = :id and f.availableSeats > 0")
    int decrementIfAvailable(@Param("id") long id);    // conditional update
}

@Entity
class Flight {
    @Id Long id;
    int availableSeats;
    @Version int version;                               // optimistic: Hibernate thêm "and version = ?"
}
```

Retry cho optimistic phải bọc **ngoài** transaction (vòng lặp gọi `TransactionTemplate`, hoặc `@Retryable` trên một bean khác bọc method `@Transactional`), như bài [transaction và locking](/posts/transaction-isolation-locking) mục retry đã giải thích.

### Bài 2: Bốn điều kiện deadlock và cách tránh đơn giản

**Đề:** nêu bốn điều kiện để deadlock xảy ra và suy ra một cách tránh đơn giản.

**Lời giải:** deadlock cần đủ bốn điều kiện (Coffman): **loại trừ lẫn nhau** (lock chỉ một bên giữ), **giữ và chờ** (giữ lock này trong lúc xin lock khác), **không cưỡng đoạt** (không ai giật được lock khỏi tay bên kia), và **chờ vòng tròn**. Phá một điều kiện là đủ. Áp vào database:

| Điều kiện | Cách phá trong database |
| --- | --- |
| Chờ vòng tròn | **Khoá theo thứ tự cố định**: `SELECT ... WHERE id IN (?, ?) ORDER BY id FOR UPDATE`, chuyển tiền luôn khoá id nhỏ trước. Cách đơn giản nhất. |
| Giữ và chờ | Lấy mọi lock trong **một câu lệnh** ngay đầu transaction, hoặc dùng conditional update một câu thay vì đọc-khoá-ghi nhiều bước |
| Không cưỡng đoạt | Database tự làm: bộ phát hiện deadlock của InnoDB chọn một nạn nhân và rollback (lỗi 1213); `NOWAIT`/`lock_wait_timeout` cho bên chờ tự bỏ cuộc |
| Loại trừ lẫn nhau | MVCC: đọc thường không cần lock nên không tham gia deadlock |

Ví dụ đặt vé nối chuyến (hai chặng là hai dòng `flight`): khoá cả hai bằng một câu `ORDER BY id FOR UPDATE`, rồi trừ ghế cả hai; vẫn giữ vòng retry cho lỗi 1213 vì có thể có đoạn code khác khoá theo thứ tự khác. Bài [race condition, volatile và deadlock](/posts/race-condition-volatile-deadlock) áp cùng bốn điều kiện này cho lock trong Java.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao `synchronized` không giải được race condition khi ghi vào database?]{level=junior}
`synchronized` chỉ khoá trong một JVM. Chạy hai instance sau load balancer thì có hai lock độc lập, hai request vẫn cùng đọc và cùng ghi. Dữ liệu chung trong database phải được bảo vệ ở database (câu lệnh có điều kiện, `FOR UPDATE`, version) hoặc bằng distributed lock.
:::

:::interview[Pessimistic và optimistic locking khác nhau ở điểm cốt lõi nào?]{level=junior}
Pessimistic khoá trước khi làm, nên khi xung đột người sau **chờ**. Optimistic không khoá khi đọc, chỉ kiểm tra lúc ghi (thường bằng cột `version`), nên khi xung đột người sau **thất bại** và phải thử lại. Một bên trả giá bằng thời gian chờ, bên kia bằng công làm lại.
:::

### Mid

:::interview[Optimistic locking bằng cột version hoạt động thế nào?]{level=mid}
Đọc dòng kèm `version`. Khi ghi: `UPDATE ... SET ..., version = version + 1 WHERE id = ? AND version = ?` với version đã đọc. Một dòng bị ảnh hưởng nghĩa là thắng; 0 dòng nghĩa là có người sửa trước, phải đọc lại và thử lại (hoặc báo người dùng). Với JPA chỉ cần `@Version`, Hibernate ném `OptimisticLockException` khi 0 dòng.
:::

:::interview[Vì sao không nên dùng timestamp thay cho version trong optimistic locking?]{level=mid}
Cột thời gian thường chỉ chính xác tới giây, hai lần cập nhật trong cùng giây cho cùng giá trị nên xung đột bị bỏ lọt; nếu ứng dụng tự gán thì đồng hồ các máy lệch nhau và có thể chạy lùi. Số nguyên `version` tăng dần không có các vấn đề này.
:::

### Senior

:::interview[Khi nào chọn optimistic, khi nào chọn pessimistic? Cho ví dụ có số liệu.]{level=senior}
Theo mức contention. Contention thấp (sửa hồ sơ người dùng): optimistic gần như miễn phí. Contention cao (bộ đếm ghế của một chuyến): optimistic sinh retry storm; trong thí nghiệm 400 request trên 100 ghế, nó tốn hơn 1.000 lần retry và 176 request bỏ cuộc khi vẫn còn ghế, còn `FOR UPDATE` không retry lần nào. Với bộ đếm, conditional update một câu còn tốt hơn cả hai.
:::

:::interview[Vì sao cần cả distributed lock lẫn optimistic locking, không phải một trong hai?]{level=senior}
Distributed lock giảm xung đột và bảo vệ phần việc ngoài database, nhưng có TTL nên có thể hết hạn giữa chừng (GC pause, mạng chậm), lúc đó hai bên cùng tưởng mình giữ lock. Version ở database là fencing token: lần ghi của bên đã mất lock bị từ chối. Thí nghiệm với TTL ngắn hơn thời gian xử lý: không có version thì bán 311 vé cho 100 ghế, có version thì đúng 100.
:::

:::interview[Quy tắc "trừ trước, cộng sau" trong chuyển tiền có chống được deadlock không?]{level=senior}
Không. Hai lệnh ngược chiều A→B và B→A cùng trừ trước sẽ khoá A và B mỗi bên một cái, rồi chờ nhau: deadlock. "Trừ trước" giúp dừng sớm khi không đủ tiền và không để tiền xuất hiện ở bên nhận trước khi rời bên gửi. Chống deadlock cần khoá theo thứ tự cố định (id nhỏ trước), cộng vòng retry cho lỗi 1213.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| pessimistic locking | /ˌpes.əˈmɪs.tɪk ˈlɑː.kɪŋ/ | khoá bi quan | "Pessimistic locking makes the second request wait instead of fail." |
| optimistic locking | /ˌɑːp.təˈmɪs.tɪk ˈlɑː.kɪŋ/ | khoá lạc quan | "Optimistic locking detects the conflict at write time with a version check." |
| compare-and-swap | /kəmˈper ən swɑːp/ | so sánh rồi đổi | "The version column turns the update into a compare-and-swap." |
| retry storm | /ˈriː.traɪ stɔːrm/ | bão thử lại | "On a hot row, optimistic locking caused a retry storm." |
| fencing token | /ˈfen.sɪŋ ˈtoʊ.kən/ | mã chặn ghi của người giữ lock cũ | "The version acts as a fencing token when the distributed lock expires." |
| lock ordering | /lɑːk ˈɔːr.dɚ.ɪŋ/ | khoá theo thứ tự | "Lock ordering by account id breaks the circular wait." |
| lock contention | /lɑːk kənˈten.ʃən/ | tranh chấp khoá | "High lock contention on one row caps throughput no matter how many servers we add." |
| exclusive lock | /ɪkˈskluː.sɪv lɑːk/ | khoá ghi | "SELECT FOR UPDATE takes an exclusive lock until commit." |
| conditional update | /kənˈdɪʃ.ən.əl ˈʌp.deɪt/ | cập nhật có điều kiện | "For a seat counter, a conditional update beat both locking styles." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
