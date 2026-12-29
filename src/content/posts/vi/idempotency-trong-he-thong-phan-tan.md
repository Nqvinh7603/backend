---
title: "Idempotency phần 1: at-least-once, unique constraint và Idempotency-Key trên PostgreSQL"
description: "Khách bấm đặt phòng một lần, mạng chập chờn, và thành hai booking thật với hai lần trừ tiền. Bài này giải thích vì sao bên gửi buộc phải gửi lại, và cách để PostgreSQL nhận ra lần thứ hai bằng một ràng buộc duy nhất."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [idempotency, at-least-once, idempotency-key, unique-constraint, upsert]
---

> Cụm bài **Idempotency**: **1. Khái niệm, API và database** · [2. Kafka và IPN cổng thanh toán](/posts/idempotency-kafka-va-ipn-thanh-toan)

:::summary
Khi không nhận được trả lời, bên gửi không biết việc đã xong hay chưa nên chỉ còn cách gửi lại. Vì vậy bên nhận phải tự nhận ra lần thứ hai và trả về đúng kết quả của lần đầu. Chỗ chắc nhất để làm việc đó là một ràng buộc duy nhất trong database, ghi cùng transaction với nghiệp vụ.
:::

::::sheet
### Timeout và retry làm trùng request
Khi hết giờ chờ, bên gửi không biết request hay response bị mất nên phải gửi lại. Cách gửi **at-least-once** này có thể làm trùng.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Payment service
  participant D as Database
  C->>S: POST /payments (lần 1)
  S->>D: trừ tiền, COMMIT
  S--xC: response mất (timeout)
  C->>S: POST /payments (retry)
  S->>D: trừ tiền lần nữa?
```

### Exactly-once processing nhờ khử trùng ở bên nhận
Không kênh nào bảo đảm giao đúng một lần. Ta chỉ làm được **exactly-once processing**, tức là vẫn nhận nhiều lần nhưng chỉ xử lý lần đầu.

| Mức | Cách làm | Hậu quả |
| --- | --- | --- |
| At-most-once | Gửi một lần, không retry | Có thể mất |
| At-least-once | Retry tới khi có ack | Có thể trùng |
| Exactly-once processing | At-least-once + khử trùng | Phải tự viết |

### Ba cách viết thao tác idempotent trong database
Bạn có thể chuyển trạng thái bằng `UPDATE` có điều kiện, hoặc chặn dòng trùng bằng **unique constraint**. Cách thứ ba là ghi mã đã xử lý vào **bảng dedupe** cùng transaction với nghiệp vụ.

```sql
-- conditional update theo state machine
UPDATE booking SET status = 'PAID'
WHERE id = 981
  AND status = 'PENDING_PAYMENT';
-- lần hai: 0 dòng, không có gì đổi
INSERT INTO booking (user_id, request_id, ...)
VALUES (42, 'b1c9...', ...)
ON CONFLICT (user_id, request_id) DO NOTHING;
```

### Xử lý header Idempotency-Key ở API
Trong một transaction, server chèn key bằng `INSERT ... ON CONFLICT DO NOTHING`, chạy nghiệp vụ rồi lưu response vào cùng dòng. 20 request cùng key chỉ tạo một giao dịch.

- Chèn được key: chạy nghiệp vụ, lưu response, đặt `COMPLETED`
- Key đã có, cùng hash: trả lại đúng response cũ
- Key đã có, khác hash: `422 IDEMPOTENCY_KEY_REUSED`
- Gọi API ngoài: commit `IN_PROGRESS`, gọi xong đổi thành `COMPLETED`

### Distributed lock không thay được idempotency
Lock chỉ ngăn hai lần chạy cùng lúc. Retry tới sau khi lock đã nhả vẫn chạy lại từ đầu, nên cần một dòng trong database ghi rằng việc đã xong.

```mermaid
flowchart TD
  A["Lần 1: lấy lock, trừ tiền"] --> B["Nhả lock, response mất"]
  B --> C["Retry: lấy lock lại được"]
  C --> D["Trừ tiền lần hai"]
  E["UNIQUE (user_id, request_id)"] -->|"chặn"| D
```

### Ghi nhớ
- Kênh có retry là at-least-once, nên bên nhận phải khử trùng.
- Bảng dedupe và nghiệp vụ phải cùng một transaction.
- Request trùng tự chờ ở unique index nên không cần lock riêng.
- Redis chỉ lọc sớm, database mới quyết định request có trùng không.
### Điểm phỏng vấn
- Có exactly-once delivery không? → Không, chỉ exactly-once processing nhờ khử trùng.
- Hai request trùng tới cùng lúc thì sao? → `INSERT` thứ hai chờ ở unique index.
- Distributed lock có thay được idempotency không? → Không, lock không chặn lần chạy sau.
### Lỗi thường gặp
- Lưu `request_id` mà không có UNIQUE nên không chặn được dòng trùng.
- Gọi `existsByRequestId` rồi mới insert, nên hai request đồng thời đều chèn được.
- Đặt value của lock là hằng số, nên lệnh `DEL` xoá nhầm lock của client khác.
::::

::::lab
**Nhiệm vụ:** Thêm `Idempotency-Key` cho `POST /transfers` của MiniWallet (Phase 2): cùng một request gửi hai lần, kể cả 20 lần đồng thời, chỉ chuyển tiền một lần.

**Tự viết:** handler ba nhánh, test 20 request đồng thời · **Được nhờ agent:** Flyway `V2`, hàm SHA-256.

1. Tạo bảng `idempotency_record(idem_key PRIMARY KEY, request_hash, status, http_status, response_body text)`.
2. Viết handler `@Transactional`: claim key bằng `INSERT ... ON CONFLICT DO NOTHING`; claim được thì chuyển tiền, lưu response vào cùng dòng.
3. Xử lý key đã có: cùng hash trả lại response cũ, khác hash trả `422 IDEMPOTENCY_KEY_REUSED`.
4. Gửi cùng lệnh `curl -H 'Idempotency-Key: k1'` hai lần: cùng `transferId`, số dư trừ một lần.
5. Viết test bắn 20 request cùng key cùng lúc; in response khác nhau, số dòng `transfer`, số dư.

### Kết quả phải thấy
```text
first  -> 201 {"transferId":1,"status":"COMPLETED"}
retry  -> 201 {"transferId":1,"status":"COMPLETED"}
20 concurrent, same key -> distinct responses = [201 {"transferId":1,"status":"COMPLETED"}]
same key, other amount  -> 422 {"error":"IDEMPOTENCY_KEY_REUSED"}
new key                 -> 201 {"transferId":2,"status":"COMPLETED"}
transfers = 2, balance A = 400.00, balance B = 600.00
```

### Thử phá
Bỏ `PRIMARY KEY`, đổi claim thành `SELECT` kiểm tra rồi `INSERT`. Bắn lại 20 request cùng key: lần chạy của mình tạo 10 transfer, A bị trừ 3000 thay vì 300.

### Agent hỏi lại bạn
- Request trùng tới khi request đầu chưa commit: `INSERT` của nó làm gì?
- Vì sao `FOR UPDATE` ở Phase 1 không chặn được chuyển hai lần?
- `transfer` phải gọi ngân hàng qua HTTP thì sai ở đâu?
::::

Một trang đặt homestay cho client gửi kèm `request_id`, lưu cẩn thận vào bảng `booking`. Khách bấm đặt, server ghi xong, commit xong, rồi câu trả lời rơi mất giữa đường. App tự gửi lại. Server chạy lại từ đầu, thấy đêm đó đã có người đặt và báo "phòng đã hết". Người đặt đó chính là khách này.

Khách đành đặt chỗ khác. Cuối tháng họ thấy hai booking và bị trừ tiền hai lần. Cả hai lần gửi mang cùng một `request_id`, nhưng code không kiểm tra giá trị này. Cột đó cũng không có ràng buộc UNIQUE.

## Timeout dẫn tới gửi lại và at-least-once

Nhìn từ phía app, yêu cầu bị mất trên đường đi và câu trả lời bị mất trên đường về trông như nhau, đều là hết giờ chờ. Không gửi lại thì có thể mất đơn. Gửi lại thì có thể trùng.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Service
    participant D as Database
    C->>S: POST /payments (lần 1)
    S->>D: trừ tiền, COMMIT
    S--xC: response mất (timeout)
    C->>S: POST /payments (retry)
    S->>D: trừ tiền lần nữa?
```

Kafka, webhook của cổng thanh toán, và cả Nginx khi được cấu hình thử lại cũng gặp tình huống này. Chúng đều chọn gửi lại, nên thứ bạn nhận được luôn là ít nhất một lần (at-least-once). Khi ai đó nói tới exactly-once, họ đang nói tới việc xử lý: vẫn nhận nhiều lần, nhưng chỉ lần đầu có tác dụng.

## UNIQUE và ON CONFLICT chống tạo booking trùng

Một số thao tác chạy lại vẫn cho cùng kết quả. `UPDATE booking SET status = 'PAID' WHERE id = 981 AND status = 'PENDING_PAYMENT'` lần thứ hai đổi 0 dòng, và số 0 đó cho bạn biết đây là lần lặp. Thao tác nào là chuyển trạng thái thì mình viết theo kiểu này. Ngược lại, `balance = balance + 100000` chạy lại là cộng thêm tiền.

Khi tạo mới một booking, database cần một mã để nhận ra request đã gửi trước đó. Mã đó là `request_id`, và ràng buộc UNIQUE bảo đảm mỗi mã chỉ tạo được một dòng:

```java
@Transactional
public BookingResponse book(long userId, BookingRequest req) {
    Long newId = jdbc.query("""
        INSERT INTO booking (user_id, request_id, homestay_id, checkin, checkout)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (user_id, request_id) DO NOTHING
        RETURNING id""",
        rs -> rs.next() ? rs.getLong(1) : null,
        userId, req.requestId(), req.homestayId(), req.checkin(), req.checkout());
    if (newId == null) {                                   // retry: trả kết quả lần đầu
        return bookings.findByUserAndRequest(userId, req.requestId()).toResponse();
    }
    availability.lockAndBook(req.homestayId(), req.checkin(), req.checkout(), newId);
    return bookings.findById(newId).toResponse();          // 201, cùng booking_id cho mọi retry
}
// Cần: ALTER TABLE booking ADD CONSTRAINT booking_user_request_uq UNIQUE (user_id, request_id);
```

Câu `INSERT` đứng đầu tiên, trước cả bước khoá phòng. Nếu chèn được, đây là lần đầu, làm tiếp. Nếu không, đọc lại booking cũ và trả về y như lần trước. Khách không cần biết mình vừa gửi hai lần. Hết phòng thì `lockAndBook` ném lỗi, transaction rollback, dòng vừa chèn cũng mất theo nên khách thử lại được.

Hai request tới cùng lúc cũng ổn. PostgreSQL thấy một transaction khác đang giữ cùng khoá UNIQUE thì bắt câu `INSERT` thứ hai chờ, tới khi bên kia commit hoặc rollback. Bắn 20 request cùng lúc với cùng một mã chỉ ra một giao dịch.

Nhiều người viết `existsByRequestId` rồi mới `save`. Hai request cùng kiểm tra, cùng nhận kết quả "chưa có", rồi cùng lưu. Còn trên MySQL thì dùng `ON DUPLICATE KEY UPDATE id = id`, tránh `INSERT IGNORE` vì nó bỏ qua luôn những lỗi khác như sai khoá ngoại.

## Idempotency-Key chống trùng request ở API

API công khai thường nhận mã này qua header `Idempotency-Key` và dùng một bảng riêng, `idempotency_record`, khoá chính là `(client_id, idem_key)`. Ngoài mã, bảng lưu thêm hash của body và câu trả lời đã gửi. Mã cũ mà hash giống thì trả lại câu trả lời đã lưu. Mã cũ mà nội dung khác thì trả 422, vì client đang dùng lại mã cho một việc khác.

Bảng này phải được ghi cùng transaction với nghiệp vụ. Tách ra thì sẽ có lúc tiền đã trừ mà mã chưa kịp lưu.

Nếu việc phải gọi ra cổng thanh toán, bạn không thể giữ transaction mở để chờ mạng. Lúc đó chia hai bước: ghi `IN_PROGRESS` rồi commit, gọi ra ngoài, xong thì đổi thành `COMPLETED`. Request trùng tới giữa chừng nhận 409. Gửi luôn mã đó sang cổng để họ cũng chống trùng, và cần một job hỏi lại cổng về những dòng nằm ở `IN_PROGRESS` quá lâu.

## Khoá Redis không thay được idempotency

Khoá phân tán ngăn hai lần chạy cùng lúc. Lần gửi lại thường tới sau, khi lần đầu đã xong và khoá đã nhả, nên nó lấy được khoá và trừ tiền lần nữa. Khoá không lưu lại việc đã làm xong, còn dòng trong bảng thì có. Mình chỉ đặt khoá phía trước khi muốn giảm tranh chấp, và phần chống trùng vẫn do database đảm nhiệm.

## Bài tập

### Bài 1: Chống cộng tiền trùng cho webhook nạp tiền

Ngân hàng gọi `POST /topups` mỗi khi có tiền vào. Họ có thể gọi lại nhiều lần, đôi khi hai lần gần như cùng lúc. Thiết kế bảng và handler để ví chỉ được cộng một lần.

::::deep[Lời giải Bài 1]
Ngân hàng đã cho sẵn một mã duy nhất là mã giao dịch của họ. Tạo bảng `topup(bank_txn_id text PRIMARY KEY, wallet_id, amount, received_at)`.

Kiểm chữ ký webhook trước. Sau đó trong một transaction, chạy `INSERT INTO topup ... ON CONFLICT (bank_txn_id) DO NOTHING RETURNING bank_txn_id`. Có dòng trả về thì `UPDATE wallet SET balance = balance + :amount WHERE id = :wallet`. Không có thì việc đã làm rồi, trả 200 để họ thôi gọi.

Hai lời gọi cùng lúc thì lời gọi sau chờ ở khoá chính rồi nhận 0 dòng.
::::

### Bài 2: Tìm lỗi khi chống trùng bằng Redis setIfAbsent

AI viết `if (redis.setIfAbsent("pay:" + key, "1", Duration.ofSeconds(30))) { charge(); } else { return 409; }`. Tìm hai trường hợp khách vẫn bị trừ tiền hai lần, cách chứng minh, và sửa.

::::deep[Lời giải Bài 2]
Trường hợp một: `charge()` chạy lâu hơn 30 giây vì cổng chậm. Key hết hạn, lần gửi lại đi qua và trừ tiền tiếp. Chứng minh bằng một `charge()` giả ngủ 35 giây, gửi lại ở giây 31.

Trường hợp hai: lần đầu đã xong từ lâu, khách gửi lại sau 30 giây. Key không còn, mọi thứ chạy lại từ đầu, vì không có chỗ nào ghi rằng tiền đã trừ.

Sửa: bảng `idempotency_record` trong database với khoá chính `(client_id, idem_key)`, hai bước `IN_PROGRESS` rồi `COMPLETED` vì có lời gọi ra ngoài, và gửi cùng mã đó sang cổng thanh toán. Redis có thể giữ lại để chặn sớm những cú bấm đúp.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| idempotent | /ˌaɪ.dəmˈpoʊ.tənt/ | chạy nhiều lần như một lần | "The handler is idempotent, so redelivered messages are harmless." |
| at-least-once delivery | /æt liːst wʌns dɪˈlɪv.ər.i/ | giao ít nhất một lần | "Kafka consumers are at-least-once by default, so we deduplicate." |
| deduplication | /diːˌduː.plɪˈkeɪ.ʃən/ | khử trùng lặp | "Deduplication happens in the same transaction as the business write." |
| check-then-act | /tʃek ðen ækt/ | kiểm tra rồi hành động (race) | "Checking for existence in code is a check-then-act race." |
| conditional update | /kənˈdɪʃ.ən.əl ˈʌp.deɪt/ | cập nhật có điều kiện | "A conditional update only moves the order out of PENDING once." |
| fencing token | /ˈfen.sɪŋ ˈtoʊ.kən/ | token tăng dần chống lock cũ | "Without a fencing token, an expired lock holder can still write." |
| replay | /ˈriː.pleɪ/ | trả lại / phát lại | "A retry with the same key gets a replay of the original response." |
| transactional outbox | /trænˈzæk.ʃən.əl ˈaʊt.bɑːks/ | bảng outbox trong transaction | "We publish events through a transactional outbox to avoid dual writes." |
