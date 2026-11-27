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
- Đánh giá theo thứ tự: bảo mật → độ tin cậy → hiệu năng → độ phức tạp (theo chi phí sửa sai).
- Tác vụ lâu (thanh toán, eKYC): gọi đồng bộ để tạo, nhận kết quả bất đồng bộ qua webhook.
- Webhook là đường chính, polling và job quét là lưới an toàn; cùng đi qua một hàm cập nhật idempotent.
- Webhook: kiểm chữ ký trên **body thô**, kiểm timestamp, dedupe theo event id, lưu rồi trả 2xx nhanh.
- Webhook trùng, sai thứ tự: state machine chỉ đi tiến (UPDATE có điều kiện).
- Anti-corruption layer: mã trạng thái của nhà cung cấp chỉ sống trong adapter; mã lạ thành `Unknown` và báo động.
- Bẫy số 1: tính HMAC trên JSON đã parse rồi serialize lại, chữ ký "thỉnh thoảng sai", rồi ai đó tắt kiểm tra.

**Hình dung:** nhà cung cấp là người nước ngoài; adapter là phiên dịch viên duy nhất của công ty, đổi đối tác chỉ cần đổi phiên dịch.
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

## 1. Phân tích yêu cầu: đánh giá theo thứ tự nào

**Ý chính:** xét trước thứ sai thì mất nhiều nhất.

| Thứ tự | Sai thì sao |
| --- | --- |
| 1. Bảo mật | Mất tiền thật, không lấy lại được |
| 2. Độ tin cậy | Đơn sai trạng thái, phải đối soát tay |
| 3. Hiệu năng (throughput, latency) | Còn bù được bằng cache, queue, thêm máy |
| 4. Độ phức tạp | Trả dần bằng thời gian kỹ sư |

### 1.1. Chọn nhà cung cấp

Không có bên "tốt nhất". So theo bảy nhóm: bảo mật, phí, độ tin cậy, tiền về, tích hợp, vận hành, chi phí thoát.

:::pitfall[PCI DSS 3.2.1 đã hết hiệu lực, và biểu phí là ảnh chụp một thời điểm]{level=mid}
PCI DSS 3.2.1 đã nghỉ hưu từ 31/03/2024, bản hiện hành là 4.0.1: xin **Attestation of Compliance** (AOC) còn hiệu lực. Biểu phí đổi theo thời gian: ghi vào ADR kèm ngày lấy số liệu.
:::

::::deep[Bảng tiêu chí chọn nhà cung cấp, biểu phí và PCI DSS hiện hành]
| Tiêu chí | Câu hỏi cụ thể |
| --- | --- |
| Bảo mật, tuân thủ | Có chứng nhận PCI DSS phiên bản hiện hành không, mức nào? Ký request bằng gì? Có IP cố định cho callback không? |
| Phí | Phí theo giao dịch (phần trăm + phí cố định), phí cài đặt, phí duy trì, phí hoàn tiền |
| Độ tin cậy | SLA uptime, lịch bảo trì, lịch sử sự cố, có API truy vấn trạng thái không, callback retry thế nào |
| Tiền về | Settlement (tiền về tài khoản merchant) T+1 hay T+n, đối soát bằng file hay API |
| Tích hợp | Tài liệu, sandbox, SDK, phiên bản API, thời gian để chạy được luồng đầu tiên |
| Vận hành | Hỗ trợ kỹ thuật, trang quản lý, hoàn tiền một phần, báo cáo |
| Thoát | Đổi nhà cung cấp tốn bao nhiêu: token thẻ có mang đi được không, hợp đồng có ràng buộc không |

Mức tuân thủ và biểu phí QR nội địa của năm cổng phổ biến, tại một thời điểm: phí khoảng 1,1% cộng vài nghìn đồng mỗi giao dịch, có bên thu thêm phí cài đặt và phí duy trì hằng tháng. Số này đổi theo hợp đồng và thời điểm. Dùng bảng như khuôn để tự điền, không như dữ liệu tham khảo.
**Bài toán mẫu:**

Sản phẩm cần thu tiền online tự động. Yêu cầu: thanh toán tự động, bảo mật cao, phí thấp, nhiều phương thức, cộng yếu tố mềm (ổn định, hỗ trợ kỹ thuật, khuyến mãi, giao diện, tốc độ tích hợp, trang quản lý). Lời giải: tích hợp một cổng thanh toán thay vì làm việc với từng ngân hàng.

- Mỗi bên có ưu nhược điểm, lựa chọn phụ thuộc yêu cầu. Chi phí thoát là chi phí đổi sang bên khác. Nhiều bảng so sánh vẫn ghi PCI DSS 3.2.1.
- Một bên: tích hợp một lần, đối soát một nguồn, đàm phán phí theo sản lượng; khó đổi. Nhiều bên: định tuyến theo phí hoặc tỉ lệ thành công. SMS OTP cần nhiều bên vì tỉ lệ gửi thành công dao động theo nhà mạng và theo giờ.
- PCI SSC cho nghỉ hưu 3.2.1; các yêu cầu "future-dated" của 4.0.1 bắt buộc từ 31/03/2025 (ví dụ MFA cho mọi truy cập vào môi trường dữ liệu thẻ, kiểm soát script trên trang thanh toán). AOC là văn bản xác nhận tuân thủ, đừng tin một dòng trên website. Biểu phí đàm phán được; ADR là Architecture Decision Record, ghi chép quyết định kiến trúc.
::::

:::tradeoff[Một nhà cung cấp hay nhiều nhà cung cấp]{level=senior}
Một bên dễ tích hợp, đối soát, đàm phán phí, nhưng họ sự cố là mất doanh thu; nhiều bên có failover nhưng tốn lớp trừu tượng, đối soát và test gấp đôi. SMS OTP gần như bắt buộc nhiều bên; cổng thanh toán bắt đầu một bên, đặt sau interface của mình (mục 4).
:::

## 2. Đồng bộ hay bất đồng bộ

**Ý chính:** việc xong ngay thì gọi đồng bộ; việc lâu thì gọi đồng bộ để tạo yêu cầu, nhận kết quả bất đồng bộ. Đúng cho thanh toán, eKYC, xuất hoá đơn, giao hàng.

```mermaid
flowchart LR
    A[Backend của mình] -->|1. Gọi đồng bộ tạo yêu cầu| B[Bên thứ ba]
    B -->|2. Webhook khi xong| A
    A -->|3. Hỏi trạng thái khi webhook trễ| B
    J[Job định kỳ] -->|4. Quét yêu cầu treo| A
```

| Kiểu | Khi nào dùng | Cái giá |
| --- | --- | --- |
| Đồng bộ, chờ kết quả | Nhanh (dưới 1–2 giây): tỉ giá, kiểm tra địa chỉ | Latency và lỗi của họ thành của mình |
| Tạo đồng bộ, kết quả qua webhook | Lâu hoặc chờ người dùng: thanh toán, eKYC | Endpoint công khai; trùng, sai thứ tự, mất |
| Tạo đồng bộ, polling | Họ không có webhook | Tốn request, trễ, dễ bị rate limit |
| Queue + worker | Không cần chờ: email, SMS, đẩy đơn | Thêm broker, dead letter |

:::tradeoff[Tin webhook, polling hay cả hai]{level=senior}
Webhook trễ thấp nhưng có thể không bao giờ tới (endpoint chết lúc họ gọi, sai URL, firewall); polling chắc hơn nhưng chậm, tốn quota. Dùng **cả hai** qua một hàm cập nhật idempotent: webhook là đường chính; người dùng quay lại hoặc quá hạn thì hỏi trạng thái; job quét yêu cầu treo; đối soát hằng ngày bằng file ([bài đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat)).
:::

::::deep[Thêm về kiểu tích hợp]
- Luồng VNPay QR: tạo URL thanh toán đồng bộ (bước 4), kết quả về qua IPN server-to-server (bước 9.1) và qua trình duyệt quay về (bước 9.2).
- Webhook là bên thứ ba chủ động gọi endpoint của mình khi có sự kiện; polling là mình định kỳ hỏi họ. Webhook không tốn request; mất khi họ hết lượt retry.
- Queue + worker tách latency của bên thứ ba khỏi request người dùng và san bớt đỉnh tải; cách chọn broker ở [bài message broker](/posts/message-broker-va-cach-chon).
- Polling cũng dùng khi mình không mở được endpoint; cái giá là trễ theo chu kỳ poll. Queue có trạng thái trung gian; ví dụ thêm là SMS thông báo, đẩy đơn sang hãng vận chuyển.
- Job định kỳ quét yêu cầu treo dùng khi cả hai đường trên đều mất.
::::

## 3. Nhận webhook an toàn

**Ý chính:** webhook là endpoint công khai, ai cũng gọi được: kiểm chữ ký trên body thô, chặn phát lại, lưu rồi trả lời nhanh, chịu được trùng và sai thứ tự.

| Bước | Việc |
| --- | --- |
| 1. Chữ ký trên body thô | HMAC hoặc chữ ký số ([encoding, hash và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so)) |
| 2. Chống phát lại | Timestamp được ký, lệch quá 5 phút thì từ chối; dedupe event id |
| 3. Lọc IP nguồn | Lớp phụ, không thay chữ ký |
| 4. Lưu rồi trả 2xx | Ghi DB (hoặc outbox), xử lý nặng chạy sau |
| 5. Trả đúng mã | Thường `00` thành công, `01` không tìm thấy đơn |

`MessageDigest.isEqual` so sánh trong thời gian hằng, để không đoán dần chữ ký qua thời gian phản hồi (code chạy thử với JDK 21):

```java
static String sign(byte[] secret, long ts, String body) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(secret, "HmacSHA256"));
    return HexFormat.of().formatHex(mac.doFinal((ts + "." + body).getBytes(StandardCharsets.UTF_8)));
}

static String verifyWebhook(byte[] secret, String tsHeader, String sigHeader, String body, Clock clock) throws Exception {
    long ts;
    try { ts = Long.parseLong(tsHeader); } catch (NumberFormatException e) { return "reject: bad timestamp"; }
    if (Math.abs(clock.instant().getEpochSecond() - ts) > 300) return "reject: outside 5-minute window";
    byte[] expected = HexFormat.of().parseHex(sign(secret, ts, body));
    byte[] given;
    try { given = HexFormat.of().parseHex(sigHeader); } catch (IllegalArgumentException e) { return "reject: bad signature format"; }
    return MessageDigest.isEqual(expected, given) ? "accept" : "reject: signature mismatch";
}
// hợp lệ: accept; sửa body: signature mismatch; gửi lại sau 10 phút: outside 5-minute window (đã chạy thử)
```

VNPay gửi lại IPN khi merchant trả `01`, `04`, `97`, `99` hoặc không kịp trả lời, tối đa 10 lần trong khoảng 5 phút: handler phải idempotent và an toàn khi chạy **đồng thời** ([idempotency phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan)).

:::pitfall[Kiểm chữ ký trên JSON đã parse lại thay vì body thô]{level=senior}
HMAC trên `objectMapper.writeValueAsString(event)` gần như chắc khác byte gốc, nên chữ ký "thỉnh thoảng sai". Nhận `@RequestBody byte[] raw` hoặc `String`, kiểm trên đúng các byte đó rồi mới parse.
:::

:::pitfall[Webhook tới trùng, tới muộn và tới sai thứ tự]{level=mid}
`payment.refunded` có thể tới trước `payment.succeeded`. Dedupe theo event id, chuyển trạng thái chỉ đi tiến; khi nghi ngờ, gọi API của họ lấy trạng thái mới nhất.
:::

::::deep[Chi tiết nhận webhook]
- HMAC dùng secret riêng cho mình; chữ ký số kiểm bằng khoá công khai của họ. Timestamp nằm trong phần được ký. Event ghi vào DB rồi trả 2xx. Ít nhất có try/catch để lỗi không thành stack trace.
- HMAC là mã băm có khoá bí mật chung; chữ ký bảo đảm cùng lúc toàn vẹn và nguồn gốc. Replay là kẻ xấu gửi lại một request hợp lệ cũ: chữ ký đúng không có nghĩa là lần đầu.
- IP lọc theo danh sách nhà cung cấp công bố. Xử lý lâu là bị gửi lại. Mã trả về quyết định họ có retry không, theo tài liệu.
- Số lần retry của VNPay: đối chiếu tài liệu hiện hành. Handler nhận trùng lần lượt hoặc đồng thời; cách làm bằng `UPDATE ... WHERE status = 'PENDING'` và unique constraint.
- Bẫy body: controller nhận `@RequestBody WebhookEvent event`. Chuỗi serialize lại khác ở thứ tự field, khoảng trắng, cách viết số, Unicode có escape hay không; rồi ai đó tắt kiểm tra cho chạy được. Cổng ký trên query string như VNPay thì lỗi tương tự là encode lại tham số khác cách cổng encode.
- Bên gửi giao at-least-once (ít nhất một lần, có thể nhiều lần). Event kia tới sau nếu lần gửi đầu lỗi và được retry; áp theo thứ tự tới là ghi đè trạng thái mới bằng cũ. State machine dùng UPDATE có điều kiện trên trạng thái hiện tại; coi webhook chỉ là tín hiệu "có thay đổi".
::::

## 4. Anti-corruption layer: đừng để model của họ lan vào hệ thống

**Ý chính:** mỗi bên thứ ba đứng sau một **anti-corruption layer**: interface của mình bằng ngôn ngữ nghiệp vụ của mình, cộng một adapter cho từng nhà cung cấp lo ký, gọi và ánh xạ mã lỗi.

Lỗi hay gặp: `if (resp.getVnpResponseCode().equals("00"))` rải khắp service đặt hàng, đổi nhà cung cấp là sửa khắp nơi. Phác thảo (chưa chạy):

```java
public interface PaymentGateway {
    CheckoutSession createCheckout(PaymentAttempt attempt);          // URL hoặc QR
    GatewayStatus queryStatus(String attemptRef);                   // cho job đối soát
    WebhookOutcome parseCallback(Map<String, String> rawParams);    // kiểm chữ ký + ánh xạ
}

public sealed interface GatewayStatus {
    record Paid(long amountMinor, String providerTxnId, Instant paidAt) implements GatewayStatus {}
    record Failed(String reason) implements GatewayStatus {}
    record Pending() implements GatewayStatus {}
    record Unknown(String rawCode) implements GatewayStatus {}       // mã lạ: không đoán, báo động
}
```

Adapter là nơi duy nhất biết `vnp_ResponseCode`, đơn vị tiền nhân 100, cách encode khi ký: [pattern Adapter](/posts/adapter-va-factory-pattern) áp vào ranh giới hệ thống.

::::deep[Việc khác của lớp adapter: phiên bản, secret, mã lạ]
- **Ghim phiên bản API và thư viện**: bắt đầu bằng bản mới nhất được hỗ trợ, sau đó nâng có kiểm soát. Bật quét lỗ hổng phụ thuộc (Dependabot, OWASP Dependency-Check), vì SDK của nhà cung cấp kéo theo cả cây thư viện.
- **Secret riêng cho từng môi trường và từng nhà cung cấp**, nằm trong secret manager, xoay được.
- **Mã lạ thành `Unknown` và báo động**, không mặc định thành công hay thất bại.
- DTO và mã trạng thái của nhà cung cấp không được chảy thẳng vào code nghiệp vụ.
::::

## 5. Log và tracing cho từng bước

**Ý chính:** log đầu vào, đầu ra của từng bước, cả thành công, thất bại, exception; khách báo "trả tiền rồi mà đơn vẫn chờ" thì người trực biết trong vài phút request tới bước nào.

Tối thiểu: một dòng log có cấu trúc cho mỗi lời gọi ra và webhook vào (mã tham chiếu của mình, mã giao dịch của họ), bảng riêng lưu nguyên văn request/response quan trọng, metric theo nhà cung cấp và trace id truyền qua lời gọi.

:::til[Ghi lại "mình đã trả lời gì" quan trọng ngang "họ đã gửi gì"]{level=mid}
Trả `99` hay timeout thì họ retry, trả `00` thì dừng. Lưu mã phản hồi và thời gian xử lý cạnh bản ghi callback; nó lộ ra lỗi như handler trả `00` trước khi transaction commit.
:::

::::deep[Chi tiết: field log, bảng lưu nguyên văn, metric và trace id]
- Dòng log có cấu trúc gồm: nhà cung cấp, thao tác, mã tham chiếu của mình, mã giao dịch của họ, HTTP status, mã nghiệp vụ, thời gian, số lần thử, trace id.
- Lưu nguyên văn request và response quan trọng (đã che dữ liệu nhạy cảm) vào bảng riêng, vì log tập trung có thời gian lưu ngắn.
- Metric theo từng nhà cung cấp: latency p50/p99, tỉ lệ lỗi theo mã, trạng thái circuit breaker, số webhook bị từ chối chữ ký. Cảnh báo khi p99 tiến gần timeout của họ hoặc tỉ lệ lỗi tăng.
- Truyền trace id qua header `traceparent` nếu họ hỗ trợ; tối thiểu gửi mã tham chiếu của mình để tra chéo. Cách dựng tracing ở [bài distributed tracing](/posts/distributed-tracing-opentelemetry).
- Xem cả log Nginx ở bước trình duyệt quay về. Bản nguyên văn dùng cho đối soát và tranh chấp.
- Tranh chấp kiểu "cổng nói đã gửi IPN, mình nói chưa nhận": log phía nhận thường chỉ có request tới; câu hỏi thật là mình trả mã gì và sau bao lâu. Lưu mã phản hồi giúp trả lời ngay.
::::

## 6. Test tích hợp

**Ý chính:** sandbox cho luồng đầu cuối, server giả lập trong CI cho lỗi sandbox không tạo được, test cố định cho chữ ký và ánh xạ.

| Loại | Kiểm gì |
| --- | --- |
| Sandbox | Thành công, khách huỷ, sai OTP ([bài đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat)) |
| Server giả lập (WireMock, MockWebServer, `HttpServer` của JDK như [phần 2](/posts/timeout-retry-va-circuit-breaker)) | Chậm hơn timeout, 503 rồi 200, mã lạ, đứt kết nối, webhook trùng và sai thứ tự |
| Vector chữ ký cố định | Payload, secret, chữ ký mẫu từ tài liệu của họ |
| Contract test cho adapter | Response mẫu thật (đã che) ánh xạ đúng; họ đổi API thì test đỏ trước production |

## Bài tập

### Bài 1: Thiết kế tích hợp eKYC

Dịch vụ eKYC nhận ảnh CCCD và ảnh chân dung, trả kết quả sau 5–60 giây qua webhook, không có API hỏi trạng thái theo lô nhưng có API hỏi theo từng yêu cầu. Thiết kế luồng.

::::deep[Lời giải Bài 1: luồng eKYC bất đồng bộ]
- **Bảng** `kyc_request(id, user_id, provider_ref, status, created_at, updated_at)`, trạng thái `SUBMITTED → PROCESSING → APPROVED | REJECTED | NEEDS_REVIEW`.
- **Nộp**: người dùng upload; backend lưu ảnh (mã hoá, xem [phần lưu dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)), tạo bản ghi, đưa lệnh gọi vào queue.
- **Worker** gọi nhà cung cấp với idempotency key là `kyc_request.id`, có timeout và retry có jitter, lưu `provider_ref`.
- **Webhook**: kiểm chữ ký trên body thô và timestamp, lưu nguyên văn, chuyển trạng thái có điều kiện (chỉ đi tiến), trả 2xx ngay.
- **Job** mỗi phút hỏi trạng thái các yêu cầu `PROCESSING` quá 2 phút, có giới hạn tốc độ để không vượt quota.
- **Frontend** hiển thị "đang xác minh", nhận kết quả bằng polling backend của mình hoặc server-sent events.
- Mã lạ thành `NEEDS_REVIEW` cho người duyệt tay.
- **Metric**: thời gian từ nộp tới kết quả; tỉ lệ webhook bị mất (kết quả tới từ job thay vì webhook).
::::

## Ghi nhớ

- [ ] Vì sao xét bảo mật trước, độ phức tạp sau cùng.
- [ ] Khi nào gọi đồng bộ, webhook, polling hay queue; vì sao dùng cả webhook lẫn polling.
- [ ] Năm bước nhận webhook an toàn; vì sao kiểm chữ ký trên body thô.
- [ ] Xử lý webhook trùng, đồng thời và sai thứ tự.
- [ ] Anti-corruption layer giữ gì ra khỏi code nghiệp vụ; vì sao mã lạ thành `Unknown`.
- [ ] Lưu cả "mình đã trả lời gì" cho mỗi webhook.

Đọc thêm cho thời AI: [Gọi LLM từ backend: timeout, retry, streaming và fallback](/posts/goi-llm-tu-backend), cùng cách bọc áp cho lời gọi LLM.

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
