---
title: "REST API nâng cao: export bất đồng bộ, Idempotency-Key và tài liệu API"
description: "REST API ở mức senior, phần 2: export file 500 MB bằng async job (polling, webhook có chữ ký, presigned URL), chống thanh toán trùng bằng Idempotency-Key, response envelope với mã lỗi 6 chữ số, và cách viết tài liệu API cùng API map."
date: 2026-11-18
area: api-web
level: senior
kind: concept
series: backend-advanced
tags: [idempotency-key, async-job, webhook, response-envelope, api-documentation]
---

> Cụm bài **REST API nâng cao**: [1. Method idempotent, URL và phân trang](/posts/thiet-ke-rest-api-nang-cao) · **2. Async job, Idempotency-Key và tài liệu API**

Hai việc API đồng bộ không làm nổi: thao tác mất vài phút (export 500 MB) và thao tác không được chạy hai lần (thanh toán bị retry); thêm envelope, mã lỗi và tài liệu API. Nên đọc trước [phần 1](/posts/thiet-ke-rest-api-nang-cao) và [Web và HTTP](/posts/web-va-rest-api) (status 202, 303, 409, 410).

:::summary
- Việc lâu hơn timeout gateway (thường 60 giây) thành async job: `202` + `Location`, hỏi trạng thái, tải qua presigned URL.
- Worker đọc DB theo luồng, upload multipart: bộ nhớ không đổi dù file to cỡ nào.
- Webhook ký HMAC trên raw body + timestamp; receiver dedupe theo `event_id`; vẫn giữ API trạng thái.
- UNIQUE constraint chưa đủ: retry phải nhận **đúng response lần đầu**; khác body → `422`; đang xử lý → `409`.
- Mã lỗi 6 chữ số = HTTP status + số thứ tự nghiệp vụ; prefix luôn khớp status thật.
- Bẫy số 1: tạo job bằng `GET`; crawler, prefetch, proxy retry đều tạo job nặng mới.

**Hình dung:** async job như tiệm giặt: đưa đồ, nhận phiếu (`202` + `Location`), quay lại hỏi bằng phiếu. Idempotency-Key là số phiếu: đưa lại cùng phiếu thì nhận đúng túi đồ cũ, không giặt lần hai.
:::

::::sheet
### Vì sao export phải bất đồng bộ
Export 500 MB mất vài phút, lâu hơn **timeout của gateway** (thường 60 giây). Làm đồng bộ thì gãy bốn kiểu.

- Timeout: client nhận `504`, bấm lại thành hai job
- OOM: `findAll()` nạp cả kết quả vào heap
- Thread và connection DB bị chiếm vài phút
- Đứt mạng phút thứ 4 là làm lại từ đầu

### Luồng async job
`POST` tạo job trả **`202` + `Location`**, client hỏi trạng thái, rồi tải file qua **presigned URL** thẳng từ object storage.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant S as Object storage
  C->>A: POST /v1/exports
  A-->>C: 202, Location /v1/jobs/001
  C->>A: GET /v1/jobs/001
  A-->>C: DONE
  C->>A: GET /v1/jobs/001/result
  A-->>C: 303 tới presigned URL
  C->>S: tải file trực tiếp
```

### Job hỏng và webhook
Worker đọc DB và upload theo luồng nên bộ nhớ không đổi. Webhook ký **HMAC trên raw body** + timestamp; API trạng thái vẫn phải có.

| Kiểu hỏng | Cách chặn |
| --- | --- |
| Worker chết giữa chừng | Lease `locked_until`, worker khác nhặt lại |
| Kết quả hết hạn | `410 Gone`, không phải `500` |
| Đoán id job người khác | UUID và kiểm tra quyền |
| Quá tải | Giới hạn job mỗi user, `429` |

### Idempotency-Key đầy đủ
UNIQUE constraint chỉ chặn bản ghi thứ hai. Retry phải nhận lại **đúng response lần đầu**.

```mermaid
flowchart TD
  A["Request + Idempotency-Key"] --> B{"Key đã có?"}
  B -->|chưa| C["Insert IN_PROGRESS, xử lý, lưu response"]
  B -->|"có, body khác"| D["422"]
  B -->|"có, đang xử lý"| E["409 hoặc chờ"]
  B -->|"có, COMPLETED"| F["Trả response đã lưu"]
```

### Envelope và mã lỗi
Envelope `meta` + `data` cho mọi response cùng hình dạng. Mã 6 chữ số = **HTTP status + số thứ tự nghiệp vụ**.

```json
{ "meta": { "code": "400001",
    "type": "INSUFFICIENT_DEBIT_AMOUNT",
    "request_id": "c0a8012e-..." },
  "data": null }
```

### Ghi nhớ
- Key do client sinh, giữ nguyên khi retry, unique theo `(client_id, key)`.
- Lỗi validation `400` không lưu; kết quả nghiệp vụ đã chốt thì lưu.
- Hệ thống mới: Problem Details (RFC 9457) cho lỗi.
- Tài liệu API: OpenAPI sinh tự động, chạy cURL mẫu trong CI.
### Điểm phỏng vấn
- Khi nào `202` thay `201`? → Việc chưa xong, chỉ mới nhận job.
- Bảo vệ webhook receiver? → HMAC raw body, timestamp 5 phút, dedupe `event_id`.
- Cùng key, khác body? → Trả `422`, không trả kết quả cũ.
### Lỗi thường gặp
- Tạo job bằng `GET`: crawler, prefetch, proxy retry tạo job nặng mới.
- Retry nhận "Duplicated!": client tưởng thanh toán thất bại.
- Mã `400001` đi với HTTP `401`: prefix không khớp status thật.
::::

## 1. Case study: export file 500 MB

**Ý chính:** tách thành "tạo job" và "lấy kết quả"; worker xử lý theo luồng, file đi thẳng từ object storage tới client.

### 1.1. Bài toán

Admin bấm "Xuất Excel", file khoảng 500 MB, tạo mất vài phút. Làm đồng bộ thì gãy bốn kiểu:

| Kiểu gãy | Vì sao |
| --- | --- |
| **Timeout** | Client nhận `504`, server vẫn chạy; bấm lại thành hai job |
| **OOM** | `findAll()` nạp cả kết quả vào `List`: vài GB heap |
| **Giữ tài nguyên** | Thread và connection DB bị chiếm vài phút; pool cạn |
| **Không retry được** | Đứt mạng phút thứ 4 là làm lại từ đầu |

::::deep[Timeout mặc định và nguồn OOM]
- OOM (out of memory, hết heap): 500 MB dữ liệu thành vài GB heap; vài người export cùng lúc là pool cạn; thread bị chiếm là thread servlet.
- Nginx `proxy_read_timeout` mặc định 60 giây, AWS ALB idle timeout 60 giây, Cloudflare khoảng 100 giây.
- Ngoài `List`, persistence context của JPA giữ mọi entity, thư viện Excel giữ cả workbook.
::::

### 1.2. Thiết kế: async job

| Bước | Request | Response |
| --- | --- | --- |
| 1 | `POST /v1/exports` | `202 Accepted`, `Location: /v1/jobs/001` |
| 2 | `GET /v1/jobs/001` | `PROCESSING` + tiến độ, rồi `DONE` hoặc `FAILED` |
| 3 | `GET /v1/jobs/001/result` | `302/303` tới **presigned URL** (S3, MinIO, GCS), hạn ví dụ 15 phút |

File không đi qua app server. Worker đọc, ghi theo **luồng** (từng dòng rồi bỏ), nên bộ nhớ không đổi.

:::pitfall[API tạo job không được là GET]{level=mid}
`GET /products/jobs/export?name=pen`: crawler, prefetch, link preview trong Slack, retry của proxy gọi lại GET, mỗi lần một job mới. Dùng `POST`; chống bấm hai lần bằng Idempotency-Key hoặc dedupe theo (user, loại export, hash bộ lọc).
:::

::::deep[Body mẫu, code worker export theo luồng và chi tiết theo từng DB]
Body mẫu từng bước:

- `POST /v1/exports` body `{"type": "PRODUCTS", "filter": {"name": "pen"}}` → body `{"job_id": "001", "status": "PENDING", "issued_at": 1763443200000}`.
- `GET /v1/jobs/001` → `{"status": "PROCESSING", "progress": 42}`, rồi `{"status": "DONE", "updated_at": ...}` hoặc `{"status": "FAILED", "error": {...}}`.
- Presigned URL là URL ký sẵn, hết hạn sau ít phút. GET phải safe, nên tạo job (tạo resource) là `POST`; dedupe theo bộ lọc chỉ khi job cũ còn chạy.

```java
@Transactional(readOnly = true) // PostgreSQL: driver chỉ stream khi autocommit tắt
public void runExport(ExportJob job, OutputStream out) {
    jdbcTemplate.setFetchSize(1_000);           // lấy 1000 dòng mỗi lượt thay vì cả kết quả
    try (var writer = new BufferedWriter(new OutputStreamWriter(out, StandardCharsets.UTF_8))) {
        jdbcTemplate.query(
            "SELECT id, name, price FROM product WHERE name ILIKE ? ORDER BY id",
            rs -> {                              // RowCallbackHandler: từng dòng, không gom List
                writer.write(rs.getLong(1) + "," + csv(rs.getString(2)) + "," + rs.getBigDecimal(3));
                writer.newLine();
            },
            "%" + job.filterName() + "%");
    } catch (IOException e) {
        throw new UncheckedIOException(e);
    }
}
// out = stream multipart upload lên object storage, không phải file tạm khổng lồ trên đĩa pod
```

- PostgreSQL: driver chỉ dùng cursor phía server khi `autoCommit=false` và `fetchSize > 0`.
- MySQL Connector/J: cần `useCursorFetch=true` (hoặc `fetchSize = Integer.MIN_VALUE` để stream từng dòng).
- Spring Data `Stream<T>`: phải trong transaction và `detach` entity sau mỗi dòng, nếu không persistence context vẫn phình.
- Excel: dùng API streaming (Apache POI `SXSSFWorkbook`) hoặc xuất CSV.
::::

### 1.3. Polling, webhook hay đẩy realtime

**Ý chính:** polling đơn giản nhất; webhook tiết kiệm nhưng phức tạp; SSE/WebSocket cho tiến độ tức thì. Luôn giữ API trạng thái.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant W as Worker
    participant S as Object storage
    C->>A: POST /v1/exports
    A-->>C: 202 Accepted, Location /v1/jobs/001
    A->>W: đưa job vào queue
    loop Polling có backoff
        C->>A: GET /v1/jobs/001
        A-->>C: PROCESSING, Retry-After 5
    end
    W->>S: upload file theo multipart
    W->>A: cập nhật job DONE
    C->>A: GET /v1/jobs/001
    A-->>C: DONE
    C->>A: GET /v1/jobs/001/result
    A-->>C: 303 tới presigned URL
    C->>S: tải file trực tiếp
```

Webhook: client gửi `callback_url` khi tạo job (hoặc đăng ký trước); xong việc, server gọi `POST callback_url` với `{"job_id": "001", "status": "DONE"}`.

::::deep[Bảng so sánh polling, webhook và SSE/WebSocket]
:::tradeoff[Polling, webhook hay SSE/WebSocket cho job bất đồng bộ]{level=senior}
| | Polling | Webhook (callback) | SSE / WebSocket |
| --- | --- | --- | --- |
| Độ phức tạp | Thấp, một GET | Cao cả hai phía: đăng ký URL, ký, retry, receiver idempotent | Trung bình: kết nối lâu, sticky hoặc pub/sub giữa instance |
| Tài nguyên | Tốn request rỗng | Một lần gọi khi xong | Một kết nối mở mỗi client |
| Ai dùng được | Mọi client, kể cả sau firewall | Server có URL công khai (đối tác, B2B) | Trình duyệt, app đang mở |
| Hợp với | Import/export, tải thấp | Thanh toán, tích hợp đối tác, tải lớn | UI cần tiến độ tức thì |

Thực tế hay kết hợp: webhook để báo, **API trạng thái vẫn phải có** khi webhook mất. Polling nên có `Retry-After` và backoff để client không gọi mỗi 100 ms.
:::
::::

### 1.4. Các kiểu hỏng và cách xử lý

| Kiểu hỏng | Cách chặn |
| --- | --- |
| Worker chết, job kẹt `PROCESSING` | *Lease* `locked_until`; hết lease thì worker khác nhặt (`SELECT ... FOR UPDATE SKIP LOCKED`) |
| Kết quả hết hạn | `GET /result` trả `410 Gone`, không phải `500` |
| Phân quyền | `GET /jobs/{id}` kiểm tra job thuộc user; dùng UUID |
| Quá tải | Giới hạn job mỗi user/tenant, vượt thì `429` |

::::deep[Lease, hết hạn và phân quyền job]
- Lease là quyền giữ có hạn, gia hạn định kỳ; quá số lần thử thì `FAILED`. SKIP LOCKED xem ở [transaction và locking](/posts/transaction-isolation-locking).
- Lifecycle rule của object storage xoá file sau N ngày.
- Id tăng dần dễ đoán: dùng UUID và vẫn kiểm tra quyền.
::::

:::pitfall[Webhook không có chữ ký ai cũng giả được]{level=senior}
Ai biết callback URL đều gửi được `{"payment": "SUCCESS"}`. Ký `HMAC-SHA256(secret, timestamp + "." + body)` vào header, ví dụ `Signature: t=1763443200,v1=<hex>`. Bên nhận tính lại trên **raw body**, so bằng `MessageDigest.isEqual`, từ chối timestamp lệch quá 5 phút, idempotent theo `event_id`.
:::

::::deep[Code ký và xác minh chữ ký HMAC của webhook]
- Tính lại trên raw body nghĩa là không parse rồi serialize lại; `MessageDigest.isEqual` so trong thời gian hằng; giới hạn timestamp chống replay (gửi lại request cũ).
- Bên gửi retry với backoff khi không nhận `2xx`, nên bên nhận trả `2xx` nhanh rồi xử lý bất đồng bộ.

```java
static String sign(byte[] secret, long ts, String body) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(secret, "HmacSHA256"));
    return HexFormat.of().formatHex(mac.doFinal((ts + "." + body).getBytes(StandardCharsets.UTF_8)));
}

static boolean verify(byte[] secret, String header, String rawBody, long nowEpochSec) throws Exception {
    Map<String, String> kv = new HashMap<>();
    for (String p : header.split(",")) { String[] x = p.split("=", 2); kv.put(x[0], x[1]); }
    long ts = Long.parseLong(kv.get("t"));
    if (Math.abs(nowEpochSec - ts) > 300) return false;            // quá 5 phút: coi là replay
    byte[] expected = sign(secret, ts, rawBody).getBytes(StandardCharsets.US_ASCII);
    return MessageDigest.isEqual(expected, kv.get("v1").getBytes(StandardCharsets.US_ASCII));
}
// Chạy thử: đúng chữ ký -> true; sửa "DONE" thành "FAILED" -> false; gửi lại sau 1 giờ -> false
```
::::

## 2. Case study: request trùng khi thanh toán

**Ý chính:** client gửi một Idempotency-Key cho mỗi thao tác; server lưu key cùng response lần đầu và trả lại đúng response đó cho mọi lần retry.

### 2.1. Bài toán

`POST /payment-service/v1/payments` trừ tiền xong thì kết nối đứt, client timeout và retry. Hoặc người dùng bấm hai lần, hoặc kẻ tấn công replay.

Lời giải cơ bản: client gửi **Idempotency-Key** (UUID) mỗi *thao tác*; server lưu vào cột **UNIQUE**, request thứ hai bị từ chối ("Duplicated!").

### 2.2. Những gì lời giải cơ bản còn thiếu

| Câu hỏi | Cách làm |
| --- | --- |
| Retry nhận được gì? | **Response lần đầu, y nguyên**; "Duplicated!" làm client tưởng thất bại |
| Cùng key, khác body? | Lưu hash body; khác thì `422` (Stripe làm vậy) |
| Hai request cùng lúc? | Cho lần hai chờ ở unique index, hoặc `409 Conflict` |
| Phạm vi key | Unique theo `(client_id, key)`, không toàn cục |
| Hết hạn | Giữ 24 giờ (Stripe) đến vài ngày |
| Lỗi nào thì lưu? | `400` không lưu; kết quả đã chốt thì lưu; lỗi hạ tầng thì rollback cả key |

```mermaid
flowchart TD
    A[Request + Idempotency-Key] --> B{Key đã có?}
    B -- Chưa --> C[Insert key IN_PROGRESS] --> D[Xử lý nghiệp vụ] --> E[Lưu status + body, COMPLETED] --> F[Trả response]
    B -- Có, hash body khác --> G[422 key bị dùng lại]
    B -- Có, đang xử lý --> H[409 hoặc chờ]
    B -- Có, COMPLETED --> I[Trả lại response đã lưu]
```

Bản cài chạy thử trên PostgreSQL có ở [Idempotency từ API đến Kafka và cổng thanh toán](/posts/idempotency-trong-he-thong-phan-tan).

::::deep[Chi tiết sáu câu và ba cách sinh key]
- Key quá hạn thì job dọn dẹp xoá.
- Khác body thường do client có bug dùng lại key; không trả kết quả giao dịch cũ.
- Cho lần hai chờ: insert key trong cùng transaction, DB chặn ở unique index. `409` để client thử lại sau.
- Lỗi validation không lưu để client sửa rồi gửi lại cùng key; "không đủ số dư" là kết quả đã chốt nên lưu; rollback key để retry chạy lại.
- Bài liên kết chạy 20 request trùng key cùng lúc chỉ tạo một giao dịch, kèm idempotency ở consumer Kafka và IPN cổng thanh toán.

:::tradeoff[Ai sinh idempotency key: client hay server]{level=senior}
- **Client sinh** (UUID v4/v7 mỗi thao tác, giữ nguyên khi retry): đúng ý nghĩa nhất, vì chỉ client biết hai request là "cùng một ý định". Giá: client sinh key mới mỗi lần retry là mất tác dụng.
- **Server suy ra từ nội dung** (hash user + số tiền + người nhận trong cửa sổ 1 phút): không cần client hợp tác, nhưng chặn nhầm hai giao dịch hợp lệ giống hệt (chuyển 100k cho mẹ hai lần trong một phút).
- **Server cấp trước** (client lấy `checkout_id` rồi submit kèm): chắc nhất cho checkout, tốn thêm một round-trip.

API thanh toán công khai thường bắt buộc header `Idempotency-Key` cho POST và trả `400` nếu thiếu.
:::
::::

## 3. Response envelope và mã lỗi 6 chữ số

**Ý chính:** envelope `meta` + `data` cho mọi response cùng hình dạng; mã 6 chữ số chỉ có ích khi 3 chữ số đầu luôn bằng HTTP status thật.

```json
{
  "meta": {
    "code": "200000",
    "type": "SUCCESS",
    "message": "Payment created",
    "service_id": "payment-service",
    "request_id": "c0a8012e-7f1d-4b6a-9e1b-6f3c2d1a0b9e",
    "extra_meta": {}
  },
  "data": { "payment_id": "P-7781", "status": "COMPLETED" }
}
```

Lỗi: `meta.code = "400001"`, `type = "INSUFFICIENT_DEBIT_AMOUNT"`, `data = null`. `type` là hằng số để client `switch`; `message` cho người đọc.

:::pitfall[Mã nghiệp vụ và HTTP status phải khớp nhau]{level=mid}
Template ghi "Status Code: 401" cho mã `400001`, hay `401000` cho "tài khoản ghi có bị khoá": client xử lý theo status (đăng xuất khi `401`) sẽ sai. 3 chữ số đầu của `code` luôn bằng HTTP status; khoá tài khoản là `403` hoặc `422`. Test assert status khớp prefix của `meta.code`.
:::

Envelope riêng hay Problem Details (RFC 9457): hệ thống đã có envelope thì giữ, chỉ cần status luôn đúng; hệ thống mới thì Problem Details cho lỗi.

::::deep[Envelope hay Problem Details]
:::tradeoff[Envelope meta/data riêng hay chuẩn RFC 9457 Problem Details]{level=senior}
- **Envelope riêng**: cùng hình dạng, dễ thêm metadata chung (`request_id`, `service_id`, phân trang), mã nghiệp vụ chi tiết; nhìn `404003` biết ngay nhóm "không tìm thấy". Nhược: không chuẩn; client bóc `data` mọi chỗ; dễ trả `200` cho mọi thứ, hỏng retry, cache, monitoring theo status.
- **Problem Details** (`application/problem+json`, có sẵn `ProblemDetail` trong Spring 6): chuẩn, response thành công giữ nguyên resource. Mã nghiệp vụ đặt vào trường mở rộng (`"code": "400001"`).
- Hệ thống đã có envelope thì giữ cho nhất quán, chỉ cần HTTP status luôn đúng (401 là chưa xác thực). Hệ thống mới thì Problem Details cho lỗi ít tranh cãi hơn. Xem [xử lý lỗi Spring Boot](/posts/xu-ly-loi-spring-boot).
:::
::::

## 4. Viết tài liệu API

**Ý chính:** mô tả rõ request/response, liệt kê mọi lỗi, có cURL chạy được; phần cơ học sinh tự động để không lệch với code.

### 4.1. Tài liệu cho một endpoint

- Bảng field: **Parameter | Type | Required | Default | Description**; Description nói nghiệp vụ, format, ví dụ.
- Bảng lỗi: **HTTP status | code | type | description**, ví dụ `422 | 422001 | INSUFFICIENT_DEBIT_AMOUNT | Số dư tài khoản ghi nợ không đủ`.

Lỗi copy-paste (phân trang trên `POST`, cURL của API khác): chống bằng OpenAPI và chạy cURL mẫu trong CI.

::::deep[Template mẫu cho endpoint "Make payment" và lỗi copy-paste]
| Mục | Nội dung |
| --- | --- |
| Name | Make payment |
| Description | Tạo giao dịch chuyển tiền giữa hai tài khoản thường |
| URL | `https://{{host}}/payment-service/v1/payments` |
| Method | `POST` |
| Headers | `Content-Type: application/json`, `Authorization: Bearer <token>`, `Idempotency-Key: <uuid>` (bắt buộc) |
| Request body | `debit_account`, `credit_account`, `amount` |
| Response | Envelope `meta` + `data` |

Ví dụ Description tốt cho `amount`: "integer, đơn vị nhỏ nhất của tiền tệ (VND không có phần lẻ), > 0, ≤ 500.000.000; ví dụ `150000`".

:::pitfall[Tài liệu copy-paste tự mâu thuẫn với chính nó]{level=mid}
Một template hay gặp có hai dấu vết copy-paste: tham số `page`/`size` trong spec của API `POST` tạo thanh toán, và cURL mẫu lấy từ API export khác hẳn. Người tích hợp không biết tin phần nào. Cách chống: sinh phần cơ học (URL, method, schema) từ OpenAPI, chỉ viết tay phần nghiệp vụ; chạy cURL mẫu trong CI (hoặc sinh từ test như Spring REST Docs); review tài liệu cùng PR với code.
:::
::::

### 4.2. API map

API map trả lời: luồng gọi API nào, thứ tự nào, ai chịu trách nhiệm.

| Xếp theo | Gồm |
| --- | --- |
| Luồng (flow) | Flow ID, tên luồng (Payment, Get balance), thứ tự gọi, link spec, PIC (người chịu trách nhiệm) |
| Resource | Payment, Order, Account... mỗi resource liệt kê mọi endpoint |

Bắt đầu bằng bảng tính; quy mô lớn thì developer portal (Backstage) hay API catalog.

::::deep[Ví dụ API map và Spring REST Docs]
| Flow | Bước | API | Service | PIC |
| --- | --- | --- | --- | --- |
| F01 Payment | 1 | `GET /account-service/v1/accounts/{id}/balance` | account | Team A |
| F01 Payment | 2 | `POST /payment-service/v1/payments` | payment | Team B |
| F01 Payment | 3 | `GET /payment-service/v1/payments/{id}` | payment | Team B |

:::til[Spring REST Docs sinh tài liệu từ test nên không thể sai với code]{level=mid}
springdoc-openapi sinh spec từ annotation, tức đúng với những gì *bạn khai báo*. Spring REST Docs làm ngược lại: snippet sinh từ test MockMvc/WebTestClient đã chạy; test fail nếu tài liệu mô tả field không tồn tại hoặc thiếu field. Kết hợp được: restdocs-api-spec sinh OpenAPI từ test REST Docs.
:::
::::

## Bài tập

### Bài 1: Hợp đồng API cho export bất đồng bộ

Đề: viết đầy đủ các endpoint, status code và trạng thái job cho tính năng export.

::::deep[Lời giải bài 1]
- Trạng thái: `PENDING → PROCESSING → DONE | FAILED | EXPIRED`.
- `POST /v1/exports` → `202` + `Location`; trùng Idempotency-Key → trả lại job cũ; vượt hạn mức → `429`.
- `GET /v1/jobs/{id}` → `200` + `Retry-After` khi chưa xong; job của người khác → `404` (không lộ sự tồn tại).
- `GET /v1/jobs/{id}/result` → `303` presigned URL khi `DONE`, `409` khi chưa xong, `410` khi file đã hết hạn.
::::

### Bài 2: Viết tài liệu cho API "Make payment"

Đề: dùng template ở phần 4, viết đủ spec, bảng field, bảng lỗi và cURL.

::::deep[Lời giải bài 2]
```bash
curl -X POST "https://$HOST/payment-service/v1/payments" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Idempotency-Key: 5f0e4c1a-2b7d-4e8f-9a3c-1d2e3f4a5b6c" \
  -d '{"debit_account": "1001", "credit_account": "2002", "amount": 150000}'
```

| HTTP | code | type | Ý nghĩa |
| --- | --- | --- | --- |
| 201 | 201000 | SUCCESS | Tạo giao dịch thành công |
| 400 | 400001 | INVALID_AMOUNT | `amount` ≤ 0 hoặc vượt hạn mức |
| 400 | 400002 | MISSING_IDEMPOTENCY_KEY | Thiếu header bắt buộc |
| 403 | 403001 | DEBIT_ACCOUNT_LOCKED | Tài khoản ghi nợ bị khoá |
| 409 | 409001 | REQUEST_IN_PROGRESS | Request cùng key đang được xử lý |
| 422 | 422001 | INSUFFICIENT_DEBIT_AMOUNT | Số dư không đủ |
| 422 | 422002 | IDEMPOTENCY_KEY_REUSED | Cùng key nhưng body khác |
::::

## Ghi nhớ

- [ ] Export vài trăm MB là async job; đồng bộ thì gãy vì timeout, OOM, giữ tài nguyên, không retry được.
- [ ] Luồng `POST` → `202` + `Location` → polling → `303` presigned URL; webhook hay SSE khi cần.
- [ ] Webhook: HMAC trên raw body, timestamp chống replay, dedupe `event_id`.
- [ ] Idempotency-Key: trả lại response lần đầu, khác body `422`, đang chạy `409`, scope `(client_id, key)`.
- [ ] Mã lỗi 6 chữ số: prefix luôn bằng HTTP status thật.
- [ ] Hệ thống mới dùng Problem Details; tài liệu sinh từ OpenAPI, cURL chạy trong CI.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| idempotency key | /ˌaɪ.dəmˈpoʊ.tən.si kiː/ | khoá chống xử lý trùng | "The client reuses the same idempotency key on every retry." |
| async job | /ˈeɪ.sɪŋk dʒɑːb/ | tác vụ bất đồng bộ | "We turned the export into an async job that returns 202." |
| presigned URL | /ˌpriːˈsaɪnd ˌjuː.ɑːrˈel/ | URL ký sẵn có hạn | "The result is downloaded through a presigned URL that expires in fifteen minutes." |
| polling | /ˈpoʊ.lɪŋ/ | hỏi định kỳ | "Polling is fine for exports, but it wastes requests at scale." |
| webhook | /ˈweb.hʊk/ | callback qua HTTP | "Partners receive a webhook when the payment settles." |
| replay attack | /ˈriː.pleɪ əˈtæk/ | tấn công gửi lại | "The timestamp in the signature protects us against replay attacks." |
| envelope | /ˈen.və.loʊp/ | lớp bọc response | "Every response uses the same envelope with meta and data." |
| person in charge (PIC) | /ˈpɜːr.sən ɪn tʃɑːrdʒ/ | người chịu trách nhiệm | "The API map lists the person in charge of each endpoint." |
| lease | /liːs/ | quyền giữ việc có thời hạn | "A worker holds a lease on the job and renews it while it runs." |
| out of memory (OOM) | /aʊt əv ˈmem.ər.i/ | hết bộ nhớ | "Loading the whole result set into a list caused an out-of-memory error." |
