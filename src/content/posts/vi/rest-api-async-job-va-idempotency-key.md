---
title: "REST API nâng cao: export bất đồng bộ, Idempotency-Key và tài liệu API"
description: "REST API ở mức senior, phần 2: export file 500 MB bằng async job (polling, webhook có chữ ký, presigned URL), chống thanh toán trùng bằng Idempotency-Key, response envelope với mã lỗi 6 chữ số, và cách viết tài liệu API cùng API map."
date: 2026-11-18
area: api-web
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [idempotency-key, async-job, webhook, response-envelope, api-documentation]
---

> Cụm bài **REST API nâng cao**: [1. Method idempotent, URL và phân trang](/posts/thiet-ke-rest-api-nang-cao) · **2. Async job, Idempotency-Key và tài liệu API**

:::summary
```mermaid
sequenceDiagram
  participant C as Client
  participant API
  participant W as Worker
  participant S as Object storage
  C->>API: POST /v1/exports + Idempotency-Key
  API-->>C: 202, Location: /v1/jobs/001
  W->>S: ghi file theo luồng
  C->>API: GET /v1/jobs/001
  API-->>C: DONE
  C->>API: GET /v1/jobs/001/result
  API-->>C: 303 tới presigned URL
```

- Việc lâu hơn timeout gateway (thường 60 giây) thành async job: `202` + `Location`, hỏi trạng thái, tải qua presigned URL.
- Worker đọc DB theo luồng, upload multipart: bộ nhớ không đổi dù file to cỡ nào.
- Webhook ký HMAC trên raw body + timestamp; receiver dedupe theo `event_id`; vẫn giữ API trạng thái.
- UNIQUE constraint chưa đủ: retry phải nhận **đúng response lần đầu**; khác body → `422`; đang xử lý → `409`.
- Bẫy số 1: tạo job bằng `GET`; crawler, prefetch, proxy retry đều tạo job nặng mới.

**Đọc tiếp nếu:** API của bạn có nút "Xuất Excel" hoặc thanh toán bị client retry.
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
{ "meta": { "code": "422001",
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

## 1. Vấn đề

Admin bấm "Xuất Excel", file 500 MB mất 4 phút. Gateway cắt ở 60 giây (`504`), server vẫn chạy; admin bấm lại thành hai job và pod OOM. Cùng tuần, `POST /payments` trừ tiền xong thì mạng đứt, client retry nhận "Duplicated!" và báo thất bại.

## 2. Ý chính

**Async job** như tiệm giặt: đưa đồ, nhận phiếu (`202` + `Location`), quay lại hỏi bằng phiếu. **Idempotency-Key** là số phiếu: đưa lại cùng phiếu thì nhận đúng túi đồ cũ, không giặt lần hai.

| Bước | Request | Response |
| --- | --- | --- |
| 1 | `POST /v1/exports` (không bao giờ `GET`) | `202 Accepted`, `Location: /v1/jobs/001` |
| 2 | `GET /v1/jobs/001` | `PROCESSING` + tiến độ + `Retry-After`, rồi `DONE` hoặc `FAILED` |
| 3 | `GET /v1/jobs/001/result` | `303` tới **presigned URL** hạn 15 phút; hết hạn thì `410` |

Worker đọc và ghi **theo luồng**, upload multipart thẳng lên object storage: file không đi qua app server. Worker chết thì lease `locked_until` + `SKIP LOCKED` cho worker khác nhặt job. Giới hạn job mỗi user, vượt thì `429`.

| Cách báo xong | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Polling (`GET` + `Retry-After`) | mặc định: import/export, mọi client | cần tiến độ tức thì cho hàng nghìn client |
| **Webhook** ký HMAC | đối tác B2B, thanh toán | client sau firewall, không có URL công khai |

Webhook ký `HMAC-SHA256(secret, timestamp + "." + rawBody)`; bên nhận từ chối timestamp cũ, dedupe theo `event_id`.

### 2.1 Idempotency-Key làm đúng

| Câu hỏi | Cách làm |
| --- | --- |
| Retry nhận được gì? | **response lần đầu, y nguyên**, không phải "Duplicated!" |
| Cùng key, khác body? | lưu hash body; khác thì `422` |
| Hai request cùng lúc? | lần hai chờ ở unique index, hoặc `409` |
| Lỗi nào thì lưu? | `400` không lưu; kết quả đã chốt (thiếu số dư) thì lưu; lỗi hạ tầng thì rollback cả key |

## 3. Trong Java

```java
@Transactional
public ResponseEntity<PaymentResponse> pay(String clientId, String key, PaymentRequest req) {
    String bodyHash = sha256(canonicalJson(req));
    // INSERT ... ON CONFLICT (client_id, key) DO NOTHING: trả 0 nếu key đã có
    if (keys.insertIfAbsent(clientId, key, bodyHash) == 0) {
        IdemRecord r = keys.find(clientId, key).orElseThrow();
        if (!r.bodyHash().equals(bodyHash)) throw new ApiException(422, "IDEMPOTENCY_KEY_REUSED");
        if (r.inProgress()) throw new ApiException(409, "REQUEST_IN_PROGRESS");
        return r.storedResponse();                               // đúng response lần đầu
    }
    PaymentResponse res = payments.execute(req);                 // trừ tiền, cùng transaction
    keys.complete(clientId, key, 201, res);
    return ResponseEntity.status(201).body(res);
}
```

Hai request cùng key đến song song: insert thứ hai chờ ở unique index tới khi request đầu commit, rồi trả 0 và đọc được response đã lưu. Bắt `DataIntegrityViolationException` thay cho `ON CONFLICT` thì trên PostgreSQL transaction đã hỏng, không đọc tiếp được.

::::deep[Export theo luồng, mã lỗi 6 chữ số và tài liệu API]
- **Stream từ DB**: PostgreSQL chỉ dùng cursor phía server khi `autoCommit=false` và `fetchSize > 0`; MySQL Connector/J cần `useCursorFetch=true`. Spring Data `Stream<T>` phải trong transaction và `detach` entity sau mỗi dòng. Excel dùng `SXSSFWorkbook` hoặc xuất CSV.
- **Timeout mặc định**: Nginx `proxy_read_timeout` 60 giây, AWS ALB idle timeout 60 giây, Cloudflare khoảng 100 giây.
- **Envelope** `meta` + `data` cho mọi response cùng hình dạng; **mã 6 chữ số** chỉ có ích khi 3 chữ số đầu luôn bằng HTTP status thật (`422001` cho thiếu số dư). Ghi "Status 401" cho mã `400001` làm client đăng xuất nhầm. Hệ thống mới thì Problem Details (RFC 9457) cho lỗi.
- **Ai sinh key**: client sinh (UUID mỗi thao tác) đúng ý nghĩa nhất; server suy từ nội dung thì chặn nhầm hai giao dịch hợp lệ giống hệt; server cấp trước (`checkout_id`) chắc nhất, tốn một round-trip.
- **Tài liệu một endpoint**: mục đích, request (header bắt buộc, field, ràng buộc), response, bảng mã lỗi, cURL chạy được.
::::

## 4. Làm việc với AI

**Giao cho AI:** OpenAPI cho job API, worker export, bảng `idempotency_keys` và filter, code ký/xác minh webhook kèm test.

**Tự kiểm:**

- [ ] Tạo job là `POST`; `GET` không có side effect.
- [ ] Worker không `findAll()`; có fetch size và upload theo luồng.
- [ ] Retry cùng key nhận đúng response lần đầu; khác body trả `422`; đang chạy trả `409`.
- [ ] Webhook ký trên raw body, có timestamp, receiver dedupe theo `event_id`.

## 5. Bài tập

### Bài 1: Duyệt endpoint export AI viết

AI viết `@GetMapping("/products/jobs/export") ResponseEntity<byte[]> export(@RequestParam String name)` gọi `repo.findAll(spec)`, dựng `XSSFWorkbook`, trả `byte[]`. Mô tả: "đơn giản, chạy tốt với dữ liệu test". Liệt kê lỗi và thiết kế lại.

::::deep[Lời giải Bài 1]
- `GET` có side effect nặng: crawler, prefetch, link preview, proxy retry đều chạy lại export.
- Đồng bộ: quá 60 giây là `504` mà server vẫn chạy; giữ thread và connection DB vài phút.
- `findAll` + `XSSFWorkbook` + `byte[]`: cả kết quả, workbook và file nằm trong heap: OOM với 500 MB.
- Thiết kế lại: `POST /v1/exports` (Idempotency-Key) → `202` + `Location`; worker stream từ DB (fetch size) qua `SXSSFWorkbook`/CSV, upload multipart lên object storage; `GET /v1/jobs/{id}` có `Retry-After`; `GET /result` → `303` presigned URL, `410` khi hết hạn; giới hạn job mỗi user.
::::

### Bài 2: Đọc sự cố "thanh toán thất bại nhưng tiền đã trừ"

Khiếu nại: app báo "thanh toán thất bại" nhưng ngân hàng đã trừ tiền. Log: request đầu `201` sau 9 giây (client timeout ở 8 giây); retry cùng `Idempotency-Key` nhận `409 Duplicated!`, app coi là lỗi. Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** server chặn trùng đúng, nhưng trả lỗi thay cho kết quả: retry phải nhận **đúng response lần đầu** (`201` + payment). Client hiểu `409` là thất bại.
- **Sửa server:** lưu response cùng key; retry sau khi xong trả lại `201` y nguyên; chỉ trả `409` khi request đầu **đang** chạy, kèm `Retry-After`.
- **Sửa client:** `409 REQUEST_IN_PROGRESS` thì chờ rồi retry cùng key, không báo thất bại; tăng timeout client hoặc chuyển thanh toán chậm sang job bất đồng bộ.
- **Đối soát:** query các key có response `201` mà app ghi nhận thất bại, liên hệ khách.
::::

## Tóm tắt

- Việc lâu hơn timeout gateway thành job: `POST` → `202` + `Location` → hỏi trạng thái.
- Worker đọc và ghi theo luồng; file đi qua presigned URL.
- Webhook ký HMAC trên raw body + timestamp; vẫn giữ API trạng thái.
- Idempotency-Key trả đúng response lần đầu; khác body `422`, đang chạy `409`.
- Không bao giờ tạo job bằng `GET`.

Đọc lại: [Phần 1: Method idempotent, URL và phân trang](/posts/thiet-ke-rest-api-nang-cao).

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
