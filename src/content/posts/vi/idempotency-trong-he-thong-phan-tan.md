---
title: "Idempotency phần 1: at-least-once, unique constraint và Idempotency-Key trên PostgreSQL"
description: "Vì sao mọi hệ thống phân tán đều là at-least-once, ba cách làm một thao tác idempotent, cài đặt Idempotency-Key có chạy thử với 20 request đồng thời trên PostgreSQL, case study booking trùng vì request_id không UNIQUE, và vì sao distributed lock không thay được idempotency."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [idempotency, at-least-once, idempotency-key, unique-constraint, upsert]
---

> Cụm bài **Idempotency**: **1. Khái niệm, API và database** · [2. Kafka và IPN cổng thanh toán](/posts/idempotency-kafka-va-ipn-thanh-toan)

Một request chuyển tiền đi qua mobile app, API gateway, payment service, database, Kafka, rồi tới service gửi thông báo. Ở mỗi chặng, khi không nhận được xác nhận, bên gửi sẽ gửi lại. Gửi lại là cách duy nhất để không mất việc, nhưng nó biến mọi hệ thống phân tán thành **at-least-once**: một việc có thể tới nơi hai, ba lần. Idempotency là thuộc tính giúp "tới nhiều lần" cho kết quả như "tới một lần".

Phần 1 lo tầng API và database: vì sao không có exactly-once miễn phí, ba cách làm một thao tác idempotent, cài đặt Idempotency-Key có chạy thử, một case study booking trùng, và vì sao lock không thay được idempotency. [Phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan) đi tiếp sang consumer và producer Kafka, rồi IPN của cổng thanh toán. Phần hợp đồng API (header, status code) đã ở bài [Async job, Idempotency-Key và tài liệu API](/posts/rest-api-async-job-va-idempotency-key).

## 1. Vì sao không có "exactly-once" miễn phí

Ba mức đảm bảo khi gửi một message hay một request:

| Mức | Cách làm | Hậu quả |
| --- | --- | --- |
| At-most-once | Gửi một lần, không retry | Có thể mất |
| At-least-once | Retry tới khi nhận được ack | Có thể trùng |
| Exactly-once | At-least-once + bên nhận khử trùng | Phải tự xây |

Vấn đề cốt lõi là bên gửi **không phân biệt được** hai tình huống: request mất trên đường đi, và request đã xử lý xong nhưng response mất trên đường về.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Payment service
    participant D as Database
    C->>S: POST /payments (lần 1)
    S->>D: trừ tiền, COMMIT
    S--xC: response bị mất (timeout)
    Note over C: Không biết đã trừ tiền hay chưa
    C->>S: POST /payments (retry)
    S->>D: trừ tiền lần nữa?
```

Không retry thì có thể mất giao dịch; retry thì có thể trừ tiền hai lần. Lối ra duy nhất là để bên **nhận** nhận ra lần thứ hai và không làm lại. Vì vậy người ta hay nói "exactly-once processing" (hay effectively-once) chứ không phải "exactly-once delivery".

Ghi chú: retry không chỉ đến từ client. Reverse proxy cũng retry: Nginx với `proxy_next_upstream` chuyển request sang backend khác khi backend đầu lỗi kết nối hoặc timeout. Từ 1.9.13 nó không retry `POST`/`PATCH` đã gửi đi, nhưng ai đó bật `proxy_next_upstream error timeout non_idempotent;` thì một `POST /orders` đã ghi DB xong, chỉ timeout ở bước trả response, sẽ được gửi lại và tạo đơn lần hai, mà client không hề retry. Chi tiết và cách giới hạn số lần thử ở bài [Reverse proxy với Nginx](/posts/reverse-proxy-nginx-routing).

:::til[Exactly-once của Kafka chỉ áp dụng trong phạm vi Kafka]{level=senior}
Kafka có exactly-once semantics (idempotent producer + transaction + consumer `isolation.level=read_committed`), nhưng nó chỉ bảo đảm cho luồng **đọc từ Kafka, xử lý, ghi lại vào Kafka** (Kafka Streams dùng đúng cơ chế này). Ngay khi consumer ghi vào PostgreSQL, gọi API cổng thanh toán hay gửi email, side effect đó nằm ngoài transaction của Kafka; crash giữa lúc ghi DB và commit offset vẫn dẫn tới xử lý lại. Muốn đúng thì consumer vẫn phải tự idempotent.
:::

## 2. Ba cách làm một thao tác idempotent

### 2.1. Idempotent tự nhiên: viết lệnh dạng "đặt giá trị", không phải "thay đổi giá trị"

```sql
-- Không idempotent: chạy lại là cộng thêm lần nữa
UPDATE account SET balance = balance + 100000 WHERE id = 'A';

-- Idempotent: đặt trạng thái đích, có điều kiện chuyển trạng thái
UPDATE booking SET status = 'PAID', paid_at = now()
WHERE id = 981 AND status = 'PENDING_PAYMENT';
-- Lần hai: 0 dòng bị ảnh hưởng, không có gì thay đổi
```

Câu thứ hai là **conditional update theo state machine**: chỉ chuyển `PENDING_PAYMENT → PAID`, nên chạy bao nhiêu lần cũng vậy. Số dòng bị ảnh hưởng (`0` hay `1`) cho biết lần này có phải lần đầu không.

### 2.2. Unique constraint và upsert

Để DB, thứ duy nhất nhìn thấy mọi request đồng thời, làm trọng tài:

```sql
-- PostgreSQL
INSERT INTO booking (user_id, request_id, homestay_id, checkin, checkout)
VALUES (42, 'b1c9...', 7, '2026-12-20', '2026-12-23')
ON CONFLICT (user_id, request_id) DO NOTHING
RETURNING id;   -- không trả dòng nào nghĩa là đã có

-- MySQL
INSERT INTO booking (user_id, request_id, homestay_id, checkin, checkout)
VALUES (42, 'b1c9...', 7, '2026-12-20', '2026-12-23')
ON DUPLICATE KEY UPDATE id = id;   -- no-op, affected rows = 0 nếu đã có
```

:::pitfall[INSERT IGNORE của MySQL nuốt nhiều lỗi hơn lỗi trùng khoá]{level=mid}
`INSERT IGNORE` có vẻ là cách nhanh nhất để "bỏ qua nếu trùng", nhưng nó hạ **mọi** lỗi có thể bỏ qua thành warning, không riêng duplicate key: chuỗi quá dài bị cắt, giá trị sai kiểu bị chuyển về mặc định, vi phạm foreign key bị bỏ qua lặng lẽ, kể cả khi bật strict mode. Bạn tưởng đang chống trùng mà thực ra đang ghi dữ liệu hỏng. Dùng `INSERT ... ON DUPLICATE KEY UPDATE id = id` (no-op) hoặc bắt lỗi `1062` một cách tường minh. PostgreSQL `ON CONFLICT (cột) DO NOTHING` chỉ bỏ qua đúng xung đột trên constraint đã chỉ định.
:::

### 2.3. Bảng khử trùng (dedupe store)

Khi thao tác không có khoá tự nhiên, ghi lại "đã xử lý cái này rồi" vào một bảng riêng: bảng idempotency key cho API, bảng `processed_message` cho consumer. Điều kiện bắt buộc: ghi vào bảng dedupe và ghi thay đổi nghiệp vụ trong **cùng một transaction**, nếu không sẽ có khe hở giữa hai lần ghi.

:::tradeoff[Chọn cách nào để idempotent]{level=senior}
- **Conditional update / state machine**: rẻ nhất, không cần bảng thêm, đúng với mọi thao tác chuyển trạng thái. Không áp dụng được cho thao tác tạo mới hay cộng dồn.
- **Unique constraint trên khoá nghiệp vụ** (`(user_id, request_id)`, `(order_id, payment_attempt)`): chặn trùng ngay ở DB kể cả khi hai request chạy song song; tốn một index. Cần một khoá do client cung cấp hoặc khoá tự nhiên.
- **Dedupe store riêng** (idempotency key, processed message): tổng quát nhất, lưu được cả response để trả lại; tốn bảng, index, job dọn dẹp, và bắt buộc cùng transaction với thay đổi nghiệp vụ.
- **Dedupe ở Redis**: nhanh, có TTL sẵn, nhưng không cùng transaction với DB, nên chỉ dùng như bộ lọc sớm, không phải nguồn sự thật.
Hệ thống tiền thường kết hợp: idempotency key ở API, state machine cho trạng thái giao dịch, unique constraint trên bút toán ledger.
:::

## 3. Idempotency-Key ở API: cài đặt và chạy thử

Bảng lưu key (PostgreSQL):

```sql
CREATE TABLE idempotency_record (
  client_id      text        NOT NULL,
  idem_key       text        NOT NULL,
  request_hash   char(64)    NOT NULL,          -- SHA-256 của body đã chuẩn hoá
  status         text        NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
  http_status    int,
  response_body  text,                          -- text, không phải jsonb (xem pitfall bên dưới)
  created_at     timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  PRIMARY KEY (client_id, idem_key)
);
CREATE INDEX idempotency_record_expires ON idempotency_record (expires_at);  -- cho job dọn dẹp
```

Luồng xử lý trong **một transaction**: claim key → nghiệp vụ → lưu response. Phần lõi (JDBC thuần cho dễ chạy thử; trong Spring thì là một method `@Transactional` dùng `JdbcTemplate`):

```java
ApiResponse pay(String clientId, String key, PaymentRequest req) throws Exception {
    String hash = sha256(canonicalJson(req));
    try (Connection c = dataSource.getConnection()) {
        c.setAutoCommit(false);
        try {
            int claimed = update(c, """
                INSERT INTO idempotency_record (client_id, idem_key, request_hash, status)
                VALUES (?, ?, ?, 'IN_PROGRESS')
                ON CONFLICT (client_id, idem_key) DO NOTHING""", clientId, key, hash);
            // Nếu transaction khác đang giữ cùng key, câu INSERT trên CHỜ tới khi nó commit/rollback

            if (claimed == 0) {                               // key đã có: replay hoặc dùng sai key
                StoredRecord r = findRecord(c, clientId, key);
                c.commit();
                if (!r.requestHash().equals(hash)) return new ApiResponse(422, "{\"error\":\"IDEMPOTENCY_KEY_REUSED\"}");
                return new ApiResponse(r.httpStatus(), r.responseBody());   // trả lại đúng response cũ
            }

            ApiResponse result;
            int debited = update(c, "UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?",
                    req.amount(), req.from(), req.amount());
            if (debited == 0) {
                result = new ApiResponse(422, "{\"error\":\"INSUFFICIENT_BALANCE\"}");  // kết quả nghiệp vụ: lưu lại
            } else {
                update(c, "UPDATE account SET balance = balance + ? WHERE id = ?", req.amount(), req.to());
                long paymentId = insertPayment(c, req);
                result = new ApiResponse(201, "{\"payment_id\":" + paymentId + "}");
            }
            update(c, """
                UPDATE idempotency_record SET status = 'COMPLETED', http_status = ?, response_body = ?
                WHERE client_id = ? AND idem_key = ?""", result.status(), result.body(), clientId, key);
            c.commit();
            return result;
        } catch (Exception e) {
            c.rollback();      // lỗi hạ tầng: key cũng biến mất, client retry sẽ chạy lại từ đầu
            throw e;
        }
    }
}
```

Mình chạy bản đầy đủ (Java 21, PostgreSQL 16, driver 42.7) với tài khoản A có 1.000.000, bắn **20 request cùng key cùng lúc** bằng virtual thread, mỗi request chuyển 300.000:

```text
distinct responses = [ApiResponse[status=201, body={"payment_id":1}]]
same key, other amount -> ApiResponse[status=422, body={"error":"IDEMPOTENCY_KEY_REUSED"}]
new key -> ApiResponse[status=201, body={"payment_id":2}]
payments = 2, balance A = 400000
```

20 request chỉ tạo một giao dịch, cả 20 nhận cùng một response; dùng lại key với số tiền khác bị từ chối; key mới tạo giao dịch thứ hai. Số dư cuối 400.000 đúng bằng hai lần trừ.

:::til[PostgreSQL bắt INSERT thứ hai chờ khi khoá unique đang bị một transaction chưa commit giữ]{level=senior}
Khi transaction A đã insert key `k1` nhưng chưa commit, transaction B chạy `INSERT ... ON CONFLICT DO NOTHING` với cùng key **không** trả về ngay: nó chờ A kết thúc. A commit thì B nhận "0 dòng" (đã có); A rollback thì B insert thành công. Mình đo được B chờ đúng khoảng 2 giây A còn mở. Đây là lý do cách "claim key trong cùng transaction với nghiệp vụ" tự xử lý được request đồng thời mà không cần lock riêng. Đổi lại, request trùng giữ một connection trong lúc chờ, nên transaction phải ngắn; InnoDB cũng chờ tương tự (nó đặt lock trên bản ghi trùng).
:::

:::pitfall[Lưu response vào cột jsonb làm replay không còn giống hệt]{level=mid}
Lần đầu chạy thử mình lưu `response_body` dạng `jsonb`, và 20 request trả về hai "response khác nhau": `{"payment_id":1}` của request đầu và `{"payment_id": 1}` của các replay. `jsonb` lưu dạng đã parse, khi đọc ra PostgreSQL định dạng lại (thêm khoảng trắng, sắp lại thứ tự key, bỏ key trùng). Client so sánh chuỗi hoặc kiểm tra chữ ký trên body sẽ thấy khác. Lưu response dạng `text`/`bytea` (cùng các header quan trọng như `Location`) nếu cần replay giống từng byte.
:::

:::tradeoff[Claim key trong một transaction hay hai pha IN_PROGRESS rồi COMPLETED]{level=senior}
- **Một transaction** (cách ở trên): key, nghiệp vụ và response commit cùng nhau. Đơn giản, không bao giờ có key "mồ côi". Chỉ đúng khi toàn bộ nghiệp vụ nằm trong cùng một DB và chạy nhanh.
- **Hai pha**: commit key `IN_PROGRESS` trước (transaction ngắn), gọi hệ thống ngoài (cổng thanh toán, service khác), rồi commit `COMPLETED` + response. Bắt buộc khi có lời gọi ra ngoài, vì không thể giữ transaction DB mở trong lúc chờ HTTP vài giây. Request trùng trong lúc đó nhận `409`. Giá: phải xử lý key kẹt `IN_PROGRESS` khi process chết giữa chừng (lưu `locked_until`, cho phép nhận lại sau khi hết hạn), và lời gọi ra ngoài cũng phải idempotent (truyền cùng key xuống cổng thanh toán) để lần chạy lại không trừ tiền hai lần.
:::

## 4. Case study: booking trùng vì `request_id` không có UNIQUE

### 4.1. Bối cảnh

Project đặt homestay mẫu của khoá học có API `POST /api/v1/bookings` với body chứa `request_id`, và bảng `booking` có cột `request_id text NOT NULL`, nhưng **không có unique constraint**. Luồng đặt phòng: trong một transaction, `SELECT ... FOR UPDATE` các dòng `homestay_availability` (mỗi đêm một dòng) còn `AVAILABLE`, đủ số đêm thì chuyển sang `BOOKED` và insert booking.

### 4.2. Điều gì xảy ra khi client retry

Lần 1 commit thành công nhưng response bị mất. Lần 2 tới với cùng `request_id`:

- Không có gì kiểm tra `request_id`, nên lần 2 chạy lại toàn bộ luồng.
- Các đêm đã là `BOOKED`, `SELECT ... FOR UPDATE` lọc theo `status = 'AVAILABLE'` trả về ít dòng hơn số đêm, service trả lỗi **HOMESTAY_BUSY**.
- Người dùng thấy "phòng đã có người đặt", trong khi chính họ vừa đặt thành công. Họ đi đặt homestay khác, giờ có **hai booking thật** và một lần bị trừ tiền ngoài ý muốn.

Điểm đáng học: lock bi quan đã chặn được việc đặt trùng cùng đêm, nên bug không lộ ra dưới dạng "double booking" mà dưới dạng **một lỗi sai cho một thao tác thành công**. Với tài nguyên không độc quyền (đơn hàng, giao dịch nạp tiền), cùng lỗ hổng đó tạo bản ghi trùng trực tiếp.

### 4.3. Sửa

```sql
ALTER TABLE booking ADD CONSTRAINT booking_user_request_uq UNIQUE (user_id, request_id);
```

Service: đầu transaction, `INSERT ... ON CONFLICT (user_id, request_id) DO NOTHING RETURNING id`; nếu không trả dòng, đọc booking đã có và trả về **như lần đầu thành công** (cùng `booking_id`, `201` hoặc `200`). Thứ tự quan trọng: claim `request_id` *trước* khi lock availability, để retry không bao giờ chạm tới logic "còn phòng không".

:::pitfall[Lưu request_id mà không có UNIQUE constraint thì không chống trùng được gì]{level=mid}
Một cột `request_id NOT NULL` mà không có unique index chỉ là dữ liệu trang trí. Kiểm tra bằng code (`existsByRequestId` rồi mới insert) cũng không đủ: hai request đồng thời đều thấy "chưa có" rồi cùng insert. Chỉ constraint trong DB mới là trọng tài cho mọi request song song. Scope constraint theo người gọi (`(user_id, request_id)`), và với bảng đã có dữ liệu trùng thì phải dọn trước khi thêm constraint (PostgreSQL có thể tạo unique index `CONCURRENTLY` rồi gắn vào constraint để tránh khoá bảng lâu).
:::

Một lỗi kèm theo trong cùng đoạn code: gửi email và publish event Kafka **bên trong** transaction đặt phòng. Commit thất bại thì email "đặt thành công" đã đi; crash sau commit thì event bị mất. Cách sửa chuẩn là **transactional outbox**: ghi event vào bảng `outbox` trong cùng transaction, một tiến trình riêng đọc outbox và publish. Outbox là at-least-once, nên consumer phía sau phải idempotent (xem [phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan)).

Bài [Code review: hai buổi review mẫu](/posts/code-review-bat-dong-va-review-mau) review chính luồng đặt phòng này và viết các lỗi trên (thiếu UNIQUE cho `request_id`, email và event trong transaction) thành comment review có nhãn, kèm hậu quả và đề xuất sửa.

## 5. Lock không thay thế được idempotency

Một phản xạ hay gặp: "bọc thao tác trong distributed lock Redis là hết trùng". Code lock của repo khoá học dùng `SET key 1 NX PX ttl`:

```java
Boolean ok = redisTemplate.opsForValue().setIfAbsent(lockKey, "1", ttl);  // value hằng số "1"
// ... làm việc ...
redisTemplate.delete(lockKey);                                             // DEL không kiểm tra chủ
```

:::pitfall[Lock chặn chạy song song, không chặn chạy lặp lại]{level=senior}
Lock chỉ đảm bảo hai request không chạy **cùng lúc**. Retry tới sau khi lần đầu đã xong và nhả lock sẽ lấy được lock và làm lại từ đầu: trừ tiền lần hai. Thêm hai lỗ hổng: lock hết TTL trong khi lần đầu còn chạy (GC pause, DB chậm) thì lần hai chạy song song; và `DEL` mù với value hằng số `"1"` cho phép một client xoá lock của client khác (cần token ngẫu nhiên + so sánh rồi xoá bằng Lua). Idempotency cần một **bản ghi bền** rằng việc đã xong (unique constraint, bảng dedupe), lock chỉ là tối ưu để giảm tranh chấp. Nếu vẫn cần lock cho tài nguyên chung, dùng fencing token mà DB kiểm tra được, hoặc lock trong DB (`SELECT ... FOR UPDATE`, advisory lock, xem [transaction và locking](/posts/transaction-isolation-locking)).
:::

## Bài tập

### Bài 1: Nạp tiền ví qua webhook của ngân hàng

Đề (diễn giải): ngân hàng gọi webhook `POST /topups` mỗi khi có tiền chuyển vào, có thể gọi lại nhiều lần, đôi khi hai lần gần như cùng lúc. Thiết kế bảng và handler sao cho ví chỉ được cộng một lần.

Lời giải:

```sql
CREATE TABLE topup (
  bank_txn_id  text PRIMARY KEY,           -- mã giao dịch phía ngân hàng: khoá tự nhiên
  wallet_id    bigint NOT NULL,
  amount       bigint NOT NULL CHECK (amount > 0),
  received_at  timestamptz NOT NULL DEFAULT now()
);
-- Trong một transaction:
INSERT INTO topup (bank_txn_id, wallet_id, amount) VALUES (:txn, :wallet, :amount)
ON CONFLICT (bank_txn_id) DO NOTHING;
-- chỉ khi INSERT trả 1 dòng:
UPDATE wallet SET balance = balance + :amount WHERE id = :wallet;
COMMIT;
```

Webhook thứ hai cùng `bank_txn_id` chờ ở unique index rồi nhận 0 dòng, bỏ qua việc cộng tiền và vẫn trả `200`. Senior sẽ thêm: xác minh chữ ký webhook, kiểm tra `amount` khớp khi trùng (khác là sự cố cần alert, không âm thầm bỏ qua), và job đối soát với sao kê ngân hàng.

## Câu hỏi phỏng vấn

### Junior

:::interview[Idempotency là gì và vì sao hệ thống phân tán cần nó?]{level=junior}
Thao tác idempotent cho cùng trạng thái cuối dù chạy một hay nhiều lần. Hệ thống phân tán cần nó vì bên gửi không phân biệt được "request bị mất" với "response bị mất", nên phải retry, và retry biến mọi kênh thành at-least-once. Bên nhận idempotent thì retry an toàn.
:::

:::interview[Vì sao kiểm tra "đã tồn tại chưa" bằng code rồi mới insert không đủ chống trùng?]{level=junior}
Hai request đồng thời cùng chạy câu kiểm tra, cùng thấy "chưa có", rồi cùng insert. Đây là race check-then-act. Chỉ unique constraint trong DB mới thấy mọi request song song và chặn được bản ghi thứ hai.
:::

### Mid

:::interview[At-most-once, at-least-once, exactly-once khác nhau thế nào?]{level=mid}
At-most-once: không retry, có thể mất. At-least-once: retry tới khi có ack, có thể trùng. Exactly-once delivery thực chất không đạt được qua mạng không tin cậy; cái làm được là exactly-once processing, tức at-least-once cộng với bên nhận khử trùng (idempotent consumer, unique constraint, dedupe store).
:::

:::interview[Distributed lock có thay cho idempotency được không?]{level=mid}
Không. Lock chỉ ngăn hai lần chạy cùng lúc; retry tới sau khi lần đầu nhả lock vẫn chạy lại. Lock còn có thể hết hạn khi lần đầu chưa xong. Idempotency cần bản ghi bền rằng việc đã làm (unique constraint, dedupe table); lock chỉ là tối ưu giảm tranh chấp.
:::

### Senior

:::interview[Khi nào claim idempotency key trong một transaction, khi nào dùng hai pha?]{level=senior}
Một transaction khi toàn bộ nghiệp vụ nằm trong cùng DB và ngắn: key, thay đổi và response commit cùng nhau, request đồng thời tự chờ ở unique index. Hai pha (commit IN_PROGRESS, gọi ra ngoài, commit COMPLETED) khi có lời gọi hệ thống ngoài, vì không thể giữ transaction mở trong lúc chờ HTTP; phải xử lý key kẹt bằng lease hết hạn, trả 409 cho request trùng đang chạy, và truyền key xuống hệ thống ngoài để chính lời gọi đó cũng idempotent.
:::

:::interview[Một bug: người dùng báo "phòng đã có người đặt" nhưng thực ra họ vừa đặt thành công. Bạn điều tra thế nào?]{level=senior}
Nghi ngay retry của một request đã thành công: response mất, client gửi lại, lần hai chạy lại toàn bộ luồng và thấy các đêm đã BOOKED (bởi chính lần một). Kiểm tra log theo request_id, xem có hai request cùng request_id cách nhau vài giây không, và xem bảng có unique constraint trên request_id không. Sửa: unique (user_id, request_id), claim nó trước khi lock availability, trả lại booking cũ cho lần lặp.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| idempotent | /ˌaɪ.dəmˈpoʊ.tənt/ | chạy nhiều lần như một lần | "The handler is idempotent, so redelivered messages are harmless." |
| at-least-once delivery | /æt liːst wʌns dɪˈlɪv.ər.i/ | giao ít nhất một lần | "Kafka consumers are at-least-once by default, so we deduplicate." |
| deduplication | /diːˌduː.plɪˈkeɪ.ʃən/ | khử trùng lặp | "Deduplication happens in the same transaction as the business write." |
| check-then-act | /tʃek ðen ækt/ | kiểm tra rồi hành động (race) | "Checking for existence in code is a check-then-act race." |
| upsert | /ˈʌp.sɜːrt/ | chèn hoặc cập nhật | "We use an upsert with ON CONFLICT DO NOTHING." |
| conditional update | /kənˈdɪʃ.ən.əl ˈʌp.deɪt/ | cập nhật có điều kiện | "A conditional update only moves the order out of PENDING once." |
| fencing token | /ˈfen.sɪŋ ˈtoʊ.kən/ | token tăng dần chống lock cũ | "Without a fencing token, an expired lock holder can still write." |
| replay | /ˈriː.pleɪ/ | trả lại / phát lại | "A retry with the same key gets a replay of the original response." |
| transactional outbox | /trænˈzæk.ʃən.əl ˈaʊt.bɑːks/ | bảng outbox trong transaction | "We publish events through a transactional outbox to avoid dual writes." |
| race condition | /reɪs kənˈdɪʃ.ən/ | tranh chấp đồng thời | "Two concurrent retries hit a race condition unless the database arbitrates." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
