---
title: "Tích hợp bên thứ ba: chọn nhà cung cấp, đồng bộ hay bất đồng bộ, webhook và anti-corruption layer"
description: "Khuôn chung khi tích hợp cổng thanh toán, SMS, eKYC hay vận chuyển: thứ tự đánh giá yêu cầu, tiêu chí chọn nhà cung cấp, chọn kiểu tích hợp, nhận webhook an toàn, bọc nhà cung cấp sau interface của mình, log và test."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [third-party-integration, webhook, anti-corruption-layer, vendor-selection, signature-verification]
---

Mỗi tích hợp bên thứ ba (cổng thanh toán, SMS OTP, eKYC, vận chuyển) là phụ thuộc mình không kiểm soát: chậm, lỗi khó hiểu, webhook trùng, đổi API. Bài này rút ra **khuôn chung**. Ví dụ VNPay QR ở [bài tích hợp cổng thanh toán](/posts/tich-hop-cong-thanh-toan-vnpay) và [bài IPN tới muộn và đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat); timeout, retry, circuit breaker, bulkhead ở [phần 2](/posts/timeout-retry-va-circuit-breaker).

:::summary
```mermaid
flowchart LR
    A["Backend của mình"] -->|"1. gọi đồng bộ tạo yêu cầu"| B["Bên thứ ba"]
    B -->|"2. webhook khi xong"| A
    A -->|"3. hỏi trạng thái khi webhook trễ"| B
    J["Job quét yêu cầu treo"] --> A
```

- Đánh giá theo thứ tự: **bảo mật → độ tin cậy → hiệu năng → độ phức tạp** (theo chi phí sửa sai).
- Tác vụ lâu (thanh toán, eKYC): gọi đồng bộ để tạo, nhận kết quả bất đồng bộ qua **webhook**.
- Webhook là đường chính, polling và job quét là lưới an toàn; cùng đi qua một hàm cập nhật **idempotent**.
- Webhook: kiểm chữ ký trên **body thô**, kiểm timestamp, dedupe theo event id, lưu rồi trả 2xx nhanh.
- **Anti-corruption layer**: mã trạng thái của nhà cung cấp chỉ sống trong adapter; mã lạ thành `Unknown`.

**Đọc tiếp nếu:** bạn sắp nối với cổng thanh toán, eKYC hay bất kỳ API ngoài nào gửi webhook.
:::

::::sheet
### Đánh giá và chọn nhà cung cấp
Xét theo thứ tự **chi phí sửa sai**: cái nào sai thì mất nhiều nhất xét trước. Không có bên "tốt nhất", chỉ có bên hợp yêu cầu.

- **Bảo mật** sai: mất tiền thật, không lấy lại được
- **Độ tin cậy** sai: đơn sai trạng thái, đối soát tay
- **Hiệu năng** kém: bù bằng cache, queue, thêm máy
- **Độ phức tạp**: trả dần bằng thời gian kỹ sư

### Đồng bộ hay bất đồng bộ
Việc xong ngay thì gọi đồng bộ. Việc lâu (thanh toán, eKYC) thì **gọi đồng bộ để tạo**, nhận kết quả bất đồng bộ qua **webhook**, polling làm lưới an toàn.

```mermaid
flowchart TD
  A["Backend gọi tạo yêu cầu"] --> B["Bên thứ ba"]
  B -->|"webhook khi xong"| U["Hàm cập nhật idempotent"]
  P["Hỏi trạng thái khi trễ"] --> U
  J["Job quét yêu cầu treo"] --> U
  R["Đối soát hằng ngày"] --> U
```

### Nhận webhook an toàn
Webhook là endpoint công khai, ai cũng gọi được. Kiểm chữ ký trên **body thô**, rồi mới parse.

| Bước | Chặn được |
| --- | --- |
| HMAC trên body thô | Giả mạo, sửa nội dung |
| Timestamp lệch > 5 phút | Phát lại request cũ |
| Dedupe theo event id | Xử lý trùng |
| Lưu rồi trả 2xx nhanh | Bị gửi lại vì xử lý lâu |

### Trùng và sai thứ tự
Bên gửi giao **at-least-once**: `refunded` có thể tới trước `succeeded`. State machine chỉ đi tiến bằng UPDATE có điều kiện.

```sql
UPDATE payment SET status = 'PAID'
WHERE id = ? AND status = 'PENDING';
-- 0 dòng: trùng hoặc đã đi xa hơn
```

### Anti-corruption layer
**Anti-corruption layer**: interface viết bằng ngôn ngữ nghiệp vụ của mình, mỗi nhà cung cấp một adapter. Mã như `vnp_ResponseCode` chỉ sống trong adapter.

```java
sealed interface GatewayStatus {
  record Paid(long amountMinor)
      implements GatewayStatus {}
  record Pending() implements GatewayStatus {}
  record Unknown(String rawCode)
      implements GatewayStatus {} // báo động
}
```

### Ghi nhớ
- Webhook là đường chính, polling và job quét là lưới an toàn.
- So chữ ký bằng `MessageDigest.isEqual` (thời gian hằng).
- Log cả "mình đã trả lời mã gì, sau bao lâu".
- Test: sandbox, server giả lập lỗi, vector chữ ký cố định.
### Điểm phỏng vấn
- Webhook khác polling? → Họ chủ động gọi mình so với mình hỏi định kỳ.
- Bảo vệ endpoint webhook? → Chữ ký body thô, timestamp, dedupe event id.
- eKYC 5–60 giây? → Gọi đồng bộ để tạo, kết quả qua webhook.
### Lỗi thường gặp
- Tính HMAC trên JSON serialize lại: chữ ký "thỉnh thoảng sai", rồi tắt kiểm.
- Rải mã trạng thái của nhà cung cấp khắp service nghiệp vụ.
- Áp webhook theo thứ tự tới, trạng thái đi lùi.
::::

## 1. Vấn đề

Controller webhook nhận `@RequestBody WebhookEvent`, tính HMAC trên JSON serialize lại. Chữ ký "thỉnh thoảng sai" vì thứ tự field và khoảng trắng khác byte gốc. Một tuần sau, ai đó **tắt kiểm chữ ký** cho chạy được: endpoint công khai giờ ai gọi cũng đổi được trạng thái đơn.

## 2. Ý chính

Nhà cung cấp là người nước ngoài; adapter là phiên dịch viên duy nhất của công ty. Đổi đối tác chỉ cần đổi phiên dịch. Xét trước thứ sai thì mất nhiều nhất: bảo mật sai là mất tiền thật, hiệu năng sai còn bù được bằng cache và thêm máy.

| Kiểu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Đồng bộ, chờ kết quả | nhanh dưới 1–2 giây: tỉ giá, kiểm địa chỉ | việc lâu: latency của họ thành của mình |
| Tạo đồng bộ, kết quả qua webhook | thanh toán, eKYC | bạn không mở được endpoint công khai |
| Tạo đồng bộ, polling | họ không có webhook | họ rate limit chặt |
| Queue + worker | không cần chờ: email, SMS, đẩy đơn | người dùng cần kết quả ngay |

Webhook có thể không bao giờ tới (endpoint chết lúc họ gọi, sai URL). Dùng **cả hai**: webhook là đường chính; quá hạn thì hỏi trạng thái; job quét yêu cầu treo; đối soát hằng ngày bằng file.

### 2.1 Nhận webhook an toàn

| Bước | Việc |
| --- | --- |
| 1. Chữ ký trên body thô | nhận `byte[]`/`String`, kiểm HMAC rồi mới parse |
| 2. Chống phát lại | timestamp được ký, lệch quá 5 phút thì từ chối; dedupe theo event id |
| 3. Lưu rồi trả 2xx | ghi DB hoặc outbox, xử lý nặng chạy sau |
| 4. Chịu trùng và sai thứ tự | `refunded` có thể tới trước `succeeded`: state machine chỉ đi tiến |
| 5. Lưu "mình đã trả gì" | mã phản hồi quyết định họ có retry không |

Lọc IP nguồn là lớp phụ, không thay chữ ký. VNPay gửi lại IPN khi merchant trả lỗi hoặc không kịp trả lời, nên handler phải an toàn khi chạy **đồng thời**.

## 3. Trong Java

```java
@PostMapping("/webhooks/payments")
ResponseEntity<String> receive(@RequestBody byte[] raw,
                               @RequestHeader("X-Signature") String sig,
                               @RequestHeader("X-Timestamp") long ts) throws Exception {
    if (Math.abs(clock.instant().getEpochSecond() - ts) > 300) return ResponseEntity.status(400).build();
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(secret, "HmacSHA256"));
    byte[] expected = HexFormat.of().formatHex(mac.doFinal(concat(ts + ".", raw))).getBytes(US_ASCII);
    if (!MessageDigest.isEqual(expected, sig.getBytes(US_ASCII)))   // thời gian hằng
        return ResponseEntity.status(401).build();
    WebhookOutcome o = gateway.parseCallback(raw);                  // adapter: mã của họ -> enum của mình
    payments.apply(o);                                              // UPDATE ... WHERE status = 'PENDING'
    return ResponseEntity.ok("received");
}
```

Ngoài adapter, code nghiệp vụ chỉ thấy `PaymentGateway` với `createCheckout`, `queryStatus`, `parseCallback` và enum của mình; không có `vnp_ResponseCode` nào lọt ra. Ngôn ngữ khác: Node.js cần `express.raw()` để giữ body thô; Go đọc `io.ReadAll(r.Body)` trước khi `json.Unmarshal`.

::::deep[Chọn nhà cung cấp]
So theo bảy nhóm: bảo mật và tuân thủ, phí, độ tin cậy (SLA, API truy vấn trạng thái, cách retry callback), tiền về (T+1 hay T+n, đối soát file hay API), tích hợp (tài liệu, sandbox), vận hành (hỗ trợ, kênh sự cố), chi phí thoát.

PCI DSS 3.2.1 đã hết hiệu lực từ 31/03/2024, bản hiện hành là 4.0.1: xin Attestation of Compliance còn hiệu lực. Biểu phí đổi theo thời gian: ghi vào ADR kèm ngày lấy số liệu.

Một nhà cung cấp dễ tích hợp và đối soát, nhưng họ sự cố là mất doanh thu; nhiều bên có failover nhưng đối soát và test gấp đôi. SMS OTP gần như bắt buộc nhiều bên; cổng thanh toán thường bắt đầu một bên, đặt sau interface của mình.
::::

## 4. Làm việc với AI

**Giao cho AI:** adapter từ tài liệu của nhà cung cấp, test vector chữ ký cố định, server giả lập (WireMock) cho ca chậm, 503, mã lạ, webhook trùng.

**Tự kiểm trong code AI viết:**

- [ ] Chữ ký kiểm trên body thô, so bằng `MessageDigest.isEqual`.
- [ ] Có kiểm timestamp và dedupe event id.
- [ ] Chuyển trạng thái là `UPDATE` có điều kiện, chỉ đi tiến.
- [ ] Mã của nhà cung cấp không xuất hiện ngoài adapter; mã lạ thành `Unknown` và báo động.
- [ ] Lời gọi ra có timeout và idempotency key; mỗi lời gọi một dòng log có mã tham chiếu hai bên.

## 5. Bài tập

### Bài 1: Thiết kế tích hợp eKYC

Dịch vụ eKYC nhận ảnh CCCD và chân dung, trả kết quả sau 5–60 giây qua webhook, có API hỏi trạng thái theo từng yêu cầu. Thiết kế luồng.

::::deep[Lời giải Bài 1]
- **Bảng** `kyc_request(id, user_id, provider_ref, status, ...)`, trạng thái `SUBMITTED → PROCESSING → APPROVED | REJECTED | NEEDS_REVIEW`.
- **Nộp**: lưu ảnh đã mã hoá, tạo bản ghi, đưa lệnh gọi vào queue.
- **Worker** gọi nhà cung cấp với idempotency key = `kyc_request.id`, timeout, retry có jitter.
- **Webhook**: kiểm chữ ký body thô và timestamp, lưu nguyên văn, chuyển trạng thái có điều kiện, trả 2xx ngay.
- **Job** mỗi phút hỏi trạng thái các yêu cầu `PROCESSING` quá 2 phút, giới hạn tốc độ.
- Mã lạ thành `NEEDS_REVIEW` cho người duyệt tay.
::::

### Bài 2: "Đơn vẫn chờ dù đã trả tiền"

Khách báo đã bị trừ tiền nhưng đơn vẫn `PENDING`. Log có IPN tới lúc 10:02, handler trả `00`, nhưng DB không có thay đổi. Cổng không gửi lại. Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
Handler trả `00` **trước khi** transaction commit (ví dụ trả trong controller, còn cập nhật chạy bất đồng bộ rồi lỗi; hoặc commit thất bại sau khi response đã gửi). Cổng thấy `00` nên dừng retry.

Sửa: chỉ trả `00` sau khi đã ghi bền (bản ghi callback + cập nhật trạng thái trong cùng transaction, hoặc ghi outbox trước). Lưu mã phản hồi và thời gian xử lý cạnh bản ghi callback để thấy lỗi kiểu này ngay. Job hỏi trạng thái payment `PENDING` quá hạn là lưới bắt nốt.
::::

## Tóm tắt

- Xét bảo mật trước, độ phức tạp sau cùng.
- Việc lâu: tạo đồng bộ, kết quả qua webhook, kèm polling và job quét.
- Kiểm chữ ký trên body thô, kiểm timestamp, dedupe, lưu rồi trả 2xx.
- State machine chỉ đi tiến; webhook trùng và sai thứ tự là bình thường.
- Mã của nhà cung cấp chỉ sống trong adapter.

Đọc thêm: [Tích hợp cổng thanh toán VNPay](/posts/tich-hop-cong-thanh-toan-vnpay).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| webhook | /ˈweb.hʊk/ | lời gọi ngược khi có sự kiện | "We verify the webhook signature on the raw body." |
| replay attack | /ˈriː.pleɪ əˈtæk/ | tấn công phát lại | "A signed timestamp protects the webhook against replay attacks." |
| anti-corruption layer | /ˌæn.t̬i kəˈrʌp.ʃən ˈleɪ.ɚ/ | lớp chuyển đổi, chặn model bên ngoài lan vào hệ thống | "The anti-corruption layer keeps the provider's status codes out of our domain." |
| reconciliation | /ˌrek.ən.sɪl.iˈeɪ.ʃən/ | đối soát | "Daily reconciliation catches whatever the webhooks missed." |
| idempotency key | /ˌaɪ.dəmˈpoʊ.tən.si kiː/ | khoá idempotent | "We resend the payment with the same idempotency key." |
| settlement | /ˈset̬.əl.mənt/ | tiền về tài khoản merchant | "Settlement lands the next business day, minus fees." |
| attestation of compliance | /ˌæt.esˈteɪ.ʃən əv kəmˈplaɪ.əns/ | văn bản xác nhận tuân thủ | "Ask the provider for a current PCI DSS attestation of compliance." |
| raw body | /rɑː ˈbɑː.di/ | body thô chưa parse | "Verify the signature on the raw body before parsing it." |
