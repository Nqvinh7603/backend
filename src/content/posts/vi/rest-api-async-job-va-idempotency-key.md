---
title: "REST API nâng cao: export bất đồng bộ, Idempotency-Key và tài liệu API"
description: "Thiết kế REST API ở mức senior, phần 2: case study export file 500 MB bằng async job (polling, webhook có chữ ký, presigned URL), case study request thanh toán bị trùng với Idempotency-Key, response envelope với mã lỗi 6 chữ số, và cách viết tài liệu API cùng API map."
date: 2026-11-18
area: api-web
level: senior
kind: concept
series: backend-advanced
tags: [idempotency-key, async-job, webhook, response-envelope, api-documentation]
---

> Cụm bài **REST API nâng cao**: [1. Method idempotent, URL và phân trang](/posts/thiet-ke-rest-api-nang-cao) · **2. Async job, Idempotency-Key và tài liệu API**

Phần này nói về hai tình huống mà API đồng bộ kiểu "request vào, response ra" không xử lý nổi: một thao tác mất vài phút (export file 500 MB), và một thao tác không được phép chạy hai lần (thanh toán bị retry). Sau đó là hai thứ giúp nhiều team dùng chung API: response envelope với mã lỗi thống nhất, và tài liệu API.

Nên đọc trước: [phần 1](/posts/thiet-ke-rest-api-nang-cao) (safe và idempotent, phân trang), [Web và HTTP](/posts/web-va-rest-api) (status code như 202, 303, 409, 410).

## 1. Case study: export file 500 MB

### 1.1. Bài toán

Người dùng trang quản trị bấm "Xuất Excel" danh sách sản phẩm theo bộ lọc; với khách hàng lớn, file khoảng 500 MB, tạo mất vài phút. Thiết kế ngây thơ là một API đồng bộ: query DB, ghi file, trả file trong cùng request.

Những gì gãy:

- **Timeout**: request đi qua nhiều tầng, mỗi tầng một timeout. Nginx `proxy_read_timeout` mặc định 60 giây, AWS ALB idle timeout mặc định 60 giây, Cloudflare khoảng 100 giây. Server vẫn chạy tiếp sau khi client đã nhận `504`, người dùng bấm lại, giờ có hai job nặng cùng chạy.
- **OOM**: `findAll()` nạp cả kết quả vào `List`, cộng persistence context của JPA giữ mọi entity, cộng thư viện Excel giữ cả workbook trong RAM. 500 MB dữ liệu thành vài GB heap.
- **Giữ tài nguyên**: một thread servlet và một connection DB bị chiếm vài phút; vài người export cùng lúc là pool cạn, các API khác chết theo.
- **Không retry được**: đứt mạng ở phút thứ 4 là làm lại từ đầu.

### 1.2. Thiết kế: async job

Tách "yêu cầu làm việc" khỏi "lấy kết quả":

1. `POST /v1/exports` body `{"type": "PRODUCTS", "filter": {"name": "pen"}}` → `202 Accepted`, header `Location: /v1/jobs/001`, body `{"job_id": "001", "status": "PENDING", "issued_at": 1763443200000}`.
2. `GET /v1/jobs/001` → `{"status": "PROCESSING", "progress": 42}`, rồi `{"status": "DONE", "updated_at": ...}` hoặc `{"status": "FAILED", "error": {...}}`.
3. `GET /v1/jobs/001/result` → `302/303` chuyển hướng tới **presigned URL** của object storage (S3, MinIO, GCS) có hạn, ví dụ 15 phút. File không đi qua app server.

:::pitfall[API tạo job không được là GET]{level=mid}
Slide minh hoạ bước tạo job bằng `GET /products/jobs/export?name=pen`. GET phải safe: crawler, prefetch của trình duyệt, link preview trong Slack, retry tự động của proxy đều được phép gọi lại GET thoải mái, và mỗi lần là một job export nặng mới. Tạo job là tạo resource, dùng `POST` trả `202 Accepted` + `Location`. Để chống người dùng bấm hai lần, dùng Idempotency-Key hoặc dedupe theo (user, loại export, hash bộ lọc) trong khi job cũ còn chạy.
:::

Phía worker, đọc và ghi theo **luồng**, bộ nhớ hằng số bất kể kích thước file:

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

Chi tiết theo DB: driver PostgreSQL chỉ dùng cursor phía server khi `autoCommit=false` và `fetchSize > 0`; MySQL Connector/J cần `useCursorFetch=true` (hoặc `fetchSize = Integer.MIN_VALUE` để stream từng dòng). Dùng Spring Data `Stream<T>` thì phải trong transaction và `detach` entity sau mỗi dòng, nếu không persistence context vẫn phình. Excel thì dùng API streaming (Apache POI `SXSSFWorkbook`) hoặc xuất CSV.

### 1.3. Polling, webhook hay đẩy realtime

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

Với webhook, client gửi kèm `callback_url` khi tạo job (hoặc đăng ký trước), server xử lý xong thì gọi `POST callback_url` với `{"job_id": "001", "status": "DONE"}`.

:::tradeoff[Polling, webhook hay SSE/WebSocket cho job bất đồng bộ]{level=senior}
| | Polling | Webhook (callback) | SSE / WebSocket |
| --- | --- | --- | --- |
| Độ phức tạp | Thấp, chỉ một GET | Cao ở cả hai phía: đăng ký URL, ký, retry, receiver idempotent | Trung bình: giữ kết nối lâu, sticky hoặc pub/sub giữa các instance |
| Tài nguyên | Tốn request rỗng | Tiết kiệm: chỉ một lần gọi khi xong | Một kết nối mở mỗi client |
| Ai dùng được | Mọi client, kể cả sau firewall | Chỉ server có URL công khai (đối tác, B2B) | Trình duyệt, app đang mở |
| Hợp với | Import/export, tải thấp | Thanh toán, tích hợp đối tác, tải lớn | UI cần cập nhật tiến độ tức thì |

Thực tế hay kết hợp: webhook để báo, **API trạng thái vẫn phải có** làm phương án dự phòng khi webhook mất. Polling nên có `Retry-After` và backoff để client không gọi mỗi 100 ms.
:::

### 1.4. Các kiểu hỏng và cách xử lý

- **Worker chết giữa chừng**: job kẹt `PROCESSING` mãi mãi. Worker cầm job bằng *lease* (`locked_until`), gia hạn định kỳ; job hết lease được worker khác nhặt lại (`SELECT ... FOR UPDATE SKIP LOCKED`, xem [transaction và locking](/posts/transaction-isolation-locking)). Giới hạn số lần thử, quá thì `FAILED`.
- **Kết quả hết hạn**: file trên storage có lifecycle rule xoá sau N ngày; `GET /result` sau đó trả `410 Gone` thay vì `500`.
- **Phân quyền kết quả**: `GET /jobs/{id}` phải kiểm tra job thuộc về user hiện tại; job id tăng dần dễ đoán, dùng UUID và vẫn kiểm tra quyền.
- **Quá tải**: giới hạn số job đồng thời mỗi user/tenant, trả `429` khi vượt.

:::pitfall[Webhook không có chữ ký ai cũng giả được]{level=senior}
Callback URL là một endpoint công khai: ai biết URL đều gửi được `{"status": "DONE"}` hoặc tệ hơn `{"payment": "SUCCESS"}`. Bên gửi phải ký: `HMAC-SHA256(secret, timestamp + "." + body)` đặt trong header (ví dụ `Signature: t=1763443200,v1=<hex>`); bên nhận tính lại trên **raw body** (không parse rồi serialize lại), so sánh bằng `MessageDigest.isEqual` (thời gian hằng), và từ chối timestamp lệch quá 5 phút để chống replay. Thêm vào đó: bên gửi retry với backoff khi không nhận `2xx`, nên bên nhận phải idempotent theo `event_id`; bên nhận trả `2xx` nhanh rồi xử lý bất đồng bộ.
:::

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

## 2. Case study: request trùng khi thanh toán

### 2.1. Bài toán

Client gọi `POST /payment-service/v1/payments`. Server đã trừ tiền xong thì kết nối đứt, client nhận timeout. Client không biết tiền đã trừ hay chưa, nên retry. Hoặc người dùng bấm "Thanh toán" hai lần, hoặc kẻ tấn công bắt được request và gửi lại (replay). Với order và payment, mỗi lần trùng là tiền thật.

Lời giải của khoá học: client sinh một **Idempotency-Key** (UUID) cho mỗi *thao tác* và gửi trong header; server lưu key vào cột có **UNIQUE constraint**; request thứ hai với cùng key bị DB từ chối ("Duplicated!").

### 2.2. Những gì lời giải gốc còn thiếu

UNIQUE constraint chặn được bản ghi thứ hai, nhưng một API idempotent đầy đủ còn phải trả lời:

1. **Retry nhận được gì?** Nếu trả lỗi "Duplicated!" thì client vừa bị timeout lại tưởng thanh toán thất bại. Phải **lưu response của lần đầu và trả lại y nguyên** (cùng status, cùng body), để retry nhìn giống như lần gọi đầu thành công.
2. **Cùng key, khác body?** Client có bug dùng lại key cho giao dịch khác. Lưu hash của body; khác thì trả `422` (Stripe làm vậy), không được trả kết quả của giao dịch cũ.
3. **Hai request cùng key tới cùng lúc?** Lần đầu chưa xong mà lần hai đã tới. Hoặc cho lần hai chờ (insert key trong cùng transaction, DB chặn ở unique index), hoặc trả `409 Conflict` để client thử lại sau.
4. **Phạm vi key**: unique theo `(client_id, key)`, không phải toàn cục, để client này không đụng key của client khác.
5. **Hết hạn**: giữ key 24 giờ (Stripe) đến vài ngày; quá hạn thì xoá bằng job dọn dẹp.
6. **Lỗi nào thì lưu?** Lỗi validation (`400` do body sai) không lưu, để client sửa rồi gửi lại cùng key. Kết quả nghiệp vụ đã xác định (thành công, "không đủ số dư") thì lưu. Lỗi hạ tầng giữa chừng thì rollback cả key để retry chạy lại.

```mermaid
flowchart TD
    A[Request + Idempotency-Key] --> B{Key đã có?}
    B -- Chưa --> C[Insert key IN_PROGRESS] --> D[Xử lý nghiệp vụ] --> E[Lưu status + body, COMPLETED] --> F[Trả response]
    B -- Có, hash body khác --> G[422 key bị dùng lại]
    B -- Có, đang xử lý --> H[409 hoặc chờ]
    B -- Có, COMPLETED --> I[Trả lại response đã lưu]
```

Mình đã cài đặt và chạy thử luồng này với PostgreSQL (20 request trùng key bắn cùng lúc chỉ tạo đúng một giao dịch) trong bài [Idempotency từ API đến Kafka và cổng thanh toán](/posts/idempotency-trong-he-thong-phan-tan); bài đó cũng nói idempotency ở consumer Kafka và IPN cổng thanh toán.

:::tradeoff[Ai sinh idempotency key: client hay server]{level=senior}
- **Client sinh** (UUID v4/v7 cho mỗi thao tác, giữ nguyên qua các lần retry): đúng ý nghĩa nhất, vì chỉ client biết hai request là "cùng một ý định". Giá: phụ thuộc client làm đúng; client sinh key mới mỗi lần retry là mất tác dụng.
- **Server suy ra từ nội dung** (hash của user + số tiền + người nhận trong cửa sổ 1 phút): không cần client hợp tác, nhưng chặn nhầm hai giao dịch hợp lệ giống hệt nhau (chuyển 100k cho mẹ hai lần trong một phút).
- **Server cấp trước** (client gọi lấy `checkout_id` rồi submit với nó): chắc chắn nhất cho luồng checkout, tốn thêm một round-trip.
API thanh toán công khai thường bắt buộc header `Idempotency-Key` cho POST và trả `400` nếu thiếu.
:::

## 3. Response envelope và mã lỗi 6 chữ số

Template tài liệu API của khoá học bọc mọi response trong một **envelope**:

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

Lỗi nghiệp vụ: `meta.code = "400001"`, `type = "INSUFFICIENT_DEBIT_AMOUNT"`, `data = null`. Quy ước **mã 6 chữ số = HTTP status (3 chữ số) + số thứ tự nghiệp vụ (3 chữ số)**: nhìn `404003` biết ngay là nhóm "không tìm thấy", và `type` là hằng số ổn định để client `switch`, còn `message` để người đọc và có thể đổi.

:::pitfall[Mã nghiệp vụ và HTTP status phải khớp nhau]{level=mid}
Template gốc có ví dụ ghi "Status Code: 401" cho lỗi mã `400001`, và một dòng bảng lỗi mã `401000` mô tả "tài khoản ghi có bị khoá", không khớp với tên `type`. Lỗi kiểu này trong tài liệu biến thành bug ở client: client xử lý theo HTTP status (retry, đăng xuất khi `401`) sẽ làm sai. Quy tắc: 3 chữ số đầu của `code` luôn bằng HTTP status thật của response; "tài khoản bị khoá" là `403` hoặc `422`, không phải `401` (401 nghĩa là chưa xác thực). Kiểm tra bằng test tự động: assert status khớp prefix của `meta.code`.
:::

:::tradeoff[Envelope meta/data riêng hay chuẩn RFC 9457 Problem Details]{level=senior}
- **Envelope riêng** (`meta` + `data`): mọi response cùng một hình dạng, dễ thêm metadata chung (`request_id`, `service_id`, phân trang); mã nghiệp vụ chi tiết. Nhược: không chuẩn, công cụ bên ngoài không hiểu; client phải bóc `data` ở mọi chỗ; dễ cám dỗ trả `200` cho mọi thứ rồi để lỗi trong `meta`, làm hỏng retry, cache và monitoring dựa trên status.
- **Problem Details** (`application/problem+json`, có sẵn `ProblemDetail` trong Spring 6): chuẩn, Spring hỗ trợ sẵn, response thành công giữ nguyên resource. Mã nghiệp vụ đặt vào trường mở rộng (`"code": "400001"`).
- Hệ thống đã có envelope thì giữ cho nhất quán, chỉ cần đảm bảo HTTP status luôn đúng. Hệ thống mới thì Problem Details cho lỗi là lựa chọn ít tranh cãi hơn. Xem [xử lý lỗi Spring Boot](/posts/xu-ly-loi-spring-boot).
:::

## 4. Viết tài liệu API

### 4.1. Tài liệu cho một endpoint

Tối thiểu phải có: request và response được mô tả rõ, **danh sách mọi lỗi có thể xảy ra và ý nghĩa**, và nên có cURL mẫu chạy được. Template gợi ý cho endpoint "Make payment":

| Mục | Nội dung |
| --- | --- |
| Name | Make payment |
| Description | Tạo giao dịch chuyển tiền giữa hai tài khoản thường |
| URL | `https://{{host}}/payment-service/v1/payments` |
| Method | `POST` |
| Headers | `Content-Type: application/json`, `Authorization: Bearer <token>`, `Idempotency-Key: <uuid>` (bắt buộc) |
| Request body | `debit_account`, `credit_account`, `amount` |
| Response | Envelope `meta` + `data` |

Bảng field: **Parameter | Type | Required | Default | Description**. Cột Description phải nói được logic nghiệp vụ, format và ví dụ, ví dụ `amount`: "integer, đơn vị nhỏ nhất của tiền tệ (VND không có phần lẻ), > 0, ≤ 500.000.000; ví dụ `150000`". Bảng lỗi: **HTTP status | code | type | description**, ví dụ `422 | 422001 | INSUFFICIENT_DEBIT_AMOUNT | Số dư tài khoản ghi nợ không đủ`.

:::pitfall[Tài liệu copy-paste tự mâu thuẫn với chính nó]{level=mid}
Template mẫu của khoá học có hai dấu vết copy-paste: tham số `page`/`size` xuất hiện trong spec của một API `POST` tạo thanh toán, và cURL mẫu lấy từ API export khác hẳn. Người tích hợp không biết tin phần nào. Cách chống: sinh phần cơ học (URL, method, schema field) từ OpenAPI, chỉ viết tay phần nghiệp vụ; cURL mẫu được chạy thật trong CI (hoặc sinh từ test, như Spring REST Docs); review tài liệu cùng PR với code.
:::

### 4.2. API map

Khi có vài chục service, câu hỏi khó không phải "API này nhận gì" mà "luồng thanh toán gọi những API nào, theo thứ tự nào, ai chịu trách nhiệm". **API map** là bảng mục lục cho việc đó, làm theo hai chiều:

- **Theo luồng (flow)**: Flow ID, tên luồng (Payment, Get balance), thứ tự gọi, link tới spec từng API, PIC (person in charge).
- **Theo resource**: Payment, Order, Account... mỗi resource liệt kê mọi endpoint của nó.

| Flow | Bước | API | Service | PIC |
| --- | --- | --- | --- | --- |
| F01 Payment | 1 | `GET /account-service/v1/accounts/{id}/balance` | account | Team A |
| F01 Payment | 2 | `POST /payment-service/v1/payments` | payment | Team B |
| F01 Payment | 3 | `GET /payment-service/v1/payments/{id}` | payment | Team B |

Bảng tính đơn giản là đủ để bắt đầu. Ở quy mô lớn hơn, đây chính là thứ mà developer portal (Backstage) hay API catalog tự động hoá. Phần tài liệu kiến trúc rộng hơn (C4, ADR) ở bài [Viết tài liệu kiến trúc](/posts/tai-lieu-kien-truc-c4-arc42-adr).

:::til[Spring REST Docs sinh tài liệu từ test nên không thể sai với code]{level=mid}
springdoc-openapi sinh spec từ annotation, tức là tài liệu đúng với những gì *bạn khai báo*. Spring REST Docs làm ngược lại: snippet request/response được sinh ra từ test MockMvc/WebTestClient đã chạy qua; test fail nếu tài liệu mô tả field không tồn tại hoặc thiếu field. Hai cách kết hợp được (restdocs-api-spec sinh OpenAPI từ test REST Docs).
:::

## Bài tập

### Bài 1: Hợp đồng API cho export bất đồng bộ

Đề: viết đầy đủ các endpoint, status code và trạng thái job cho tính năng export.

Lời giải: trạng thái `PENDING → PROCESSING → DONE | FAILED | EXPIRED`. `POST /v1/exports` → `202` + `Location`; trùng Idempotency-Key → trả lại job cũ; vượt hạn mức → `429`. `GET /v1/jobs/{id}` → `200` + `Retry-After` khi chưa xong; job của người khác → `404` (không lộ sự tồn tại). `GET /v1/jobs/{id}/result` → `303` presigned URL khi `DONE`, `409` khi chưa xong, `410` khi file đã hết hạn.

### Bài 2: Viết tài liệu cho API "Make payment"

Đề: dùng template ở phần 4, viết đủ spec, bảng field, bảng lỗi và cURL.

Lời giải gọn:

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

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao không dùng GET để tạo job export?]{level=junior}
GET phải safe; crawler, prefetch, link preview và retry tự động đều có thể gọi lại GET, mỗi lần tạo thêm một job nặng. Tạo job là tạo resource nên dùng POST, trả 202 Accepted cùng header Location trỏ tới resource job.
:::

### Mid

:::interview[Khi nào trả 202 Accepted thay vì 201 Created?]{level=mid}
201 khi resource đã được tạo xong trong request, kèm Location tới resource. 202 khi server mới nhận yêu cầu và sẽ xử lý sau, kết quả chưa có; response nên kèm Location tới resource job để client theo dõi trạng thái, và có thể kèm Retry-After. 202 không hứa yêu cầu sẽ thành công.
:::

:::interview[Mã lỗi nghiệp vụ 6 chữ số có lợi gì và cần quy tắc gì?]{level=mid}
3 chữ số đầu là HTTP status, 3 chữ số sau là số thứ tự nghiệp vụ, nên nhìn mã là biết nhóm lỗi, còn type là hằng số ổn định để client switch. Quy tắc bắt buộc: prefix phải khớp HTTP status thật của response, mỗi mã có một ý nghĩa duy nhất được liệt kê trong tài liệu, và không bao giờ tái sử dụng mã cho ý nghĩa khác. Kiểm tra sự khớp bằng test tự động.
:::

### Senior

:::interview[Thiết kế API export file vài trăm MB thế nào?]{level=senior}
Không làm đồng bộ: sẽ dính timeout của LB/gateway (thường 60 giây), OOM và giữ thread, connection vài phút. Dùng async job: POST tạo job trả 202 + Location, worker đọc DB theo luồng (fetch size, cursor phía server, không gom List), ghi multipart lên object storage, client polling trạng thái có Retry-After hoặc nhận webhook, kết quả trả qua presigned URL có hạn. Xử lý worker chết bằng lease và retry có giới hạn, giới hạn job đồng thời mỗi tenant, kiểm tra quyền trên job, dọn file bằng lifecycle rule.
:::

:::interview[Idempotency-Key kiểu Stripe hoạt động thế nào?]{level=senior}
Client sinh một key cho mỗi thao tác và giữ nguyên khi retry. Server lưu (client, key) với UNIQUE constraint, hash của body, trạng thái và response. Lần đầu: insert key, xử lý, lưu status + body. Lần sau cùng key: body khác thì 422, đang xử lý thì 409 (hoặc chờ), xong rồi thì trả lại đúng response đã lưu. Lỗi validation không lưu để client sửa; lỗi hạ tầng giữa chừng thì rollback key. Key hết hạn sau khoảng 24 giờ.
:::

:::interview[Polling, webhook, SSE/WebSocket: chọn thế nào cho thông báo job xong?]{level=senior}
Polling đơn giản, chạy được với mọi client, tốn request rỗng; hợp tải thấp như import/export. Webhook tiết kiệm và gần realtime nhưng cần receiver có URL công khai, chữ ký HMAC, retry với backoff, receiver idempotent; hợp tích hợp B2B, thanh toán. SSE/WebSocket cho UI cần tiến độ tức thì, đổi lại giữ kết nối lâu và phải phát sự kiện giữa các instance. Dù chọn gì, vẫn giữ API trạng thái làm nguồn sự thật dự phòng.
:::

:::interview[Bạn bảo vệ webhook receiver thế nào?]{level=senior}
Xác minh chữ ký HMAC trên raw body bằng so sánh thời gian hằng, từ chối timestamp quá cũ để chống replay, chỉ nhận qua HTTPS. Dedupe theo event_id vì bên gửi sẽ retry. Trả 2xx nhanh rồi xử lý bất đồng bộ để không bị timeout và gửi lại. Với dữ liệu quan trọng (thanh toán), không tin nội dung webhook tuyệt đối: gọi lại API của nhà cung cấp để xác nhận trạng thái.
:::

:::interview[Response envelope meta/data có nhược điểm gì?]{level=senior}
Không phải chuẩn nên công cụ bên ngoài không hiểu, client phải bóc data ở mọi chỗ, và dễ dẫn tới trả HTTP 200 cho cả lỗi, làm hỏng retry, cache, alert dựa trên status. Nếu dùng, bắt buộc HTTP status đúng và mã nghiệp vụ khớp status. Problem Details (RFC 9457) là lựa chọn chuẩn cho lỗi, mã nghiệp vụ để trong trường mở rộng.
:::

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
| callback URL | /ˈkɔːl.bæk ˌjuː.ɑːrˈel/ | URL nhận thông báo | "The partner registers a callback URL for job notifications." |
| lease | /liːs/ | quyền giữ việc có thời hạn | "A worker holds a lease on the job and renews it while it runs." |
| out of memory (OOM) | /aʊt əv ˈmem.ər.i/ | hết bộ nhớ | "Loading the whole result set into a list caused an out-of-memory error." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
