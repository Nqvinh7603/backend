---
title: "Optimistic hay pessimistic locking: đo trên bài đặt vé 100 ghế"
description: "Một chuyến bay 100 ghế, 400 người bấm đặt cùng lúc. Thử lần lượt synchronized, FOR UPDATE, UPDATE có điều kiện, cột version và Redis lock trên MySQL 8.4, xem cách nào bán đúng 100 vé và cách nào đuổi khách khi vẫn còn ghế."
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
Với một con số như ghế trống hay tồn kho, gộp kiểm tra và trừ vào một câu `UPDATE` rồi xem nó đổi được mấy dòng. Phải đọc nhiều thứ mới quyết được thì khoá dòng bằng `FOR UPDATE`. Cột `version` hợp với chỗ hiếm khi hai người cùng sửa, như form hồ sơ. Redis lock có thể hết hạn giữa chừng, nên câu ghi xuống database vẫn phải tự kiểm tra.
:::

::::sheet
### So sánh pessimistic và optimistic locking
**Pessimistic locking** khoá dòng trước nên request sau phải chờ. **Optimistic locking** không khoá lúc đọc, nên request ghi sau thất bại và phải thử lại.

| | Pessimistic | Optimistic |
| --- | --- | --- |
| Cách làm | `SELECT ... FOR UPDATE` | Kiểm cột `version` lúc ghi |
| Hợp với | Nhiều request sửa một dòng | Ít tranh chấp, đọc nhiều |
| Rủi ro | Deadlock, cạn connection pool | Thử lại nhiều, từ chối khi còn ghế |

### Optimistic locking với cột version
Câu `UPDATE` chỉ ghi khi `version` còn bằng giá trị đã đọc, gọi là compare-and-swap. Với JPA, bạn chỉ cần thêm `@Version`.

```sql
UPDATE flight
SET available_seats = 99, version = version + 1
WHERE id = 1 AND version = 7;
-- 1 dòng: thắng
-- 0 dòng: có người sửa trước, thử lại
```

### Trừ số ghế bằng UPDATE có điều kiện
Với 100 ghế và 400 request đồng thời, **conditional update** (`WHERE available_seats > 0`) đúng và nhanh nhất, vì kiểm tra và ghi nằm trong một câu.

| Chiến lược | Kết quả | Thời gian |
| --- | --- | --- |
| Đọc rồi ghi, không khoá | Bán 400 vé, sai | 571 ms |
| `FOR UPDATE` | Đúng, 0 retry | 266 ms |
| Conditional `UPDATE` | Đúng, 0 retry | 203 ms |
| Optimistic, 5 lần thử | Đúng, 176 khách bị từ chối khi còn ghế | 484 ms |

### Redis distributed lock cần fencing token
Redis lock có TTL nên có thể hết hạn giữa chừng khi GC dừng lâu hoặc mạng chậm. Cột `version` là **fencing token**, chặn lần ghi của request đã mất lock.

```mermaid
flowchart TD
  A["A giữ lock Redis"] --> B["GC pause, TTL hết"]
  B --> C["B lấy lock, ghi trước"]
  C --> D["A tỉnh dậy, ghi tiếp"]
  D --> E{"Có version?"}
  E -->|"Không"| F["Bán 311 vé / 100 ghế"]
  E -->|"Có"| G["DB từ chối A, đúng 100"]
```

### Tránh deadlock bằng cách khoá theo thứ tự id
Deadlock cần đủ bốn điều kiện Coffman, và điều kiện dễ phá nhất là chờ vòng tròn.

- Luôn khoá id nhỏ trước, bất kể chiều chuyển tiền.
- Lấy mọi lock trong một câu `ORDER BY id FOR UPDATE`.
- Vẫn thử lại khi gặp lỗi 1213.
- Quy tắc "trừ trước, cộng sau" không chống được deadlock.

### Ghi nhớ
- Pessimistic bắt request sau chờ, optimistic bắt request sau thử lại.
- Trừ một con số trên một dòng thì thử conditional `UPDATE` trước.
- Dùng distributed lock thì câu ghi cuối vẫn phải kiểm `version`.
- `synchronized` chỉ khoá trong một JVM, không khoá database.
### Điểm phỏng vấn
- Khi nào chọn optimistic? → Khi ít tranh chấp. Nhiều request sửa một dòng thì dùng pessimistic hoặc conditional update.
- Vì sao cần cả lock lẫn version? → Lock có thể hết hạn, version chặn request đã mất lock.
- Vì sao không dùng timestamp làm version? → Hai lần ghi có thể trùng giây, đồng hồ có thể chạy lùi.
### Lỗi thường gặp
- Dùng optimistic khi nhiều request sửa một dòng, khách bị từ chối dù còn ghế.
- Nghĩ optimistic không bao giờ deadlock, trong khi `UPDATE` vẫn giữ X lock tới commit.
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

Chuyến bay có 100 ghế, 400 request đặt vé tới cùng lúc. Code đọc số ghế còn lại, thấy lớn hơn 0 thì trừ đi 1 rồi ghi số mới xuống. Chạy xong, bảng booking có 400 vé, còn cột ghế trống vẫn báo còn 87.

Nhiều request đọc cùng một con số rồi ghi đè lên nhau. Mấy cách sửa dưới đây được đo trên cùng một bài, 32 thread, MySQL 8.4.

## synchronized chỉ khoá trong một JVM

Cách đầu tiên nhiều người nghĩ tới là thêm `synchronized` vào method đặt vé. Test chạy qua. Production có ba instance thì vẫn bán quá số ghế, vì mỗi JVM giữ một khoá riêng, không biết tới khoá của hai JVM kia. Số ghế nằm trong database nên việc khoá cũng phải làm ở database.

## SELECT FOR UPDATE bắt request sau phải chờ

`SELECT ... FOR UPDATE` đọc một dòng và khoá luôn nó tới khi transaction kết thúc. Request thứ hai phải đợi, tới lượt mới thấy số ghế đã trừ. Cách này tên là pessimistic locking, khoá bi quan. Kết quả đúng 100 vé, không ai phải thử lại, hết 266 ms.

Nhược điểm là mỗi request đang chờ giữ một connection. Nếu bạn gọi API của hãng bay trong lúc giữ khoá và API mất 8 giây để trả lời, mọi request phía sau phải chờ thêm 8 giây.

## UPDATE có điều kiện kiểm tra và trừ ghế trong một câu

Nếu chỉ cần trừ số ghế thì chưa cần khoá trước:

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

`decrementIfAvailable` trả 1 là đặt được, trả 0 là hết ghế, và không request nào chen được vào giữa lúc kiểm tra và lúc trừ. Đúng 100 vé, 203 ms, nhanh nhất trong cả bài. Với tồn kho, số ghế hay số lượt của mã giảm giá, mình thử cách này trước. Khi phải đọc thêm vài bảng mới biết có cho đặt hay không thì quay lại `findForUpdate`.

Để ý là câu `update` viết tay không tự tăng `version`. Nếu chỗ khác sửa chuyến bay qua entity và dựa vào `@Version`, thêm `f.version = f.version + 1` vào câu này.

## Optimistic locking từ chối khách khi nhiều người cùng ghi

Field `@Version` ở trên là cách thứ ba, optimistic locking, khoá lạc quan. Lúc đọc không khoá gì. Lúc ghi, nếu ai đó đã sửa trước thì `version` khác rồi, câu ghi đổi 0 dòng và bạn nhận `OptimisticLockException`. Đọc lại, thử lại.

Dùng cách này để bán vé thì vẫn đúng 100 vé, nhưng 176 khách bị báo lỗi trong lúc còn ghế. Mỗi lượt chỉ một người ghi được, những người khác làm lại từ đầu, thử năm lần không ghi được thì nhận lỗi. Tổng cộng 1.028 lần thử lại, 484 ms.

Chỗ hợp với nó là form hồ sơ khách hàng, mở ra năm phút mới bấm lưu, và hiếm khi hai người cùng sửa một khách. Nhớ để vòng thử lại nằm ngoài transaction, và đừng lấy thời gian sửa cuối làm `version`, vì hai lần ghi trong cùng một giây có thể mang cùng giá trị và ghi đè lên nhau.

## Redis lock hết hạn giữa chừng làm bán quá số ghế

Có team đặt thêm một cái khoá trong Redis trước khi chạm vào database. Khoá này phải có thời hạn (TTL) để lỡ máy giữ nó chết thì nó tự nhả. Khi đo, TTL được đặt 5 ms, ngắn hơn phần việc bên trong, và ra 311 vé. Người giữ khoá chưa làm xong thì khoá đã hết hạn, người khác lấy được, rồi cả hai cùng ghi. TTL 5 giây cũng gặp lỗi này khi JVM dừng lâu để dọn rác hoặc mạng chậm, chỉ là hiếm hơn.

Thêm `version` vào câu ghi thì lại đúng 100 vé, vì câu ghi của request đã mất khoá đổi 0 dòng. Cột `version` lúc này làm việc của một fencing token. Đổi lại mất 2.351 ms và 211 khách bị từ chối dù còn ghế, nên chỉ để giữ một dòng trong database thì đừng dựng Redis lock. Nó đáng dùng khi việc cần độc quyền nằm ngoài database, xem [review distributed lock bằng Redis](https://steelreed.com/posts/redis-distributed-lock-review/).

## Khoá hai dòng theo thứ tự id để tránh deadlock

An chuyển tiền cho Bình đúng lúc Bình chuyển cho An. Mỗi bên khoá tài khoản người gửi rồi chờ tài khoản kia, InnoDB phải huỷ một bên với lỗi 1213. Khoá theo thứ tự id thì hết: `SELECT ... WHERE id IN (?, ?) ORDER BY id FOR UPDATE`. Dùng `version` cũng không tránh được, vì câu `UPDATE` nào cũng giữ khoá dòng tới lúc commit. Vòng thử lại cho lỗi 1213 viết sẵn ở [bài transaction](https://steelreed.com/posts/transaction-isolation-locking/).

## Bài tập

### Bài 1: Tìm lỗi trong code đặt vé dùng Redis lock

Bạn nhờ AI viết phần đặt vé và nhận được: lấy Redis lock `SET lock:flight:1 token NX PX 5000`, đọc ghế, gọi API giữ chỗ của hãng bay (thường 200 ms, lúc chậm 8 giây), ghi `available_seats = ?`, rồi xoá lock. Kèm câu "lock độc quyền nên không thể bán quá". Tìm lỗi và sửa.

::::deep[Lời giải Bài 1]
Hôm API mất 8 giây, lock 5 giây hết hạn giữa chừng. Request khác lấy được lock, cả hai cùng đọc, cùng ghi, và bạn bán quá.

Lúc xong việc, code xoá lock bằng `DEL` trơn nên có thể xoá nhầm lock của người khác. Phải so token rồi mới xoá, làm trong một script Lua.

Sửa ở câu ghi trước: `UPDATE ... SET available_seats = available_seats - 1 WHERE id = ? AND available_seats > 0`, hoặc thêm `AND version = ?`. Có câu này rồi thì lock chỉ còn việc xếp hàng cho đỡ tranh nhau.

Test: TTL 5 ms, việc bên trong 10 ms, 400 request. Số booking cộng số ghế còn phải luôn bằng 100.
::::

### Bài 2: Chọn optimistic hay pessimistic locking

(a) Sửa hồ sơ khách hàng, người dùng mở form 5 phút rồi bấm lưu. (b) Chuyển tiền giữa hai tài khoản. (c) Flash sale 1.000 suất, 50.000 request trong 10 giây. Chọn cách khoá cho từng trường hợp.

::::deep[Lời giải Bài 2]
(a) Optimistic. Hiếm khi hai người cùng sửa, và khoá dòng không sống qua được hai request HTTP cách nhau 5 phút. Trả `version` ra dưới dạng `ETag`, lúc lưu client gửi lại bằng `If-Match`, lệch thì trả 412.

(b) Pessimistic trên cả hai dòng, theo thứ tự id. Hoặc bên trừ dùng `UPDATE` với `WHERE balance >= :amount`. Cách nào cũng thử lại khi gặp lỗi 1213.

(c) `UPDATE` có điều kiện thì đúng, nhưng 50.000 request dồn vào một dòng trong 10 giây là nghẽn. Giữ suất trước trên Redis bằng `DECR`, ai giữ được thì vào hàng đợi rồi mới ghi xuống database.
::::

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
