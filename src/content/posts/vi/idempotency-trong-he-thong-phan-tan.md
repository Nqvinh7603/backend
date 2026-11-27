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

Ở mỗi chặng của hệ thống phân tán, bên gửi không nhận được xác nhận thì gửi lại, nên một việc có thể tới nơi hai, ba lần (**at-least-once**). Idempotency giúp "tới nhiều lần" cho kết quả như "tới một lần". [Phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan) lo Kafka và IPN; hợp đồng API (header, status code) ở [Async job, Idempotency-Key và tài liệu API](/posts/rest-api-async-job-va-idempotency-key).

:::summary
- Không phân biệt được "request mất" với "response mất" nên phải retry: mọi kênh là at-least-once.
- Exactly-once làm được ở mức **xử lý** (at-least-once + bên nhận khử trùng), không phải ở mức giao nhận.
- Ba cách: conditional update theo state machine, unique constraint/upsert, bảng dedupe cùng transaction với nghiệp vụ.
- Idempotency-Key: claim key bằng `INSERT ... ON CONFLICT DO NOTHING` trong cùng transaction; request trùng tự chờ ở unique index.
- Có lời gọi ra ngoài: hai pha `IN_PROGRESS` → `COMPLETED`, truyền key xuống hệ thống ngoài.
- Bẫy số 1: lưu `request_id` mà không có UNIQUE, hoặc kiểm tra "đã có chưa" bằng code, thì không chống trùng được gì.
- Lock chặn chạy song song, không chặn chạy lặp lại.

**Hình dung:** idempotency giống sổ ký nhận ở quầy: ai mang cùng số phiếu tới lần hai thì được chỉ vào chữ ký cũ, không được phát hàng lần nữa.
:::

::::sheet
### Vì sao phải retry
Bên gửi không phân biệt được "request mất" với "response mất", nên buộc phải **retry**. Mọi kênh vì thế là **at-least-once**, và retry có thể làm trùng.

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

### Exactly-once nằm ở bên nhận
Không có exactly-once **delivery**. Làm được exactly-once **processing**: at-least-once cộng bên nhận nhận ra lần hai và không làm lại.

| Mức | Cách làm | Hậu quả |
| --- | --- | --- |
| At-most-once | Gửi một lần, không retry | Có thể mất |
| At-least-once | Retry tới khi có ack | Có thể trùng |
| Exactly-once processing | At-least-once + khử trùng | Phải tự xây |

### Ba cách làm idempotent
Viết lệnh dạng "đặt trạng thái đích" thay vì "cộng thêm", để **unique constraint** làm trọng tài, hoặc ghi "đã xử lý" vào **bảng dedupe** cùng transaction với nghiệp vụ.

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

### Idempotency-Key ở API
Trong **một transaction**: claim key bằng `INSERT ... ON CONFLICT DO NOTHING`, chạy nghiệp vụ, lưu response vào cùng dòng. 20 request cùng key cùng lúc chỉ tạo một giao dịch.

- Claim được: chạy nghiệp vụ, lưu response, `COMPLETED`
- Key đã có, cùng hash: trả lại đúng response cũ
- Key đã có, khác hash: `422 IDEMPOTENCY_KEY_REUSED`
- Gọi ra ngoài: hai pha `IN_PROGRESS` → `COMPLETED`

### Lock không thay được idempotency
Lock chỉ ngăn hai lần chạy **cùng lúc**. Retry tới sau khi lần đầu nhả lock vẫn làm lại từ đầu; idempotency cần **bản ghi bền** rằng việc đã xong.

```mermaid
flowchart TD
  A["Lần 1: lấy lock, trừ tiền"] --> B["Nhả lock, response mất"]
  B --> C["Retry: lấy lock lại được"]
  C --> D["Trừ tiền lần hai"]
  E["UNIQUE (user_id, request_id)"] -->|"chặn"| D
```

### Ghi nhớ
- Mọi kênh là at-least-once, bên nhận phải khử trùng.
- Bảng dedupe và nghiệp vụ phải cùng một transaction.
- Request trùng tự chờ ở unique index, không cần lock riêng.
- Redis dedupe chỉ là bộ lọc sớm, không phải nguồn sự thật.
### Điểm phỏng vấn
- Có exactly-once delivery không? → Không, chỉ exactly-once processing nhờ khử trùng.
- Request trùng đồng thời xử lý sao? → `INSERT` thứ hai chờ ở unique index.
- Distributed lock thay idempotency được? → Không, lock không chặn chạy lặp lại.
### Lỗi thường gặp
- Lưu `request_id` mà không có UNIQUE: chỉ là dữ liệu trang trí.
- Kiểm tra `existsByRequestId` rồi insert: hai request đồng thời cùng lọt.
- `DEL` lock với value hằng số, xoá nhầm lock của client khác.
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

## 1. Vì sao không có "exactly-once" miễn phí

**Ý chính:** bên gửi phải retry, nên chỉ bên **nhận** khử trùng mới cho được exactly-once.

| Mức | Cách làm | Hậu quả |
| --- | --- | --- |
| At-most-once | Gửi một lần, không retry | Có thể mất |
| At-least-once | Retry tới khi nhận được ack | Có thể trùng |
| Exactly-once | At-least-once + bên nhận khử trùng | Phải tự xây |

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

Vì vậy người ta nói "exactly-once processing" (hay effectively-once), không nói "exactly-once delivery".

::::deep[Retry đến từ cả reverse proxy, và giới hạn exactly-once của Kafka]
Phía bên gửi, retry sao cho không thành retry storm (chỉ retry lỗi tạm thời, giới hạn số lần, backoff có jitter, circuit breaker khi bên kia đã chết hẳn) có ở [Timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker). [Bài giao tiếp đồng bộ REST và gRPC](/posts/giao-tiep-dong-bo-rest-grpc-http2) dùng cùng bảng mức bảo đảm này và chỉ bật retry của gRPC cho method idempotent.

Reverse proxy cũng retry: Nginx với `proxy_next_upstream` chuyển request sang backend khác khi backend đầu lỗi kết nối hoặc timeout. Từ 1.9.13 nó không retry `POST`/`PATCH` đã gửi đi.

Nhưng nếu ai đó bật `proxy_next_upstream error timeout non_idempotent;`, một `POST /orders` đã ghi DB xong, chỉ timeout ở bước trả response, sẽ được gửi lại và tạo đơn lần hai, mà client không hề retry. Chi tiết và cách giới hạn số lần thử ở bài [Reverse proxy với Nginx](/posts/reverse-proxy-nginx-routing).

:::til[Exactly-once của Kafka chỉ áp dụng trong phạm vi Kafka]{level=senior}
Exactly-once của Kafka (idempotent producer + transaction + consumer `isolation.level=read_committed`) chỉ bảo đảm cho luồng **đọc từ Kafka, xử lý, ghi lại vào Kafka** (Kafka Streams dùng đúng cơ chế này). Ghi vào PostgreSQL, gọi API cổng thanh toán hay gửi email là side effect nằm ngoài transaction của Kafka. Crash giữa lúc ghi DB và commit offset vẫn dẫn tới xử lý lại, nên consumer vẫn phải tự idempotent.
:::
::::

## 2. Ba cách làm một thao tác idempotent

**Ý chính:** đặt trạng thái đích thay vì cộng thêm, để unique constraint làm trọng tài, hoặc dùng bảng dedupe cùng transaction.

### 2.1. Idempotent tự nhiên: "đặt giá trị", không "thay đổi giá trị"

```sql
-- Không idempotent: chạy lại là cộng thêm lần nữa
UPDATE account SET balance = balance + 100000 WHERE id = 'A';

-- Idempotent: đặt trạng thái đích, có điều kiện chuyển trạng thái
UPDATE booking SET status = 'PAID', paid_at = now()
WHERE id = 981 AND status = 'PENDING_PAYMENT';
-- Lần hai: 0 dòng bị ảnh hưởng, không có gì thay đổi
```

Đây là **conditional update theo state machine** (chỉ cho `PENDING_PAYMENT → PAID`). Số dòng bị ảnh hưởng (`0` hay `1`) cho biết có phải lần đầu.

### 2.2. Unique constraint và upsert

DB thấy mọi request đồng thời nên làm trọng tài tốt nhất.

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

::::deep[MySQL: vì sao không dùng INSERT IGNORE để bỏ qua trùng]
:::pitfall[INSERT IGNORE của MySQL nuốt nhiều lỗi hơn lỗi trùng khoá]{level=mid}
`INSERT IGNORE` hạ **mọi** lỗi bỏ qua được thành warning, không riêng duplicate key, kể cả khi bật strict mode. Chuỗi quá dài bị cắt, sai kiểu bị về mặc định, vi phạm foreign key bị bỏ qua lặng lẽ: tưởng chống trùng mà thực ra ghi dữ liệu hỏng.

Dùng `INSERT ... ON DUPLICATE KEY UPDATE id = id` (no-op) hoặc bắt lỗi `1062` tường minh. `ON CONFLICT (cột) DO NOTHING` của PostgreSQL chỉ bỏ qua đúng xung đột trên constraint đã chỉ định.
:::

[Bài giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) dùng đúng cách này cho nút đặt hàng: unique `(user_id, request_id)` trên `orders` chặn double click, trong cùng transaction với bước trừ kho.
::::

### 2.3. Bảng khử trùng (dedupe store)

Không có khoá tự nhiên thì ghi "đã xử lý" vào bảng riêng (idempotency key, `processed_message`), **cùng transaction** với nghiệp vụ.

| Cách | Mạnh | Giá / giới hạn |
| --- | --- | --- |
| Conditional update | Rẻ nhất, không cần bảng thêm | Không dùng cho tạo mới hay cộng dồn |
| Unique constraint trên khoá nghiệp vụ | Chặn trùng ở DB kể cả chạy song song | Cần khoá do client cấp hoặc khoá tự nhiên |
| Dedupe store riêng | Tổng quát nhất, lưu được response | Bảng, index, job dọn; bắt buộc cùng transaction |
| Dedupe ở Redis | Nhanh, có TTL | Chỉ là bộ lọc sớm, không phải nguồn sự thật |

::::deep[Chi tiết từng cách và ví dụ dedupe ngắn hạn]
- Nếu không cùng transaction sẽ có khe hở. Upsert là "chèn, nếu đã có thì làm việc khác (ở đây: không làm gì)".
- Conditional update đúng với mọi thao tác chuyển trạng thái. Unique constraint tốn một index; ví dụ khoá: `(user_id, request_id)`, `(order_id, payment_attempt)`. Dedupe store riêng gồm idempotency key, processed message. Redis không cùng transaction với DB.
- Hệ thống tiền thường kết hợp: idempotency key ở API, state machine cho trạng thái giao dịch, unique constraint trên bút toán ledger.
- Biến thể ngắn hạn ở [thiết kế chat kiểu Discord](/posts/thiet-ke-he-thong-chat-discord): client gắn `nonce` vào mỗi tin, server nhớ `(user_id, nonce) → message_id` vài phút, gửi lại thì trả tin cũ thay vì tạo tin mới.
::::

## 3. Idempotency-Key ở API: cài đặt và chạy thử

**Ý chính:** một transaction: claim key, chạy nghiệp vụ, lưu response vào cùng dòng.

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

| Nhánh | Handler làm gì |
| --- | --- |
| Claim được key (insert 1 dòng) | Chạy nghiệp vụ, lưu `http_status` + `response_body`, `COMPLETED`, commit |
| Key đã có, cùng hash | Replay: trả lại đúng response cũ |
| Key đã có, khác hash | Dùng sai key: `422 IDEMPOTENCY_KEY_REUSED` |

Lỗi nghiệp vụ (thiếu số dư) được lưu như kết quả; lỗi hạ tầng thì rollback, key mất theo. Chạy thử: **20 request cùng key cùng lúc** chỉ tạo một giao dịch.

::::deep[Code Java đầy đủ và kết quả chạy 20 request đồng thời]
Phần lõi (JDBC thuần cho dễ chạy thử; trong Spring thì là một method `@Transactional` dùng `JdbcTemplate`):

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

Bản đầy đủ chạy với Java 21, PostgreSQL 16, driver 42.7. Tài khoản A có 1.000.000; 20 request cùng key bắn cùng lúc bằng virtual thread, mỗi request chuyển 300.000:

```text
distinct responses = [ApiResponse[status=201, body={"payment_id":1}]]
same key, other amount -> ApiResponse[status=422, body={"error":"IDEMPOTENCY_KEY_REUSED"}]
new key -> ApiResponse[status=201, body={"payment_id":2}]
payments = 2, balance A = 400000
```

20 request chỉ tạo một giao dịch, cả 20 nhận cùng một response. Dùng lại key với số tiền khác bị từ chối; key mới tạo giao dịch thứ hai. Số dư cuối 400.000 đúng bằng hai lần trừ.

:::pitfall[Lưu response vào cột jsonb làm replay không còn giống hệt]{level=mid}
Lần đầu chạy thử mình lưu `response_body` dạng `jsonb`, và 20 request trả về hai "response khác nhau": `{"payment_id":1}` của request đầu và `{"payment_id": 1}` của các replay. `jsonb` lưu dạng đã parse, khi đọc ra PostgreSQL định dạng lại (thêm khoảng trắng, sắp lại thứ tự key, bỏ key trùng).

Client so sánh chuỗi hoặc kiểm tra chữ ký trên body sẽ thấy khác. Lưu response dạng `text`/`bytea` (cùng các header quan trọng như `Location`) nếu cần replay giống từng byte.
:::

Cùng nhu cầu ở [thiết kế URL shortener](/posts/thiet-ke-url-shortener): `POST` tạo link cần idempotency key để một lần bấm không sinh hai link.
::::

:::til[PostgreSQL bắt INSERT thứ hai chờ khi khoá unique đang bị một transaction chưa commit giữ]{level=senior}
A đã insert key `k1` nhưng chưa commit; B chạy `INSERT ... ON CONFLICT DO NOTHING` cùng key sẽ **chờ** A. A commit thì B nhận "0 dòng"; A rollback thì B insert được. Nhờ vậy request đồng thời tự xử lý, không cần lock riêng.
:::

::::deep[Đo thời gian chờ và giá của việc chờ]
Mình đo được B chờ đúng khoảng 2 giây A còn mở. Đổi lại, request trùng giữ một connection trong lúc chờ, nên transaction phải ngắn. InnoDB cũng chờ tương tự (nó đặt lock trên bản ghi trùng).
::::

:::tradeoff[Claim key trong một transaction hay hai pha IN_PROGRESS rồi COMPLETED]{level=senior}
| | Một transaction | Hai pha |
| --- | --- | --- |
| Cách | Key, nghiệp vụ, response commit cùng nhau | `IN_PROGRESS`, gọi ngoài, rồi `COMPLETED` + response |
| Dùng khi | Mọi thứ trong một DB và chạy nhanh | Có lời gọi ra ngoài (cổng thanh toán, service khác) |
| Request trùng | Chờ ở unique index | Nhận `409` |
| Giá | Không có key "mồ côi" | Key kẹt `IN_PROGRESS`; lời gọi ngoài phải idempotent |
:::

::::deep[Chi tiết hai pha]
- Hai pha bắt buộc khi có lời gọi ra ngoài, vì không thể giữ transaction DB mở trong lúc chờ HTTP vài giây.
- Key kẹt `IN_PROGRESS` khi process chết giữa chừng: lưu `locked_until`, cho nhận lại sau khi hết hạn.
- Truyền cùng key xuống cổng thanh toán để lần chạy lại không trừ tiền hai lần.
::::

## 4. Case study: booking trùng vì `request_id` không có UNIQUE

**Ý chính:** có cột `request_id` mà không UNIQUE thì retry chạy lại toàn bộ luồng; sửa bằng `UNIQUE (user_id, request_id)`.

### 4.1. Bối cảnh

`POST /api/v1/bookings` của project homestay mẫu nhận `request_id`; bảng `booking` có `request_id text NOT NULL` **không có unique constraint**. Một transaction `SELECT ... FOR UPDATE` các đêm `homestay_availability` còn `AVAILABLE`, chuyển `BOOKED`, insert booking.

### 4.2. Khi client retry

Lần 1 commit nhưng response mất; lần 2 tới cùng `request_id`:

| Bước | Điều xảy ra |
| --- | --- |
| 1 | Không gì kiểm tra `request_id`: chạy lại cả luồng |
| 2 | Đêm đã `BOOKED`, lọc `status = 'AVAILABLE'` thiếu dòng: **HOMESTAY_BUSY** |
| 3 | Người dùng đặt chỗ khác: **hai booking thật** |

Lock bi quan chặn đặt trùng đêm, nên bug lộ ra thành **một lỗi sai cho một thao tác thành công**.

### 4.3. Sửa

```sql
ALTER TABLE booking ADD CONSTRAINT booking_user_request_uq UNIQUE (user_id, request_id);
```

Đầu transaction, `INSERT ... ON CONFLICT (user_id, request_id) DO NOTHING RETURNING id`, *trước* khi lock availability; không có dòng thì trả booking cũ **như lần đầu thành công** (cùng `booking_id`, `201` hoặc `200`).

:::pitfall[Lưu request_id mà không có UNIQUE constraint thì không chống trùng được gì]{level=mid}
Cột `request_id NOT NULL` không có unique index chỉ là dữ liệu trang trí. Kiểm tra bằng code (`existsByRequestId` rồi insert) cũng không đủ: hai request đồng thời đều thấy "chưa có" rồi cùng insert.
:::

::::deep[Thêm constraint vào bảng đã có dữ liệu, và lỗi email/Kafka kèm theo]
- Chỉ constraint trong DB mới là trọng tài cho mọi request song song. Scope theo người gọi (`(user_id, request_id)`). Bảng đã có dữ liệu trùng thì dọn trước; PostgreSQL có thể tạo unique index `CONCURRENTLY` rồi gắn vào constraint để tránh khoá bảng lâu.
- Mỗi đêm một dòng `homestay_availability`. Người dùng thấy "phòng đã có người đặt" dù chính họ vừa đặt; đặt chỗ khác thì bị trừ tiền ngoài ý muốn. Với tài nguyên không độc quyền (đơn hàng, nạp tiền), lỗ hổng này tạo bản ghi trùng trực tiếp.
- Claim trước để retry không chạm tới logic "còn phòng không".
- Cùng đoạn code gửi email và event Kafka **bên trong** transaction đặt phòng. Commit thất bại thì email "đặt thành công" đã đi; crash sau commit thì event mất. Sửa bằng **transactional outbox**: ghi event vào bảng `outbox` trong cùng transaction, một tiến trình riêng đọc và publish. Outbox là at-least-once, nên consumer phía sau phải idempotent (xem [phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan)).
- Bài [Code review: hai buổi review mẫu](/posts/code-review-bat-dong-va-review-mau) review chính luồng này và viết các lỗi trên (thiếu UNIQUE cho `request_id`, email và event trong transaction) thành comment review có nhãn, kèm hậu quả và đề xuất sửa.
::::

## 5. Lock không thay thế được idempotency

**Ý chính:** lock chặn chạy song song, không chặn chạy lặp lại; cần bản ghi bền rằng việc đã xong.

Lock Redis của project (`SET key 1 NX PX ttl`):

```java
Boolean ok = redisTemplate.opsForValue().setIfAbsent(lockKey, "1", ttl);  // value hằng số "1"
// ... làm việc ...
redisTemplate.delete(lockKey);                                             // DEL không kiểm tra chủ
```

| Lỗ hổng | Hậu quả |
| --- | --- |
| Retry tới sau khi nhả lock | Trừ tiền lần hai |
| Hết TTL khi lần đầu còn chạy (GC pause, DB chậm) | Hai lần chạy song song |
| `DEL` không so token, value hằng số `"1"` | Xoá nhầm lock của client khác |

Bản ghi bền (unique constraint, bảng dedupe) mới là idempotency; lock chỉ là tối ưu giảm tranh chấp.

::::deep[Nếu vẫn cần lock]
- Dùng token ngẫu nhiên + so sánh rồi xoá bằng Lua.
- Cho tài nguyên chung: fencing token (số tăng dần mà DB kiểm tra để từ chối người giữ lock cũ), hoặc lock trong DB (`SELECT ... FOR UPDATE`, advisory lock, xem [transaction và locking](/posts/transaction-isolation-locking)).
::::

## Bài tập

### Bài 1: Nạp tiền ví qua webhook của ngân hàng

Đề: ngân hàng gọi webhook `POST /topups` mỗi khi có tiền chuyển vào, có thể gọi lại nhiều lần, đôi khi hai lần gần như cùng lúc. Thiết kế bảng và handler sao cho ví chỉ được cộng một lần.

::::deep[Lời giải Bài 1: bảng topup với bank_txn_id làm khoá]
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

Webhook thứ hai cùng `bank_txn_id` chờ ở unique index rồi nhận 0 dòng, bỏ qua việc cộng tiền và vẫn trả `200`.

Senior sẽ thêm: xác minh chữ ký webhook, kiểm tra `amount` khớp khi trùng (khác là sự cố cần alert, không âm thầm bỏ qua), và job đối soát với sao kê ngân hàng.
::::

## Ghi nhớ

- [ ] Retry là bắt buộc; chỉ có exactly-once processing, không có exactly-once delivery.
- [ ] Conditional update, unique constraint hay bảng dedupe: dedupe phải cùng transaction.
- [ ] Idempotency-Key ba nhánh: claim, replay, `422`; request trùng chờ ở unique index.
- [ ] Có lời gọi ra ngoài: hai pha `IN_PROGRESS` → `COMPLETED`, truyền key xuống.
- [ ] `request_id` không UNIQUE thì không chống trùng gì.
- [ ] Distributed lock không thay được idempotency.

Đọc thêm cho thời AI: [Gọi tool và agent trong backend](/posts/goi-tool-va-agent-trong-backend), idempotency khi chính LLM gọi lại tool có tác dụng phụ.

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
