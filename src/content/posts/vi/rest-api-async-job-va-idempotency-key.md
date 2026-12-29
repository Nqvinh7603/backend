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
### Export đồng bộ bị timeout và hết bộ nhớ
Export 500 MB mất vài phút, lâu hơn timeout của gateway (thường 60 giây). Làm đồng bộ sẽ gặp bốn lỗi.

- Client nhận `504` rồi bấm lại, thành hai job
- `findAll()` nạp cả kết quả vào heap gây OOM
- Thread và connection DB bị giữ vài phút
- Đứt mạng giữa chừng phải làm lại từ đầu

### Async job trả 202 và presigned URL
`POST` tạo job và trả **`202`** kèm `Location`. Client hỏi trạng thái, xong thì tải file thẳng từ object storage qua **presigned URL**.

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

### Xử lý job hỏng và ký webhook
Worker đọc DB và upload theo luồng nên bộ nhớ không tăng theo file. Webhook ký HMAC trên timestamp và raw body.

| Kiểu hỏng | Cách chặn |
| --- | --- |
| Worker chết giữa chừng | Lease `locked_until` hết hạn, worker khác làm lại |
| File kết quả đã bị dọn | Trả `410 Gone`, đừng trả `500` |
| Đoán id job của người khác | Dùng UUID và kiểm tra quyền |
| Quá nhiều job | Giới hạn job mỗi user, trả `429` |

### Idempotency-Key lưu và trả lại response đầu
Ràng buộc UNIQUE chỉ chặn bản ghi thứ hai. **Idempotency-Key** còn giúp lần gọi lại nhận đúng response của lần đầu.

```mermaid
flowchart TD
  A["Request + Idempotency-Key"] --> B{"Key đã có?"}
  B -->|chưa| C["Insert IN_PROGRESS, xử lý, lưu response"]
  B -->|"có, body khác"| D["422"]
  B -->|"có, đang xử lý"| E["409 hoặc chờ"]
  B -->|"có, COMPLETED"| F["Trả response đã lưu"]
```

### Response envelope và mã lỗi nghiệp vụ
**Envelope** gồm `meta` và `data` giúp mọi response có cùng cấu trúc. Mã 6 chữ số ghép HTTP status với số thứ tự lỗi.

```json
{ "meta": { "code": "422001",
    "type": "INSUFFICIENT_DEBIT_AMOUNT",
    "request_id": "c0a8012e-..." },
  "data": null }
```

### Ghi nhớ
- Client sinh key, giữ nguyên khi retry, unique theo `(client_id, key)`.
- Không lưu lỗi validation `400`, chỉ lưu kết quả nghiệp vụ đã chốt.
- Hệ thống mới nên dùng Problem Details (RFC 9457) cho lỗi.
- Sinh OpenAPI từ code và chạy cURL mẫu trong CI.
### Điểm phỏng vấn
- Khi nào trả `202` thay vì `201`? → Khi mới nhận job, việc chưa xong.
- Bên nhận webhook tự bảo vệ thế nào? → Kiểm HMAC, từ chối timestamp cũ, bỏ `event_id` trùng.
- Cùng key, khác body thì sao? → Trả `422`, không trả kết quả cũ.
### Lỗi thường gặp
- Tạo job bằng `GET` nên crawler, proxy retry tạo thêm job.
- Retry nhận "Duplicated!" nên client tưởng thanh toán thất bại.
- Mã `400001` đi với HTTP `401`, không khớp status.
::::

Tuần này có hai chuyện. Thứ Ba, admin bấm "Xuất Excel" cho một file 500 MB. Server cần 4 phút, gateway cắt ở giây thứ 60 và trả `504`. Server không biết gì, vẫn chạy tiếp. Admin tưởng hỏng nên bấm lại, giờ có hai lượt xuất cùng chạy, và pod hết bộ nhớ.

Thứ Sáu, một khách thanh toán. Tiền trừ xong thì mạng đứt, app tự gọi lại, server trả "Duplicated!", app hiện "Thanh toán thất bại". Khách gọi tổng đài.

Hai chuyện có chung một nguyên nhân: response không về kịp, và bên gọi không biết server đã làm tới đâu.

## Trả 202 Accepted và cho client hỏi trạng thái job

Với việc lâu hơn timeout, API nên nhận yêu cầu, trả về ngay một địa chỉ để hỏi tiến độ, còn việc xuất file để worker làm sau. Cách này gọi là async job.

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

Tạo job phải là `POST`. Nếu dùng `GET` thì trình duyệt tải trước, bot quét link, proxy tự gọi lại đều có thể khởi động thêm một lượt xuất 500 MB.

Đang có job giống vậy chạy thì trả lại địa chỉ của job đó. Mỗi người cũng chỉ nên có vài job một lúc, quá thì trả `429`.

## Cho worker ghi file theo luồng, giữ lease và gửi webhook

Pod chết hôm thứ Ba vì `findAll()` nạp hết dữ liệu vào bộ nhớ rồi dựng cả file Excel cũng trong bộ nhớ. Worker nên đọc vài nghìn dòng, ghi ra, rồi đọc tiếp. File to gấp mười thì bộ nhớ dùng vẫn như cũ.

Trên PostgreSQL, driver chỉ đọc từng phần khi tắt `autoCommit` và đặt `fetchSize` lớn hơn 0. Quên một trong hai thì driver tải hết kết quả mà không báo gì. Phần ghi thì dùng `SXSSFWorkbook` hoặc CSV, ghi tới đâu đẩy lên object storage tới đó.

Worker cũng có lúc chết giữa chừng. Khi nhận job nó ghi `locked_until` và gia hạn trong lúc làm, quyền giữ job có thời hạn này gọi là lease. Quá hạn mà không ai gia hạn thì worker khác lấy job đó bằng `SKIP LOCKED` và làm lại.

Để biết khi nào xong, client hỏi định kỳ là đủ cho hầu hết trường hợp. Đối tác có server riêng thì có thể nhận webhook: ký `HMAC-SHA256` trên timestamp cộng nguyên văn body, bên nhận từ chối timestamp cũ và bỏ qua `event_id` đã xử lý. Vẫn giữ API hỏi trạng thái, vì webhook có thể không tới nơi.

## Dùng Idempotency-Key để retry không trừ tiền hai lần

Server hôm thứ Sáu đã chặn được lần trừ tiền thứ hai, nhưng response của nó sai. Client gọi lại để biết lần đầu kết quả ra sao, còn lỗi "trùng" không cho biết điều đó.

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

Đoạn này đúng khi tiền nằm trong chính database của bạn. Gọi sang cổng thanh toán bên ngoài thì phải lưu mã trước và commit, gọi xong mới ghi kết quả. Khi đó request thứ hai có thể gặp mã đang xử lý và nhận `409`, còn [trường hợp cổng không trả lời](https://steelreed.com/interview/microservices/idempotency-key-external-call-timeout/) phải xử lý riêng.

Không phải lỗi nào cũng lưu. Body sai định dạng (`400`) thì không, để khách sửa rồi gửi lại. "Không đủ số dư" là một kết quả thật nên lưu. Database đứt giữa chừng thì mã được rollback cùng mọi thứ khác, gọi lại sẽ chạy như lần đầu.

## Viết tài liệu mã lỗi và sinh OpenAPI từ code

App hôm thứ Sáu hiểu `409` là thất bại vì tài liệu không nói mã đó nghĩa là gì. Tài liệu của mỗi endpoint nên có header bắt buộc, một lệnh cURL chạy được, và một bảng mã lỗi có cột "client nên làm gì": `409` thì chờ rồi gọi lại cùng mã, `422` thì dừng và sửa code.

Sinh OpenAPI từ code để tài liệu luôn khớp với API, và chạy các lệnh cURL mẫu trong CI.

## Bài tập

### Bài 1: Sửa endpoint export dùng GET và trả byte[]

AI viết `@GetMapping("/products/jobs/export") ResponseEntity<byte[]> export(@RequestParam String name)`. Bên trong gọi `repo.findAll(spec)`, dựng `XSSFWorkbook`, trả `byte[]`. Nó ghi "đơn giản, chạy tốt với dữ liệu test". Điều gì xảy ra với dữ liệu thật, và bạn thiết kế lại thế nào?

::::deep[Lời giải Bài 1]
Quá 60 giây là client nhận `504` trong khi server vẫn làm tiếp, giữ một thread và một connection database suốt mấy phút.

Kết quả truy vấn, workbook và mảng byte cùng nằm trong heap. Vài trăm MB dữ liệu là hết bộ nhớ.

`GET` có thể bị trình duyệt, bot hay proxy tự gọi lại, mỗi lần là thêm một lượt xuất.

Thiết kế lại: `POST /v1/exports` trả `202` kèm `Location`. Worker đọc theo `fetchSize`, ghi bằng `SXSSFWorkbook` hoặc CSV, đẩy multipart lên object storage. `GET /v1/jobs/{id}` có `Retry-After`, `/result` trả `303` tới link có hạn, `410` khi file đã dọn.
::::

### Bài 2: Retry nhận 409 dù thanh toán đã thành công

Log cho thấy request đầu trả `201` sau 9 giây. Client đặt timeout 8 giây. Nó gọi lại với cùng `Idempotency-Key`, nhận `409 Duplicated!` và hiện "Thanh toán thất bại". Sửa ở đâu?

::::deep[Lời giải Bài 2]
Sửa server trước. Lần gọi lại tới sau khi lần đầu đã xong, nên phải trả đúng `201` cùng nội dung payment đã lưu. `409` chỉ dành cho lúc lần đầu còn đang chạy, kèm `Retry-After`.

Sửa client: gặp `409 REQUEST_IN_PROGRESS` thì chờ rồi gọi lại cùng mã, trong lúc đó hiện "đang xử lý". Timeout 8 giây cho một việc có khi mất 9 giây là quá sát, nới ra hoặc chuyển thanh toán chậm thành job.

Cuối cùng xử lý các khách đã bị ảnh hưởng. Tìm các mã đã lưu `201` mà app ghi là thất bại, và liên hệ những khách đó trước khi họ gọi tới.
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
| lease | /liːs/ | quyền giữ việc có thời hạn | "A worker holds a lease on the job and renews it while it runs." |
| out of memory (OOM) | /aʊt əv ˈmem.ər.i/ | hết bộ nhớ | "Loading the whole result set into a list caused an out-of-memory error." |
