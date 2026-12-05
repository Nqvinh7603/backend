---
title: "Idempotency phần 1: at-least-once, unique constraint và Idempotency-Key trên PostgreSQL"
description: "Vì sao mọi hệ thống phân tán đều là at-least-once, ba cách làm một thao tác idempotent, cài đặt Idempotency-Key có chạy thử với 20 request đồng thời trên PostgreSQL, case study booking trùng vì request_id không UNIQUE, và vì sao distributed lock không thay được idempotency."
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

- Không phân biệt được "request mất" với "response mất" nên phải retry: mọi kênh là **at-least-once**.
- Exactly-once làm được ở mức **xử lý** (at-least-once + bên nhận khử trùng), không phải ở mức giao nhận.
- Ba cách: conditional update theo state machine, unique constraint hay upsert, bảng dedupe cùng transaction với nghiệp vụ.
- **Idempotency-Key**: claim key bằng `INSERT ... ON CONFLICT DO NOTHING` trong cùng transaction; có lời gọi ra ngoài thì hai pha.
- Lưu `request_id` mà không có UNIQUE thì không chống trùng gì; lock chặn chạy song song, không chặn chạy lặp.

**Đọc tiếp nếu:** client của bạn retry khi timeout, hoặc bạn từng thấy hai bản ghi cho một lần bấm.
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

## 1. Vấn đề

`POST /bookings` lưu `request_id` nhưng cột **không có UNIQUE**. Lần 1 commit, response mất; retry chạy lại cả luồng, thấy đêm đã `BOOKED` và báo "phòng đã có người đặt". Khách đặt chỗ khác: **hai booking thật**, bị trừ tiền hai lần.

## 2. Ý chính

Bên gửi bắt buộc phải retry, nên chỉ bên **nhận** khử trùng mới cho được exactly-once. Người ta nói "exactly-once processing", không nói "exactly-once delivery". Reverse proxy cũng có thể retry thay client (Nginx `proxy_next_upstream` với `non_idempotent`).

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Conditional update (`WHERE status = 'PENDING'`) | chuyển trạng thái | tạo mới, cộng dồn |
| Unique constraint, upsert trên khoá nghiệp vụ | tạo bản ghi có khoá do client cấp hoặc khoá tự nhiên | không có khoá ổn định |
| Bảng dedupe cùng transaction | tổng quát, cần lưu response để replay | khác transaction với nghiệp vụ |
| Distributed lock | giảm tranh chấp | thay cho idempotency |

`balance = balance + 100000` chạy lại là cộng thêm; `status = 'PAID' WHERE status = 'PENDING_PAYMENT'` chạy lại trả **0 dòng**. Số dòng bị ảnh hưởng cho biết có phải lần đầu.

### 2.1 Idempotency-Key chạy thế nào?

Bảng `idempotency_record(client_id, idem_key, request_hash, status, http_status, response_body, expires_at)`, khoá chính `(client_id, idem_key)`.

- **Claim được** (insert 1 dòng): chạy nghiệp vụ, lưu response, `COMPLETED`, commit.
- **Key đã có, cùng hash body**: trả lại đúng response cũ.
- **Key đã có, khác hash**: `422`, client dùng sai key.

PostgreSQL bắt INSERT thứ hai **chờ** khi khoá unique đang bị transaction chưa commit giữ, nên 20 request cùng key cùng lúc chỉ tạo một giao dịch, không cần lock riêng. Có lời gọi ra ngoài (cổng thanh toán) thì không giữ transaction mở được: dùng hai pha `IN_PROGRESS` → `COMPLETED`, request trùng nhận `409`, và truyền cùng key xuống hệ thống ngoài.

## 3. Trong Java

Claim trước, trước cả khi lock tài nguyên, trong cùng transaction.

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

Hết phòng thì `lockAndBook` ném exception và cả transaction rollback, kể cả dòng vừa claim. MySQL: dùng `ON DUPLICATE KEY UPDATE id = id`, đừng dùng `INSERT IGNORE` (nó nuốt cả lỗi cắt chuỗi, sai kiểu, foreign key).

::::deep[Vì sao lock Redis không thay được idempotency]
Lock kiểu `SET key 1 NX PX ttl` rồi `DEL`:

| Lỗ hổng | Hậu quả |
| --- | --- |
| Retry tới sau khi nhả lock | trừ tiền lần hai |
| Hết TTL khi lần đầu còn chạy (GC pause, DB chậm) | hai lần chạy song song |
| `DEL` không so token, value hằng số `"1"` | xoá nhầm lock của client khác |

Bản ghi bền (unique constraint, bảng dedupe) mới là idempotency; lock chỉ giảm tranh chấp. Vẫn cần lock thì dùng token ngẫu nhiên và so rồi xoá bằng Lua; tài nguyên chung thì thêm fencing token hoặc lock trong DB.

Cùng đoạn code đặt phòng còn gửi email và event Kafka **bên trong** transaction: commit lỗi thì email "thành công" đã đi. Sửa bằng **transactional outbox**, và consumer phía sau phải idempotent.
::::

## 4. Làm việc với AI

**Giao cho AI:** migration thêm UNIQUE, handler Idempotency-Key, test 20 thread cùng key qua `CountDownLatch` trên Testcontainers.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi cột `request_id`, `idem_key` có UNIQUE constraint trong DB.
- [ ] Không có `existsByRequestId` rồi `save`: claim bằng `INSERT ... ON CONFLICT`.
- [ ] Claim cùng transaction với nghiệp vụ, trước khi lock tài nguyên.
- [ ] Retry trả kết quả như lần đầu thành công, không trả lỗi.
- [ ] Không dùng distributed lock làm cơ chế chống trùng duy nhất.

## 5. Bài tập

### Bài 1: Thiết kế webhook nạp tiền

Ngân hàng gọi `POST /topups` mỗi khi có tiền vào, có thể gọi lại nhiều lần, đôi khi hai lần gần như cùng lúc. Thiết kế bảng và handler sao cho ví chỉ được cộng một lần.

::::deep[Lời giải Bài 1]
Bảng `topup(bank_txn_id text PRIMARY KEY, wallet_id, amount, received_at)`: mã giao dịch phía ngân hàng là khoá tự nhiên.

Trong một transaction: `INSERT INTO topup ... ON CONFLICT (bank_txn_id) DO NOTHING RETURNING bank_txn_id`. Có dòng thì `UPDATE wallet SET balance = balance + :amount WHERE id = :wallet`; không có dòng thì đã xử lý, trả 200. Hai request cùng lúc: request sau chờ ở unique index rồi nhận "0 dòng". Kiểm chữ ký webhook trước mọi thứ.
::::

### Bài 2: Duyệt "chống trùng bằng Redis"

AI viết: `if (redis.setIfAbsent("pay:" + key, "1", Duration.ofSeconds(30))) { charge(); } else { return 409; }` và mô tả "đã chống trùng". Tìm hai lỗ hổng, nêu cách chứng minh, sửa.

::::deep[Lời giải Bài 2]
1. **Hết TTL khi `charge()` còn chạy** (cổng chậm 40 s): retry lấy được lock, trừ tiền hai lần. Chứng minh: `charge()` giả ngủ 35 s, gửi retry ở giây 31.
2. **Retry sau 30 s** khi lần đầu đã xong: key Redis đã hết hạn, chạy lại toàn bộ. Không có bản ghi bền nào nói "đã trừ".

Sửa: bảng `idempotency_record` trong DB với khoá chính `(client_id, idem_key)`, hai pha `IN_PROGRESS` → `COMPLETED` vì có lời gọi ra cổng; truyền cùng key xuống cổng thanh toán. Redis giữ lại làm bộ lọc sớm nếu muốn.
::::

## Tóm tắt

- Retry là bắt buộc; chỉ có exactly-once processing.
- Conditional update, unique constraint hay bảng dedupe: dedupe cùng transaction.
- Idempotency-Key: claim, replay, `422`; request trùng chờ ở unique index.
- `request_id` không UNIQUE thì không chống trùng gì.
- Lock chặn chạy song song, không chặn chạy lặp.

Đọc thêm: [Phần 2: Kafka và IPN cổng thanh toán](/posts/idempotency-kafka-va-ipn-thanh-toan).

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
