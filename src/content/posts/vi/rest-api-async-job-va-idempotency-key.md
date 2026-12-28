---
title: "REST API nâng cao: export bất đồng bộ, Idempotency-Key và tài liệu API"
description: "Nút xuất Excel chạy 4 phút trong khi gateway cắt ở giây thứ 60, và một khách bị báo thanh toán thất bại dù tiền đã trừ. Cách biến việc lâu thành job có phiếu hẹn, và cách để gọi lại một request thanh toán mà không trừ tiền hai lần."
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
Việc nào lâu hơn timeout của gateway thì nhận trước, làm sau: trả `202` kèm địa chỉ để hỏi tiến độ, xong thì cho tải file từ object storage. Với request có trừ tiền, client gửi kèm một `Idempotency-Key`, và lần gọi lại phải nhận đúng kết quả của lần đầu, đừng trả về một lỗi "trùng". Ghi rõ từng mã lỗi nghĩa là gì, vì client dựa vào đó để biết có nên gọi lại không.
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

Tuần này có hai chuyện. Thứ Ba, admin bấm "Xuất Excel" cho một file 500 MB. Server cần 4 phút, gateway cắt ở giây thứ 60 và trả `504`. Server không biết gì, vẫn chạy tiếp. Admin tưởng hỏng nên bấm lại, giờ có hai lượt xuất cùng chạy, và pod hết bộ nhớ.

Thứ Sáu, một khách thanh toán. Tiền trừ xong thì mạng đứt, app tự gọi lại, server trả "Duplicated!", app hiện "Thanh toán thất bại". Khách gọi tổng đài.

Hai chuyện chung một gốc: câu trả lời không về kịp, và bên gọi không biết bên kia đã làm tới đâu.

## Đưa một tờ phiếu hẹn

Mang đồ ra tiệm giặt, bạn không đứng chờ. Người ta đưa phiếu, chiều quay lại hỏi. API xuất file cũng làm vậy.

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

`POST /v1/exports` ghi một job vào bảng rồi trả ngay `202 Accepted`, header `Location` trỏ tới `/v1/jobs/001`. Mã 202 có nghĩa là đã nhận, chưa xong. Client gọi địa chỉ đó vài giây một lần, server kèm `Retry-After` để nói khi nào nên hỏi lại. Xong rồi thì `/result` chuyển hướng tới một link tải có chữ ký, hết hạn sau 15 phút. File đi thẳng từ object storage về máy khách, không qua app. File đã bị dọn thì trả `410`.

Tạo job phải là `POST`. Đặt nó sau một link `GET` thì trình duyệt tải trước, bot quét link, proxy tự gọi lại đều có thể khởi động thêm một lượt xuất 500 MB.

Đang có job giống vậy chạy thì trả lại phiếu cũ. Mỗi người cũng chỉ nên có vài job một lúc, quá thì `429`.

## Worker đừng ôm cả file

Pod chết hôm thứ Ba vì `findAll()` nạp hết dữ liệu vào bộ nhớ rồi dựng cả file Excel cũng trong bộ nhớ. Worker nên đọc vài nghìn dòng, ghi ra, rồi đọc tiếp. File to gấp mười thì bộ nhớ vẫn thế.

Trên PostgreSQL, driver chỉ đọc từng phần khi tắt `autoCommit` và đặt `fetchSize` lớn hơn 0, quên một trong hai là nó lặng lẽ tải hết. Phần ghi thì dùng `SXSSFWorkbook` hoặc CSV, ghi tới đâu đẩy lên object storage tới đó.

Worker cũng có lúc chết giữa chừng. Khi nhận job nó ghi `locked_until` và gia hạn trong lúc làm. Quá hạn mà không ai gia hạn thì worker khác lấy job đó bằng `SKIP LOCKED` và làm lại.

Để biết khi nào xong, client hỏi định kỳ là đủ cho hầu hết trường hợp. Đối tác có server riêng thì có thể nhận webhook: ký `HMAC-SHA256` trên timestamp cộng nguyên văn body, bên nhận từ chối timestamp cũ và bỏ qua `event_id` đã xử lý. Vẫn giữ API hỏi trạng thái, vì webhook có thể lạc.

## Gọi lại mà không trừ tiền lần nữa

Server hôm thứ Sáu đã chặn trùng thành công. Nó chỉ trả lời sai. Người gọi lại đâu có muốn biết request bị trùng, họ muốn biết lần đầu kết quả ra sao.

Client sinh một mã cho mỗi lần khách bấm thanh toán, gửi trong header `Idempotency-Key`, và giữ nguyên mã đó khi gọi lại. Server lưu mã cùng với response:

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

Hai request cùng mã tới một lúc thì câu `INSERT` thứ hai phải chờ câu thứ nhất commit, rồi đọc được kết quả đã lưu. Đừng thay `ON CONFLICT` bằng cách bắt `DataIntegrityViolationException`: trên PostgreSQL, sau lỗi đó transaction đã hỏng, không đọc thêm được gì.

Đoạn này đúng khi tiền nằm trong chính database của bạn. Gọi sang cổng thanh toán bên ngoài thì phải lưu mã trước và commit, gọi xong mới ghi kết quả. Lúc ấy nhánh `409` mới có việc để làm, và [trường hợp cổng không trả lời](https://steelreed.com/interview/microservices/idempotency-key-external-call-timeout/) cần nghĩ riêng.

Không phải lỗi nào cũng lưu. Body sai định dạng (`400`) thì không, để khách sửa rồi gửi lại. "Không đủ số dư" là một kết quả thật nên lưu. Database đứt giữa chừng thì mã được rollback cùng mọi thứ khác, gọi lại sẽ chạy như lần đầu.

## Viết ra cho người gọi biết

App hôm thứ Sáu hiểu `409` là thất bại vì không ai nói cho nó biết nghĩa khác. Tài liệu của mỗi endpoint nên có header bắt buộc, một lệnh cURL chạy được, và một bảng mã lỗi có cột "client nên làm gì": `409` thì chờ rồi gọi lại cùng mã, `422` thì dừng và sửa code.

Sinh OpenAPI từ code để nó không lệch, và chạy các lệnh cURL mẫu trong CI.

## Bài tập

### Bài 1: Duyệt endpoint export của AI

AI viết `@GetMapping("/products/jobs/export") ResponseEntity<byte[]> export(@RequestParam String name)`. Bên trong gọi `repo.findAll(spec)`, dựng `XSSFWorkbook`, trả `byte[]`. Nó ghi "đơn giản, chạy tốt với dữ liệu test". Điều gì xảy ra với dữ liệu thật, và bạn thiết kế lại thế nào?

::::deep[Lời giải Bài 1]
Quá 60 giây là client nhận `504` trong khi server vẫn làm tiếp, giữ một thread và một connection database suốt mấy phút.

Kết quả truy vấn, workbook và mảng byte cùng nằm trong heap. Vài trăm MB dữ liệu là hết bộ nhớ.

`GET` thì ai cũng gọi lại được, kể cả máy.

Thiết kế lại: `POST /v1/exports` trả `202` kèm `Location`. Worker đọc theo `fetchSize`, ghi bằng `SXSSFWorkbook` hoặc CSV, đẩy multipart lên object storage. `GET /v1/jobs/{id}` có `Retry-After`, `/result` trả `303` tới link có hạn, `410` khi file đã dọn.
::::

### Bài 2: Báo thất bại nhưng tiền đã trừ

Log cho thấy request đầu trả `201` sau 9 giây. Client đặt timeout 8 giây. Nó gọi lại với cùng `Idempotency-Key`, nhận `409 Duplicated!` và hiện "Thanh toán thất bại". Sửa ở đâu?

::::deep[Lời giải Bài 2]
Sửa server trước. Lần gọi lại tới sau khi lần đầu đã xong, nên phải trả đúng `201` cùng nội dung payment đã lưu. `409` chỉ dành cho lúc lần đầu còn đang chạy, kèm `Retry-After`.

Sửa client: gặp `409 REQUEST_IN_PROGRESS` thì chờ rồi gọi lại cùng mã, trong lúc đó hiện "đang xử lý". Timeout 8 giây cho một việc có khi mất 9 giây là quá sát, nới ra hoặc chuyển thanh toán chậm thành job.

Rồi đi dọn hậu quả. Tìm các mã đã lưu `201` mà app ghi là thất bại, và liên hệ những khách đó trước khi họ gọi tới.
::::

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
