---
title: "Tích hợp bên thứ ba: chọn nhà cung cấp, đồng bộ hay bất đồng bộ, webhook và lớp chống ăn mòn"
description: "Khuôn chung khi tích hợp cổng thanh toán, SMS, eKYC hay vận chuyển: thứ tự đánh giá yêu cầu, tiêu chí chọn nhà cung cấp, chọn kiểu tích hợp, nhận webhook an toàn, bọc nhà cung cấp sau interface của mình, log và test."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [third-party-integration, webhook, anti-corruption-layer, vendor-selection, signature-verification]
---

> Cụm bài **Tích hợp bên thứ ba**: **1. Chọn nhà cung cấp, webhook và lớp chống ăn mòn** · [2. Timeout, retry, circuit breaker và bulkhead](/posts/timeout-retry-va-circuit-breaker)

Hệ thống nào rồi cũng phải gọi ra ngoài: cổng thanh toán, nhà mạng gửi SMS OTP, dịch vụ eKYC, hãng vận chuyển, hoá đơn điện tử. Mỗi tích hợp là một phụ thuộc mình không kiểm soát: nó chậm khi mình cần nhanh, trả lỗi khó hiểu, gọi lại webhook ba lần, đổi phiên bản API, và đôi khi chết hẳn trong giờ cao điểm. Khoá học dùng cổng thanh toán VNPay QR làm ví dụ xuyên suốt, và phần cụ thể đó đã có trong [bài tích hợp cổng thanh toán](/posts/tich-hop-cong-thanh-toan-vnpay) cùng [bài IPN tới muộn và đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat). Bài này rút ra **khuôn chung** áp dụng cho mọi bên thứ ba: đánh giá yêu cầu theo thứ tự nào, chọn nhà cung cấp, chọn kiểu tích hợp, nhận webhook an toàn, bọc nhà cung cấp sau interface của mình, log và test. Các kỹ thuật để một bên thứ ba chậm hoặc chết không kéo sập hệ thống (timeout, retry, circuit breaker, bulkhead) nằm ở [phần 2](/posts/timeout-retry-va-circuit-breaker).

Code Java kiểm chữ ký webhook trong bài đã chạy thử với JDK 21; interface và cấu hình Spring là phác thảo, chưa chạy.

## 1. Phân tích yêu cầu: đánh giá theo thứ tự nào

Khoá học đề xuất thứ tự: **bảo mật**, rồi **độ tin cậy**, rồi **hiệu năng** (throughput, latency), rồi **độ phức tạp**. Lý do của thứ tự này là chi phí sửa sai: lỗ hổng bảo mật trong tích hợp tài chính có thể mất tiền thật và không lấy lại được; thiếu độ tin cậy làm sai trạng thái đơn hàng, phải đối soát thủ công; hiệu năng kém thì còn bù được bằng cache, queue hay thêm máy; còn độ phức tạp là cái giá trả dần bằng thời gian kỹ sư.

Với bài toán của khoá học (một sản phẩm cần thu tiền online tự động), yêu cầu được viết thành: thanh toán tự động, bảo mật cao, phí thấp, hỗ trợ nhiều phương thức, cộng các yếu tố mềm như độ ổn định, hỗ trợ kỹ thuật, khuyến mãi, giao diện, tốc độ tích hợp và trang quản lý. Lời giải là tích hợp một cổng thanh toán thay vì tự làm việc với từng ngân hàng.

### 1.1. Chọn nhà cung cấp

Khoá học nói rõ không quảng cáo cho bên nào: mỗi bên có ưu nhược điểm, lựa chọn phụ thuộc yêu cầu cụ thể. Bảng tiêu chí mình dùng khi so sánh:

| Tiêu chí | Câu hỏi cụ thể |
| --- | --- |
| Bảo mật, tuân thủ | Có chứng nhận PCI DSS phiên bản hiện hành không, mức nào? Ký request bằng gì? Có IP cố định cho callback không? |
| Phí | Phí theo giao dịch (phần trăm + phí cố định), phí cài đặt, phí duy trì, phí hoàn tiền |
| Độ tin cậy | SLA uptime, lịch bảo trì, lịch sử sự cố, có API truy vấn trạng thái không, callback retry thế nào |
| Tiền về | Settlement T+1 hay T+n, đối soát bằng file hay API |
| Tích hợp | Tài liệu, sandbox, SDK, phiên bản API, thời gian để chạy được luồng đầu tiên |
| Vận hành | Hỗ trợ kỹ thuật, trang quản lý, hoàn tiền một phần, báo cáo |
| Thoát | Đổi nhà cung cấp tốn bao nhiêu: token thẻ có mang đi được không, hợp đồng có ràng buộc không |

Slide liệt kê mức tuân thủ và biểu phí QR nội địa của năm cổng phổ biến tại thời điểm làm slide (phí khoảng 1,1% cộng một khoản cố định vài nghìn đồng mỗi giao dịch, có bên thu thêm phí cài đặt và phí duy trì hằng tháng). Những con số này thay đổi theo hợp đồng và thời điểm, nên dùng bảng như một khuôn để tự điền, không như dữ liệu tham khảo.

:::pitfall[PCI DSS 3.2.1 đã hết hiệu lực, và phí trên slide là ảnh chụp một thời điểm]{level=mid}
Bảng tuân thủ trên slide ghi phần lớn nhà cung cấp đạt PCI DSS 3.2.1. Phiên bản này đã bị hội đồng PCI SSC cho nghỉ hưu từ 31/03/2024; phiên bản hiện hành là 4.0.1, với các yêu cầu "future-dated" bắt buộc từ 31/03/2025 (ví dụ MFA cho mọi truy cập vào môi trường dữ liệu thẻ, kiểm soát script trên trang thanh toán). Khi đánh giá nhà cung cấp, xin **Attestation of Compliance** còn hiệu lực thay vì tin một dòng trên website. Tương tự, biểu phí là thứ đàm phán được và đổi theo thời gian; quyết định chọn bên nào nên ghi lại trong một ADR cùng ngày lấy số liệu.
:::

:::tradeoff[Một nhà cung cấp hay nhiều nhà cung cấp]{level=senior}
**Một nhà cung cấp**: tích hợp một lần, đối soát một nguồn, dễ đàm phán phí theo sản lượng; nhưng khi họ sự cố thì mình mất doanh thu, và khó đổi. **Nhiều nhà cung cấp** (ví dụ hai cổng thanh toán, hai nhà mạng SMS): failover khi một bên chết, định tuyến theo phí hoặc tỉ lệ thành công; đổi lại phải có lớp trừu tượng chung, đối soát nhiều nguồn, và test gấp đôi. Với SMS OTP, nhiều nhà cung cấp gần như bắt buộc vì tỉ lệ gửi thành công dao động theo nhà mạng và theo giờ. Với cổng thanh toán, bắt đầu với một bên nhưng đặt nó sau một interface của mình (mục 4) để thêm bên thứ hai sau này không phải viết lại luồng đặt hàng.
:::

## 2. Đồng bộ hay bất đồng bộ

Luồng QR của khoá học gồm cả hai kiểu: backend gọi đồng bộ để tạo URL thanh toán (bước 4), còn kết quả về **bất đồng bộ** qua IPN server-to-server (bước 9.1) và qua trình duyệt quay về (bước 9.2). Đó là khuôn chung của mọi tác vụ mà bên thứ ba không làm xong ngay: thanh toán, eKYC, xuất hoá đơn, giao hàng.

```mermaid
flowchart LR
    A[Backend của mình] -->|1. Gọi đồng bộ tạo yêu cầu| B[Bên thứ ba]
    B -->|2. Webhook khi xong| A
    A -->|3. Hỏi trạng thái khi webhook trễ| B
    J[Job định kỳ] -->|4. Quét yêu cầu treo| A
```

| Kiểu | Khi nào dùng | Cái giá |
| --- | --- | --- |
| Gọi đồng bộ, chờ kết quả | Tác vụ nhanh (dưới 1–2 giây), cần kết quả ngay: tra cứu tỉ giá, kiểm tra địa chỉ | Latency và lỗi của họ thành latency và lỗi của mình |
| Gọi đồng bộ để tạo, nhận kết quả qua webhook | Tác vụ lâu hoặc phụ thuộc người dùng: thanh toán, eKYC | Phải lộ một endpoint công khai, xử lý trùng, sai thứ tự, mất webhook |
| Gọi đồng bộ để tạo, polling trạng thái | Bên thứ ba không có webhook, hoặc mình không mở được endpoint | Tốn request, độ trễ phụ thuộc chu kỳ poll, dễ bị rate limit |
| Đưa lời gọi vào queue của mình, worker gọi ra ngoài | Người dùng không cần chờ: gửi email, SMS thông báo, đẩy đơn sang hãng vận chuyển | Thêm broker, thêm trạng thái trung gian, phải có dead letter |

:::tradeoff[Tin webhook, polling hay cả hai]{level=senior}
Webhook cho độ trễ thấp và không tốn request, nhưng có thể không bao giờ tới (endpoint của mình chết lúc họ gọi và họ hết số lần retry, cấu hình URL sai, firewall). Polling chắc chắn hơn nhưng chậm và tốn quota. Thiết kế bền vững dùng **cả hai** đi qua cùng một hàm cập nhật idempotent: webhook là đường chính, khi người dùng quay lại hoặc khi yêu cầu quá hạn mà chưa có kết quả thì chủ động hỏi trạng thái, và một job định kỳ quét các yêu cầu treo. Đây đúng là phần "cải thiện" cuối slide khoá học: IPN có thể mất, nên bước 9.2.3 chủ động hỏi cổng, và nếu cả hai đường đều mất thì backend định kỳ quét. Cuối cùng là đối soát hằng ngày bằng file của nhà cung cấp, như trong [bài đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat).
:::

Kiểu cuối trong bảng (queue rồi worker gọi ra ngoài) giúp tách latency của bên thứ ba khỏi request của người dùng và làm phẳng đỉnh tải; lý do và cách chọn broker có ở [bài message broker](/posts/message-broker-va-cach-chon).

## 3. Nhận webhook an toàn

Webhook là endpoint công khai mà ai trên Internet cũng gọi được. Danh sách kiểm tra, theo đúng thứ tự xử lý:

1. **Kiểm chữ ký trên body thô.** Bên gửi ký bằng HMAC với secret riêng cho mình (hoặc chữ ký số, khi đó kiểm bằng khoá công khai của họ). Slide gọi đây là cơ chế giải quyết cùng lúc toàn vẹn và xác thực nguồn gốc; khác biệt HMAC và chữ ký số có ở [bài encoding, hash và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so).
2. **Chống phát lại**: chữ ký đúng không có nghĩa là lần đầu. Bên gửi kèm timestamp trong phần được ký; từ chối nếu lệch quá 5 phút. Kèm theo, dedupe theo event id.
3. **Lọc IP nguồn** theo danh sách nhà cung cấp công bố (slide khoá học có nhắc) như một lớp phụ, không thay chữ ký.
4. **Lưu nguyên văn, trả lời nhanh**: ghi event vào DB (hoặc outbox) rồi trả 2xx, xử lý nặng chạy sau. Bên gửi có timeout ngắn; xử lý lâu là bị gửi lại.
5. **Trả đúng mã** theo tài liệu của họ, vì mã phản hồi quyết định họ có retry hay không (theo slide khoá học: thành công trả `00`, không tìm thấy đơn trả `01`, và ít nhất phải có try/catch để lỗi không thành stack trace).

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

Cũng cần biết bên gửi retry thế nào. Cổng VNPay gửi lại IPN khi merchant trả mã `01`, `04`, `97`, `99` hoặc không trả lời kịp, tối đa 10 lần trong khoảng 5 phút (theo slide khoá học; đối chiếu tài liệu hiện hành). Hệ quả là handler sẽ nhận trùng: lần lượt (một request trước, một request sau) hoặc **đồng thời** (hai request cùng lúc), nên phải idempotent và an toàn khi chạy song song; cách làm bằng `UPDATE ... WHERE status = 'PENDING'` và unique constraint có ở [bài idempotency phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan).

:::pitfall[Kiểm chữ ký trên JSON đã parse lại thay vì body thô]{level=senior}
Controller nhận `@RequestBody WebhookEvent event`, rồi `objectMapper.writeValueAsString(event)` để tính HMAC. Chuỗi serialize lại gần như chắc chắn khác byte gốc: thứ tự field, khoảng trắng, cách viết số, ký tự Unicode được escape hay không. Kết quả là chữ ký "thỉnh thoảng sai" và ai đó tắt kiểm tra cho chạy được. Luôn nhận body thô (`@RequestBody byte[] raw` hoặc `String`), kiểm chữ ký trên đúng các byte đó, rồi mới parse. Với cổng kiểu VNPay ký trên query string, lỗi tương tự là encode lại tham số khác cách cổng encode.
:::

:::pitfall[Webhook tới trùng, tới muộn và tới sai thứ tự]{level=mid}
Bên gửi giao webhook theo at-least-once: cùng event có thể tới nhiều lần, và `payment.refunded` có thể tới trước `payment.succeeded` khi lần gửi đầu của event kia thất bại và được retry sau. Xử lý theo thứ tự tới là ghi đè trạng thái mới bằng trạng thái cũ. Cách làm: dedupe theo event id; chuyển trạng thái qua state machine chỉ cho phép đi tiến (UPDATE có điều kiện trên trạng thái hiện tại); và khi nghi ngờ, coi webhook chỉ là tín hiệu "có thay đổi" rồi gọi API của họ để lấy trạng thái mới nhất.
:::

## 4. Lớp chống ăn mòn: đừng để model của họ lan vào hệ thống

Lỗi thiết kế hay gặp là để DTO và mã trạng thái của nhà cung cấp chảy thẳng vào code nghiệp vụ: `if (resp.getVnpResponseCode().equals("00"))` nằm rải rác trong service đặt hàng. Đến khi đổi hoặc thêm nhà cung cấp, phải sửa khắp nơi. Đặt mỗi bên thứ ba sau một **anti-corruption layer**: một interface do mình định nghĩa bằng ngôn ngữ nghiệp vụ của mình, và một adapter cho từng nhà cung cấp lo ký, gọi, ánh xạ mã lỗi.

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

Adapter là nơi duy nhất biết `vnp_ResponseCode`, đơn vị tiền nhân 100, cách encode khi ký. Đây là [pattern Adapter](/posts/adapter-va-factory-pattern) áp vào ranh giới hệ thống. Thêm vài việc ở lớp này:

- **Ghim phiên bản API và thư viện** (slide khoá học có nhắc): dùng phiên bản mới nhất được hỗ trợ khi bắt đầu, sau đó nâng có kiểm soát; bật quét lỗ hổng phụ thuộc (Dependabot, OWASP Dependency-Check) vì SDK của nhà cung cấp kéo theo cả cây thư viện.
- **Secret riêng cho từng môi trường và từng nhà cung cấp**, nằm trong secret manager, xoay được.
- **Ánh xạ mã lạ thành `Unknown` và báo động**, không mặc định thành công hay thất bại.

## 5. Log và tracing cho từng bước

Slide khoá học dặn đặt log ở đầu vào và đầu ra của từng bước trong luồng, cả nhánh thành công, thất bại và exception, và xem cả log của Nginx ở bước trình duyệt quay về. Lý do: khi khách báo "trả tiền rồi mà đơn vẫn chờ", người trực cần trả lời trong vài phút câu hỏi request đã đi tới bước nào. Thực hành cụ thể:

- Mỗi lời gọi ra ngoài và mỗi webhook nhận vào ghi một dòng có cấu trúc: nhà cung cấp, thao tác, mã tham chiếu của mình, mã giao dịch của họ, HTTP status, mã nghiệp vụ, thời gian, số lần thử, trace id.
- Lưu nguyên văn request và response quan trọng (đã che dữ liệu nhạy cảm) vào bảng riêng để đối soát và tranh chấp; log tập trung có thời gian lưu ngắn.
- Metric theo từng nhà cung cấp: latency p50/p99, tỉ lệ lỗi theo mã, trạng thái circuit breaker, số webhook bị từ chối chữ ký. Cảnh báo khi p99 tiến gần timeout của họ hoặc tỉ lệ lỗi tăng.
- Truyền trace id qua lời gọi ra ngoài (header `traceparent`) nếu họ hỗ trợ; tối thiểu là gửi mã tham chiếu của mình để tra chéo. Cách dựng tracing có ở [bài distributed tracing](/posts/distributed-tracing-opentelemetry).

:::til[Ghi lại "mình đã trả lời gì" quan trọng ngang "họ đã gửi gì"]{level=mid}
Khi tranh chấp với nhà cung cấp ("cổng nói đã gửi IPN, mình nói chưa nhận"), log phía nhận thường chỉ có request tới. Nhưng câu hỏi thật là mình đã trả mã gì và sau bao lâu: trả `99` hay timeout thì họ retry, trả `00` thì họ dừng. Lưu thêm mã phản hồi và thời gian xử lý cạnh bản ghi callback giúp trả lời ngay, và giúp phát hiện lỗi tinh vi như handler trả `00` trước khi transaction commit.
:::

## 6. Test tích hợp

- **Sandbox** của nhà cung cấp cho luồng đầu cuối và các kịch bản họ mô phỏng được (thành công, khách huỷ, sai OTP). Chi tiết test sandbox thanh toán có ở [bài đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat).
- **Server giả lập** (WireMock, MockWebServer, hoặc `HttpServer` của JDK như trong [phần 2](/posts/timeout-retry-va-circuit-breaker)) trong CI để test những gì sandbox không làm được: trả chậm hơn timeout, trả 503 rồi 200, trả mã lạ, đóng kết nối giữa chừng, webhook trùng và sai thứ tự.
- **Test chữ ký bằng vector cố định**: payload, secret và chữ ký mẫu lấy từ tài liệu của họ, để đổi thư viện hay encode không làm vỡ âm thầm.
- **Contract test** cho adapter: response mẫu thật (đã che) được lưu lại, adapter phải ánh xạ đúng; khi họ đổi API, test đỏ trước production.

## Bài tập

### Bài 1: Thiết kế tích hợp eKYC

Dịch vụ eKYC nhận ảnh CCCD và ảnh chân dung, trả kết quả sau 5–60 giây qua webhook, không có API hỏi trạng thái theo lô nhưng có API hỏi theo từng yêu cầu. Thiết kế luồng.

**Lời giải**: Bảng `kyc_request(id, user_id, provider_ref, status, created_at, updated_at)` với trạng thái `SUBMITTED → PROCESSING → APPROVED | REJECTED | NEEDS_REVIEW`. Người dùng upload; backend lưu ảnh (mã hoá, xem [phần lưu dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)), tạo bản ghi, đưa lệnh gọi vào queue; worker gọi nhà cung cấp với idempotency key là `kyc_request.id`, timeout và retry có jitter, lưu `provider_ref`. Webhook: kiểm chữ ký trên body thô và timestamp, lưu nguyên văn, chuyển trạng thái có điều kiện (chỉ đi tiến), trả 2xx ngay. Job mỗi phút hỏi trạng thái các yêu cầu `PROCESSING` quá 2 phút, có giới hạn tốc độ để không vượt quota. Frontend hiển thị "đang xác minh" và nhận kết quả qua polling backend của mình hoặc server-sent events. Mã lạ thành `NEEDS_REVIEW` cho người duyệt tay. Metric: thời gian từ nộp tới kết quả, tỉ lệ webhook bị mất (kết quả tới từ job thay vì webhook).

## Câu hỏi phỏng vấn

### Junior

:::interview[Webhook là gì và khác polling thế nào?]{level=junior}
Webhook là bên thứ ba chủ động gọi một endpoint của mình khi có sự kiện; polling là mình định kỳ hỏi họ. Webhook nhanh và tiết kiệm request nhưng có thể mất, trùng, sai thứ tự và cần endpoint công khai được bảo vệ bằng chữ ký. Polling chắc chắn hơn nhưng chậm và tốn quota. Hệ thống tốt dùng webhook làm đường chính và polling làm lưới an toàn.
:::

:::interview[Vì sao handler webhook hay IPN phải idempotent?]{level=junior}
Bên gửi giao theo at-least-once: họ gửi lại khi không nhận được phản hồi hợp lệ trong thời gian chờ (cổng kiểu VNPay gửi lại tối đa khoảng 10 lần trong 5 phút), nên cùng một sự kiện có thể tới nhiều lần, kể cả hai lần cùng lúc. Handler không idempotent sẽ cộng tiền hai lần, trừ kho hai lần. Dedupe theo event id và chuyển trạng thái bằng UPDATE có điều kiện để lần thứ hai không làm gì.
:::

### Mid

:::interview[Bảo vệ endpoint webhook thế nào?]{level=mid}
Kiểm chữ ký HMAC (hoặc chữ ký số) trên body thô bằng so sánh thời gian hằng; kiểm timestamp trong phần được ký để chống phát lại; dedupe theo event id; lọc IP nguồn như lớp phụ; lưu nguyên văn rồi trả 2xx nhanh, xử lý sau; chuyển trạng thái qua state machine chỉ đi tiến để chịu được trùng và sai thứ tự; trả đúng mã phản hồi theo tài liệu vì nó quyết định họ có retry không.
:::

:::interview[Vì sao nên bọc nhà cung cấp sau một interface của mình?]{level=mid}
Để mã trạng thái, DTO, đơn vị tiền và cách ký của nhà cung cấp không lan vào code nghiệp vụ (anti-corruption layer). Đổi hoặc thêm nhà cung cấp chỉ cần thêm adapter; test nghiệp vụ dùng fake của interface; mã lạ được ánh xạ thành trạng thái `Unknown` có báo động thay vì bị hiểu nhầm là thành công.
:::

:::interview[Webhook `refunded` tới trước `succeeded`. Bạn xử lý thế nào?]{level=mid}
Không áp theo thứ tự tới. Trạng thái đi qua state machine chỉ cho phép chuyển tiến (UPDATE có điều kiện trên trạng thái hiện tại), event cũ tới sau bị bỏ qua thay vì ghi đè. Khi event không khớp trạng thái hiện tại, coi nó là tín hiệu và gọi API của nhà cung cấp lấy trạng thái mới nhất, rồi áp qua cùng hàm cập nhật. Lưu nguyên văn mọi event để điều tra.
:::

### Senior

:::interview[Bạn chọn giữa hai cổng thanh toán thế nào, và làm sao để sau này đổi được?]{level=senior}
Đánh giá theo thứ tự bảo mật, độ tin cậy, hiệu năng, độ phức tạp, cộng chi phí: chứng nhận PCI DSS hiện hành (xin AOC), cách ký và bảo vệ callback, SLA và lịch sử sự cố, có API truy vấn và file đối soát không, thời gian settlement, phí tổng (theo giao dịch, cố định, hoàn tiền), chất lượng sandbox và hỗ trợ. Ghi quyết định vào ADR kèm ngày lấy số liệu. Để đổi được: interface `PaymentGateway` của mình, adapter riêng, bảng payment attempt độc lập với nhà cung cấp, không lưu dữ liệu thẻ (dùng redirect hoặc field nhúng), và contract test cho mỗi adapter.
:::

:::interview[Tích hợp eKYC trả kết quả sau 5–60 giây. Đồng bộ hay bất đồng bộ?]{level=senior}
Bất đồng bộ: giữ request người dùng 60 giây là giữ thread, dễ timeout ở load balancer và không chịu được retry. Gọi tạo yêu cầu (qua queue và worker, idempotency key là id yêu cầu), nhận kết quả qua webhook có kiểm chữ ký, kèm job hỏi trạng thái cho yêu cầu treo quá hạn. Frontend thấy trạng thái "đang xác minh" và hỏi backend của mình (polling hoặc server-sent events), không hỏi thẳng nhà cung cấp.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| third-party provider | /ˌθɝːd ˈpɑːr.t̬i prəˈvaɪ.dɚ/ | nhà cung cấp bên thứ ba | "Every third-party provider sits behind our own interface." |
| webhook | /ˈweb.hʊk/ | lời gọi ngược khi có sự kiện | "We verify the webhook signature on the raw body." |
| replay attack | /ˈriː.pleɪ əˈtæk/ | tấn công phát lại | "A signed timestamp protects the webhook against replay attacks." |
| anti-corruption layer | /ˌæn.t̬i kəˈrʌp.ʃən ˈleɪ.ɚ/ | lớp chống ăn mòn | "The anti-corruption layer keeps the provider's status codes out of our domain." |
| reconciliation | /ˌrek.ən.sɪl.iˈeɪ.ʃən/ | đối soát | "Daily reconciliation catches whatever the webhooks missed." |
| idempotency key | /ˌaɪ.dəmˈpoʊ.tən.si kiː/ | khoá idempotent | "We resend the payment with the same idempotency key." |
| polling | /ˈpoʊ.lɪŋ/ | hỏi định kỳ | "Polling is our safety net when a webhook never arrives." |
| settlement | /ˈset̬.əl.mənt/ | tiền về tài khoản merchant | "Settlement lands the next business day, minus fees." |
| attestation of compliance | /ˌæt.esˈteɪ.ʃən əv kəmˈplaɪ.əns/ | văn bản xác nhận tuân thủ | "Ask the provider for a current PCI DSS attestation of compliance." |
| raw body | /rɑː ˈbɑː.di/ | body thô chưa parse | "Verify the signature on the raw body before parsing it." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
