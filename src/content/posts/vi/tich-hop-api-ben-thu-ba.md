---
title: "Tích hợp bên thứ ba: chọn nhà cung cấp, đồng bộ hay bất đồng bộ, webhook và anti-corruption layer"
description: "Chữ ký webhook thỉnh thoảng sai, có người tắt kiểm cho chạy được, và từ đó ai cũng đổi được trạng thái đơn. Cách nhận kết quả từ cổng thanh toán hay eKYC mà không bị giả mạo, bị trùng, hay phụ thuộc vào mã lỗi của họ."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [third-party-integration, webhook, anti-corruption-layer, vendor-selection, signature-verification]
---

> Cụm bài **Tích hợp bên thứ ba**: **1. Chọn nhà cung cấp, webhook và anti-corruption layer** · [2. Timeout, retry, circuit breaker và bulkhead](/posts/timeout-retry-va-circuit-breaker)

:::summary
Với việc lâu như thanh toán hay eKYC, gọi đối tác để tạo yêu cầu rồi chờ họ báo kết quả qua webhook, kèm một job tự đi hỏi khi webhook không tới. Kiểm chữ ký trên đúng những byte nhận được, trước khi parse. Mã trạng thái của đối tác chỉ nên nằm trong một adapter, để ngày đổi đối tác không phải sửa cả hệ thống.
:::

::::sheet
### Tiêu chí chọn nhà cung cấp API
Xét trước tiêu chí nào chọn sai thì khó sửa nhất.

- Bảo mật kém có thể làm mất tiền thật
- Độ tin cậy kém làm đơn sai trạng thái, phải đối soát tay
- Hiệu năng kém còn bù được bằng cache hoặc queue
- Tích hợp phức tạp tốn thêm công kỹ sư

### Gọi API đồng bộ hay chờ webhook
Việc xong trong một hai giây thì gọi rồi chờ luôn. Việc lâu như thanh toán, eKYC thì gọi để tạo yêu cầu, nhận kết quả qua **webhook** và tự hỏi trạng thái khi webhook trễ.

```mermaid
flowchart TD
  A["Backend gọi tạo yêu cầu"] --> B["Bên thứ ba"]
  B -->|"webhook khi xong"| U["Hàm cập nhật idempotent"]
  P["Hỏi trạng thái khi trễ"] --> U
  J["Job quét yêu cầu treo"] --> U
  R["Đối soát hằng ngày"] --> U
```

### Kiểm chữ ký webhook trên body thô
Webhook là endpoint công khai, ai cũng gọi được. Vì vậy phải kiểm chữ ký trên **body thô** rồi mới parse.

| Bước | Chặn được |
| --- | --- |
| HMAC trên body thô | Giả mạo, sửa nội dung |
| Timestamp lệch > 5 phút | Phát lại request cũ |
| Bỏ qua event id đã xử lý | Xử lý trùng |
| Lưu rồi trả 2xx nhanh | Bị gửi lại vì xử lý lâu |

### Xử lý webhook trùng và sai thứ tự
Đối tác gửi lại tới khi nhận 2xx (**at-least-once**), và `refunded` có thể tới trước `succeeded`. Dùng `UPDATE` có điều kiện để trạng thái chỉ đi tới.

```sql
UPDATE payment SET status = 'PAID'
WHERE id = ? AND status = 'PENDING';
-- 0 dòng: trùng hoặc đã đi xa hơn
```

### Anti-corruption layer giữ mã của đối tác trong adapter
**Anti-corruption layer** là một interface theo ngôn ngữ nghiệp vụ của mình, mỗi đối tác có một adapter. Mã như `vnp_ResponseCode` chỉ nằm trong adapter.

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
- So chữ ký bằng `MessageDigest.isEqual` để thời gian so không làm lộ chữ ký.
- Log cả mã mình đã trả lời và thời gian xử lý.
- Test bằng sandbox, server giả lập lỗi và chữ ký mẫu cố định.
### Điểm phỏng vấn
- Webhook khác polling thế nào? → Webhook là đối tác gọi mình, polling là mình hỏi định kỳ.
- Bảo vệ endpoint webhook thế nào? → Kiểm chữ ký, timestamp và event id trùng.
- eKYC mất 5–60 giây thì làm sao? → Gọi để tạo yêu cầu, nhận kết quả qua webhook.
### Lỗi thường gặp
- Tính HMAC trên JSON đã serialize lại, nên chữ ký thỉnh thoảng sai.
- Để mã trạng thái của đối tác lan khắp code nghiệp vụ.
- Áp webhook theo thứ tự tới, làm trạng thái đi lùi.
::::

Cổng thanh toán gọi vào `/webhooks/payments` mỗi khi khách trả tiền xong, kèm một chữ ký để bạn biết đúng là họ gọi. Code nhận bằng `@RequestBody WebhookEvent`, đổi object đó lại thành JSON rồi tính chữ ký. Phần lớn là khớp, thỉnh thoảng lại sai. Một tuần sau, có người tắt luôn bước kiểm chữ ký để hết lỗi.

Từ hôm đó, bất cứ ai biết địa chỉ này đều có thể gửi một cái JSON nói rằng đơn của họ đã thanh toán.

## Kiểm chữ ký webhook trên body thô

Đối tác ký lên đúng chuỗi byte họ gửi. Parse thành object rồi ghi lại thì thứ tự field, khoảng trắng, cách viết số có thể khác đi một chút, và chỉ cần lệch một byte là chữ ký khác hẳn. Vì vậy phải nhận body thô, kiểm xong mới parse:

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

Thời điểm gửi cũng nằm trong phần được ký, và lệch quá 5 phút thì từ chối, để người lấy được một request cũ không gửi lại được mãi. So chữ ký bằng `MessageDigest.isEqual`, vì `equals` thường dừng ở ký tự sai đầu tiên và thời gian trả lời để lộ dần chữ ký đúng.

Tên header và cách ghép chuỗi mỗi đối tác một kiểu, nên lấy ví dụ trong tài liệu của họ làm test cố định. [VNPay](https://steelreed.com/posts/tich-hop-cong-thanh-toan-vnpay/) chẳng hạn, ký trên tham số URL chứ không ký trên body.

## Xử lý webhook trùng, sai thứ tự hoặc không tới

Đối tác gửi lại cho tới khi nhận được 2xx, nên trùng là chuyện thường. `refunded` cũng có thể tới trước `succeeded`. Lưu mã sự kiện để nhận ra cái đã xử lý, và chỉ cho trạng thái đi tới, bằng `UPDATE` có kèm điều kiện trạng thái hiện tại. Cập nhật được 0 dòng thì bỏ qua.

Trả lời thì phải nhanh, nhưng chỉ sau khi đã lưu. Nếu trả 2xx trước rồi lưu bị lỗi thì sự kiện đó mất luôn, vì đối tác nghĩ bạn đã nhận. Gửi email hay gọi service khác thì để chạy sau.

Còn webhook không bao giờ tới, vì lúc họ gọi thì server bạn đang khởi động lại chẳng hạn, thì phải tự đi hỏi:

```mermaid
flowchart LR
    A["Backend của mình"] -->|"1. gọi đồng bộ tạo yêu cầu"| B["Bên thứ ba"]
    B -->|"2. webhook khi xong"| A
    A -->|"3. hỏi trạng thái khi webhook trễ"| B
    J["Job quét yêu cầu treo"] --> A
```

Một job quét các yêu cầu treo quá vài phút và gọi API hỏi trạng thái, cuối ngày đối soát với file của đối tác. Cả ba đường cùng đi qua một hàm cập nhật, nên đường nào tới trước cũng được. [Bài về IPN tới muộn](https://steelreed.com/posts/thanh-toan-ipn-muon-va-doi-soat/) kể kỹ hơn phần đối soát.

Kiểu tạo trước, nhận kết quả sau này dành cho việc lâu. Tra tỉ giá hay kiểm địa chỉ trả lời trong một hai giây thì gọi rồi chờ luôn cho gọn. Gửi SMS, đẩy đơn sang vận chuyển thì bỏ vào queue, vì khách không cần chờ kết quả. Gọi kiểu nào cũng cần [timeout và circuit breaker](https://steelreed.com/posts/timeout-retry-va-circuit-breaker/).

## Giữ mã lỗi của đối tác trong anti-corruption layer

Với VNPay, mã 24 nghĩa là khách tự huỷ giao dịch. Đối tác khác có bảng mã khác, và rất dễ để `vnp_ResponseCode` lan khắp code nghiệp vụ. Tới ngày thêm cổng thứ hai, bạn phải thêm `if` ở mọi chỗ đó.

Đặt một interface bằng ngôn ngữ của mình, `PaymentGateway` với `createCheckout`, `queryStatus`, `parseCallback`, và mỗi đối tác một adapter dịch mã của họ sang trạng thái của mình. Người ta gọi lớp này là anti-corruption layer. Gặp mã chưa từng thấy thì dịch thành `Unknown` và báo động. Nếu đoán nó là thất bại, khách có thể trả tiền lần nữa và bạn phải hoàn tiền.

## Chọn nhà cung cấp theo bảo mật và độ tin cậy trước

Khi so vài nhà cung cấp, bảng phí thường được mở ra đầu tiên. Mình thì xét trước những thứ khó sửa nhất nếu chọn sai. Bảo mật đứng đầu, với cổng thanh toán thì xin giấy xác nhận PCI DSS còn hiệu lực (bản hiện hành là 4.0.1). Kế đó là độ tin cậy: có API hỏi trạng thái không, webhook lỗi thì gửi lại mấy lần, file đối soát ra sao. Chậm thì còn bù được bằng queue, tài liệu khó đọc thì tốn thêm công, hai chuyện này xét sau.

SMS OTP nên có sẵn hai nhà cung cấp, vì một bên nghẽn là khách không đăng nhập được. Cổng thanh toán thì một bên là đủ để bắt đầu, miễn là đã có interface ở trên.

## Bài tập

### Bài 1: Thiết kế luồng tích hợp dịch vụ eKYC

Dịch vụ eKYC nhận ảnh CCCD và ảnh chân dung, 5 tới 60 giây sau báo kết quả qua webhook, và có API hỏi trạng thái từng yêu cầu. Bạn thiết kế luồng thế nào?

::::deep[Lời giải Bài 1]
Khách nộp ảnh: mã hoá rồi lưu ảnh, tạo một dòng `kyc_request` ở trạng thái `SUBMITTED`, đưa việc gọi đối tác vào queue và trả lời khách ngay.

Worker gọi đối tác với idempotency key là `kyc_request.id`, có timeout và thử lại có giãn cách. Gọi được thì chuyển sang `PROCESSING`.

Webhook tới: kiểm chữ ký trên body thô và thời điểm gửi, lưu nguyên văn, chuyển sang `APPROVED`, `REJECTED` hoặc `NEEDS_REVIEW` bằng `UPDATE` có điều kiện, rồi trả 2xx.

Mỗi phút một job đi hỏi trạng thái những yêu cầu `PROCESSING` quá 2 phút, có giới hạn tốc độ để không bị đối tác chặn.
::::

### Bài 2: Khách đã trả tiền nhưng đơn vẫn PENDING

Khách đã bị trừ tiền, đơn vẫn `PENDING`. Log cho thấy cổng thanh toán gọi tới lúc 10:02, code trả về `00` (đã nhận), nhưng database không có thay đổi nào. Cổng cũng không gọi lại. Chuyện gì đã xảy ra?

::::deep[Lời giải Bài 2]
Code trả `00` trước khi dữ liệu được lưu. Có thể phần cập nhật chạy bất đồng bộ rồi lỗi, hoặc commit hỏng sau khi đã trả lời. Cổng thấy `00` nên coi như xong.

Sửa: ghi lại lời gọi và cập nhật đơn trong cùng một transaction, commit xong mới trả `00`. Nếu xử lý lâu thì ít nhất phải ghi được lời gọi vào bảng trước.

Lưu thêm mã mình đã trả và mất bao lâu, lần sau nhìn là thấy. Và job đi hỏi trạng thái những đơn `PENDING` quá hạn sẽ cập nhật được các đơn bị bỏ sót, kể cả đơn hôm nay.
::::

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
