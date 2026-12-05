---
title: "Optimistic hay pessimistic locking: đo trên bài đặt vé 100 ghế"
description: "Pessimistic, optimistic (version), conditional update và Redis lock kèm fencing token, đo trên bài đặt vé 100 ghế với 400 request đồng thời trên MySQL 8.4: cái nào đúng, cái nào nhanh, cái nào từ chối oan; kèm best practice khoá và bốn điều kiện deadlock."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [optimistic-locking, pessimistic-locking, conditional-update, fencing-token, deadlock]
---

> Cụm bài **Transaction và locking chuyên sâu**: [1. Transaction từ bên trong](/posts/transaction-ben-trong-mvcc-undo-log) · [2. Transaction gây hại](/posts/transaction-gay-hai-va-cach-tim) · [3. Lock trong InnoDB](/posts/innodb-lock-va-data-locks) · **4. Optimistic, pessimistic và bài đặt vé**

:::summary
```mermaid
flowchart TD
  A{"Mức tranh chấp?"} -->|"Thấp"| B["Optimistic: kiểm version"]
  A -->|"Dòng nóng"| C["Pessimistic: người sau chờ"]
  A -->|"Bộ đếm ghế"| D["UPDATE có điều kiện"]
  A -->|"Việc ngoài DB, nhiều instance"| G["Distributed lock + version"]
```

- Pessimistic: khoá trước, người sau **chờ**. Optimistic: kiểm `version` lúc ghi, người sau **thất bại**, thử lại.
- Counter ghế: `UPDATE ... WHERE available_seats > 0` là mặc định, đúng và nhanh nhất (203 ms, 0 retry).
- Bẫy số 1: optimistic trên dòng nóng sinh retry storm, 176/400 khách bị từ chối **khi vẫn còn ghế**.
- Distributed lock có TTL, có lúc hết hạn giữa chừng: luôn kèm `version` làm fencing token (không có: 311 vé cho 100 ghế).
- Chống deadlock bằng khoá theo thứ tự cố định (id nhỏ trước), không phải "trừ trước, cộng sau".

**Đọc tiếp nếu:** bạn phải chọn cách khoá cho một counter tồn kho hay số ghế.
:::

::::sheet
### Pessimistic và optimistic
Khác nhau ở chỗ ai trả giá khi xung đột: **pessimistic** khoá trước nên người sau **chờ**; **optimistic** không khoá lúc đọc nên người sau **thất bại** và thử lại.

| | Pessimistic | Optimistic |
| --- | --- | --- |
| Cách làm | `SELECT ... FOR UPDATE` | Kiểm cột `version` lúc ghi |
| Hợp với | Dòng nóng, thử lại tốn kém | Ít contention, đọc nhiều |
| Rủi ro | Deadlock, cạn pool | Retry storm, từ chối oan |

### Optimistic chạy bằng version
Câu ghi là một phép **compare-and-swap** (so sánh rồi mới đổi): chỉ ghi khi `version` còn bằng giá trị đã đọc. JPA chỉ cần `@Version`.

```sql
UPDATE flight
SET available_seats = 99, version = version + 1
WHERE id = 1 AND version = 7;
-- 1 dòng: thắng
-- 0 dòng: có người sửa trước, thử lại
```

### Counter ghế dùng gì
Đo 100 ghế, 400 request đồng thời: **conditional update** (`WHERE available_seats > 0`) đúng và nhanh nhất, vì kiểm tra và ghi nằm trong một câu.

| Chiến lược | Kết quả | Thời gian |
| --- | --- | --- |
| Naive đọc rồi ghi | Bán 400 vé, sai | 571 ms |
| `FOR UPDATE` | Đúng, 0 retry | 266 ms |
| Conditional `UPDATE` | Đúng, 0 retry | 203 ms |
| Optimistic, 5 lần thử | 176 khách bị từ chối oan | 484 ms |

### Distributed lock cần fencing token
Lock Redis có **TTL** nên có thể hết hạn giữa chừng (GC pause, mạng chậm). `version` ở database là **fencing token**: chặn lần ghi của người đã mất lock.

```mermaid
flowchart TD
  A["A giữ lock Redis"] --> B["GC pause, TTL hết"]
  B --> C["B lấy lock, ghi trước"]
  C --> D["A tỉnh dậy, ghi tiếp"]
  D --> E{"Có version?"}
  E -->|"Không"| F["Bán 311 vé / 100 ghế"]
  E -->|"Có"| G["DB từ chối A, đúng 100"]
```

### Chống deadlock
Deadlock cần đủ bốn điều kiện Coffman; phá **chờ vòng tròn** là dễ nhất.

- Khoá theo thứ tự cố định: id nhỏ trước, bất kể chiều chuyển.
- Lấy mọi lock trong một câu: `ORDER BY id FOR UPDATE`.
- Vẫn giữ vòng retry cho lỗi 1213.
- "Trừ trước, cộng sau" là luật nghiệp vụ, không chống deadlock.

### Ghi nhớ
- Pessimistic: người sau chờ. Optimistic: người sau thất bại, thử lại.
- Counter một dòng: conditional `UPDATE` là mặc định.
- Distributed lock luôn kèm `version` ở nơi ghi cuối.
- `synchronized` chỉ khoá trong một JVM, không khoá database.
### Điểm phỏng vấn
- Khi nào chọn optimistic? → Contention thấp; dòng nóng thì pessimistic hoặc conditional update.
- Vì sao cần cả lock lẫn version? → Lock có TTL, version chặn người mất lock.
- Vì sao không dùng timestamp làm version? → Trùng trong cùng giây, đồng hồ có thể chạy lùi.
### Lỗi thường gặp
- Dùng optimistic trên dòng nóng: retry storm, từ chối khách khi còn ghế.
- Nghĩ optimistic không bao giờ deadlock: `UPDATE` vẫn lấy X lock tới commit.
- Đặt retry bên trong `@Transactional` thay vì bọc ngoài transaction.
::::

::::lab
**Nhiệm vụ:** Cho người dùng sửa hạn mức chuyển tiền mỗi ngày (Phase 1, `wallet-service`) mà hai tab không ghi đè nhau: version đi qua HTTP bằng `ETag` và `If-Match`.

**Tự viết:** `GET`/`PUT /accounts/{id}/limit`, so version, lỗi `412`/`428`, test · **Được nhờ agent:** migration cột `daily_limit`, DTO.

1. Thêm `@Version` (nếu chưa có) và `dailyLimit` vào `Account`.
2. Viết `GET /accounts/{id}/limit` trả kèm header `ETag: "<version>"`.
3. Viết `PUT /accounts/{id}/limit` bắt buộc `If-Match`: thiếu thì `428`, version lệch thì `412`.
4. Viết test: tab A, B cùng GET; A PUT 5 000 000, B PUT 2 000 000 với cùng ETag cũ; in status và DB.
5. Bắn 20 PUT đồng thời cùng `If-Match: "0"`: đúng một `200`.

### Kết quả phải thấy
```text
tab A GET                    -> 200 ETag "0"
tab B GET                    -> 200 ETag "0"
tab A PUT If-Match "0"       -> 200 ETag "1"
tab B PUT If-Match "0"       -> 412 account 1 is at version 1, you edited version 0
PUT without If-Match         -> 428 send If-Match with the ETag you got from GET
db: 5000000.00 v1
20 concurrent PUT If-Match "0" -> {200=1, 412=19}  db: 1000019.00 v1
```

### Thử phá
Cho PUT chạy khi client không gửi `If-Match`: A, B đều `200`, DB còn `2000000.00 v2`, 5 000 000 của A mất mà không ai biết. Thêm: một `POST /transfers` giữa GET và PUT làm PUT nhận `412` dù không ai đụng hạn mức, vì số dư và hạn mức chung một `version`.

### Agent hỏi lại bạn
- Sao không giữ `SELECT ... FOR UPDATE` lúc người dùng đang sửa form?
- Đã so version bằng tay, sao vẫn cần `@Version`?
- Chuyển tiền gây `412` oan; tách version thế nào?
::::

## 1. Vấn đề

Chuyến bay 100 ghế, 400 request đặt cùng lúc. Bản "đọc số ghế rồi ghi số mới" bán **400 vé** mà vẫn báo còn 87 ghế. Thêm `synchronized` thì test qua, nhưng production chạy 3 instance sau load balancer nên lỗi quay lại.

## 2. Ý chính

- **Pessimistic**: `SELECT ... FOR UPDATE` khoá dòng, người sau chờ tới commit.
- **Optimistic**: đọc `version`, ghi `... WHERE id = ? AND version = 7`; 0 dòng nghĩa là có người sửa trước, đọc lại và thử. JPA: field `@Version`, lỗi là `OptimisticLockException`.
- **Conditional update**: kiểm tra và ghi trong **một câu**: `UPDATE flight SET available_seats = available_seats - 1 WHERE id = ? AND available_seats > 0`, rồi xem số dòng bị đổi.

### 2.1 Đo trên 100 ghế, 400 request, 32 thread (MySQL 8.4)

| Chiến lược | Booking | Đúng? | Bị từ chối oan | Retry | Thời gian |
| --- | --- | --- | --- | --- | --- |
| Naive đọc rồi ghi | **400** | sai | 0 | 0 | 571 ms |
| Pessimistic `FOR UPDATE` | 100 | đúng | 0 | 0 | 266 ms |
| Conditional `UPDATE` | 100 | đúng | 0 | 0 | **203 ms** |
| Optimistic (5 lần thử) | 100 | đúng | **176** | 1.028 | 484 ms |
| Redis lock TTL 5 ms, không version | **311** | sai | 0 | 0 | 1.997 ms |
| Redis lock TTL 5 ms + version | 100 | đúng | 211 | 1.257 | 2.351 ms |

| Cơ chế | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Conditional `UPDATE` | counter một dòng: tồn kho, số ghế | quyết định cần đọc nhiều thứ trước |
| Pessimistic | đọc nhiều thứ rồi mới quyết, contention cao | giữ lock trong lúc gọi API ngoài |
| Optimistic `version` | ít contention; giữ phiên bản qua nhiều request HTTP (như ETag) | dòng nóng: retry storm |
| Distributed lock + version | việc độc quyền vượt ra ngoài DB | chỉ để bảo vệ một dòng DB |

Optimistic vẫn có lock: `UPDATE ... WHERE version = ?` giữ khoá ghi tới commit, và vẫn deadlock được.

## 3. Trong Java

```java
public interface FlightRepository extends JpaRepository<Flight, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)              // SELECT ... FOR UPDATE
    @Query("select f from Flight f where f.id = :id")
    Optional<Flight> findForUpdate(@Param("id") long id);

    @Modifying
    @Query("update Flight f set f.availableSeats = f.availableSeats - 1 where f.id = :id and f.availableSeats > 0")
    int decrementIfAvailable(@Param("id") long id);    // 1: đặt được; 0: hết ghế
}

@Entity
class Flight {
    @Id Long id;
    int availableSeats;
    @Version int version;                               // Hibernate thêm "and version = ?" khi ghi
}
```

Retry cho optimistic bọc **ngoài** transaction. Đừng dùng timestamp làm version: hai lần ghi cùng giây lọt qua.

::::deep[Deadlock và best practice]
- **Bốn điều kiện Coffman**: loại trừ lẫn nhau, giữ và chờ, không cưỡng đoạt, chờ vòng tròn. Phá một là đủ.
- **Khoá theo thứ tự cố định** phá chờ vòng tròn: `SELECT ... WHERE id IN (?, ?) ORDER BY id FOR UPDATE`. "Trừ trước, cộng sau" không chống được: A→B và B→A cùng trừ trước vẫn khoá chéo, InnoDB rollback một bên (lỗi 1213).
- **Lock qua primary key**: chỉ một record lock. `UPDATE` lọc bằng index phụ không unique khoá cả khoảng trống (gap lock); tách `SELECT` lấy id rồi `UPDATE ... WHERE id IN (...)`, nhớ lặp lại điều kiện nghiệp vụ trong `WHERE`.
- **Distributed lock** (Redis) có thể hết hạn giữa chừng (GC pause, TTL ngắn): hai request cùng "giữ" lock. `version` ở nơi ghi cuối là **fencing token** chặn người mất lock.
- Vẫn giữ vòng retry cho lỗi 1213, vì đoạn code khác có thể khoá theo thứ tự khác.
::::

## 4. Làm việc với AI

**Giao cho AI:** viết harness 400 request đồng thời, test invariant `booking + ghế còn = 100`.

**Tự kiểm:**

- [ ] Không có "đọc rồi ghi giá trị đã tính" cho counter; dùng conditional update.
- [ ] Không có `synchronized` để bảo vệ dữ liệu trong database.
- [ ] Retry optimistic nằm ngoài `@Transactional`, có giới hạn và jitter.
- [ ] Distributed lock luôn đi kèm `version` hoặc điều kiện ở câu ghi.

## 5. Bài tập

### Bài 1: Duyệt "đã chống bán quá bằng Redis lock"

AI viết: lấy Redis lock `SET lock:flight:1 token NX PX 5000`, đọc ghế, gọi API giữ chỗ của hãng bay (thường 200 ms, lúc chậm 8 s), ghi `available_seats = ?`, rồi xoá lock. Mô tả: "lock độc quyền nên không thể bán quá". Tìm lỗi và sửa.

::::deep[Lời giải Bài 1]
- Lúc API chậm 8 s, lock TTL 5 s hết hạn giữa chừng; request khác lấy được lock, cả hai cùng đọc và ghi: bán quá (đo được 311 vé cho 100 ghế).
- Xoá lock bằng `DEL` trơn có thể xoá lock của người khác; phải so token (Lua compare-and-delete).
- Sửa: câu ghi tự bảo vệ: `UPDATE ... SET available_seats = available_seats - 1 WHERE id = ? AND available_seats > 0` (hoặc `AND version = ?`). Lock chỉ để xếp hàng bớt contention, không phải lớp bảo vệ cuối.
- Test: TTL 5 ms, việc bên trong 10 ms, 400 request: invariant vẫn đúng.
::::

### Bài 2: Chọn giữa optimistic và pessimistic

(a) Sửa hồ sơ khách hàng, người dùng mở form 5 phút rồi bấm lưu. (b) Chuyển tiền giữa hai tài khoản. (c) Flash sale 1.000 suất, 50.000 request trong 10 giây. Chọn cơ chế cho mỗi trường hợp.

::::deep[Lời giải Bài 2]
- **(a) Optimistic**: contention thấp, và lock không sống qua 5 phút giữa hai request HTTP. Gửi `version` như ETag, 409 nếu đã bị người khác sửa.
- **(b) Pessimistic** hai dòng theo thứ tự id (`ORDER BY id FOR UPDATE`), hoặc conditional update `WHERE balance >= :amount` cho bên trừ; retry khi lỗi 1213.
- **(c) Conditional update** cho counter; ở mức 50.000 request/10 s một dòng nóng là nghẽn, nên đổi mô hình: giữ suất trước trên Redis (`DECR`), hàng đợi, rồi ghi DB.
::::

## Tóm tắt

- Pessimistic: người sau chờ; optimistic: người sau thất bại rồi thử lại.
- Counter một dòng: conditional `UPDATE`, đúng và nhanh nhất.
- Optimistic trên dòng nóng từ chối oan khách khi còn hàng.
- Distributed lock luôn kèm `version` làm fencing token.
- Khoá nhiều dòng theo thứ tự id; `synchronized` chỉ khoá một JVM.

Đọc thêm: [Review distributed lock bằng Redis](/posts/redis-distributed-lock-review).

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
