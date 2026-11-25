---
title: "Tích hợp cổng thanh toán kiểu VNPay: redirect, chữ ký và IPN"
description: "Trọn luồng thanh toán redirect từ bước 1 đến 9.2.3: các bên và mức tin cậy, payment attempt và state machine, ký URL bằng HMAC-SHA512 và lỗi checksum hay gặp, handler IPN idempotent với mã phản hồi, return URL và bảo mật."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [payment-gateway, vnpay, payment-ipn, hmac-signature, state-machine]
---

> Cụm bài **Tích hợp cổng thanh toán**: **1. Redirect, chữ ký và IPN** · [2. IPN tới muộn, đối soát và failure mode](/posts/thanh-toan-ipn-muon-va-doi-soat)

Phần lớn bug thanh toán nằm **xung quanh** lời gọi API: khách đóng tab giữa chừng, cổng gọi callback ba lần, số tiền lệch 100 lần vì quên đơn vị. Bài này đi trọn luồng redirect kiểu VNPay (Momo, ZaloPay, OnePay, Stripe Checkout cùng khuôn), bước 1 tới 9.2.3. [Phần 2](/posts/thanh-toan-ipn-muon-va-doi-soat) lo vận hành: IPN tới muộn, đối soát, sandbox và failure mode.

:::summary
- **IPN** (cổng gọi thẳng server, có chữ ký) là nguồn sự thật; **return URL** chỉ để hiển thị.
- Mỗi **lần thử thanh toán** là một dòng `payment` với `txn_ref` riêng; tối đa một `PENDING` mỗi booking.
- Ký URL: sắp tham số theo tên, nối `ten=giatri_da_encode` bằng `&`, HMAC-SHA512 với hash secret.
- Số tiền do backend tính; `vnp_Amount` = VND × 100.
- Handler IPN: lưu nguyên văn → chữ ký → đơn → số tiền → trạng thái → cập nhật; `00` khi đã ghi, `99` để cổng gửi lại.
- `UPDATE ... WHERE status IN (...)` làm handler idempotent; việc chậm (xuất vé, email) đi qua outbox.
- Bẫy số 1: "invalid checksum" thường do **chuỗi đem ký** khác cổng (dấu cách thành `+` hay `%20`), không phải sai khoá.

**Hình dung:** return URL là khách tự kể "tôi trả rồi", IPN là sao kê ngân hàng có đóng dấu. Chỉ ghi sổ theo sao kê.
:::

::::sheet
### IPN và return URL
Sau khi khách trả tiền có hai đường song song, **không có thứ tự**. **IPN** (cổng gọi thẳng server mình, có chữ ký) là nguồn sự thật; **return URL** chỉ để hiển thị.

```mermaid
flowchart TD
  A["Backend tính tiền, ký URL"] --> B["Khách trả trên trang cổng"]
  B --> C["IPN: cổng gọi backend"]
  B --> D["Return URL: trình duyệt về"]
  C --> E["Cập nhật DB"]
  D --> F["Frontend hỏi trạng thái"]
  E -.-> F
```

### Booking và lần thử thanh toán
Một booking có nhiều **lần thử thanh toán**, mỗi lần là một dòng `payment` với `txn_ref` riêng. **Partial unique index** giữ tối đa một lần thử `PENDING`.

```sql
CREATE UNIQUE INDEX payment_one_pending_idx
  ON payment (booking_id)
  WHERE status = 'PENDING';
-- EXPIRED → SUCCEEDED: IPN tới muộn,
-- tiền thật đã trừ thì vẫn ghi nhận
```

### Ký URL thanh toán
**HMAC-SHA512** tính bằng hash secret chỉ mình và cổng biết; ai sửa số tiền trên URL thì chữ ký sai. Số tiền lấy từ DB, không từ request.

- Sắp tham số theo tên, bỏ tham số rỗng
- Nối `ten=giatri_da_encode` bằng `&`, rồi HMAC
- `vnp_Amount` = VND × 100: 6.820.000đ gửi `682000000`
- So chữ ký bằng `MessageDigest.isEqual`

### Handler IPN
Kiểm theo thứ tự cố định, chuyển trạng thái trong một transaction, rồi trả **RspCode** để cổng biết có gửi lại không.

| Bước kiểm | Mã nếu sai |
| --- | --- |
| Chữ ký | `97` |
| Đơn theo `vnp_TxnRef` | `01` |
| Số tiền | `04` |
| Đã chốt rồi / ghi xong | `02` / `00` |

### Idempotent và nhanh
Cổng gửi lại IPN khi lỗi hoặc trả lời chậm. `UPDATE ... WHERE status IN (...)` làm handler **idempotent**; việc chậm đi qua **outbox**.

- Lưu nguyên văn callback ở transaction riêng
- Thất bại cũng ghi lại và trả `00`
- Lỗi hệ thống trả `99` để cổng gửi lại
- Xuất vé, email: worker đọc outbox sau commit

### Ghi nhớ
- "Đã thanh toán" (ngày T) khác "tiền đã về" (T+1).
- Thành công khi cả `ResponseCode` và `TransactionStatus` bằng `00`.
- URL hết hạn 15 phút thì ghế giữ 20 phút.
- Redirect sang trang cổng thu nhỏ phạm vi PCI DSS.
### Điểm phỏng vấn
- IPN khác return URL thế nào? → IPN có chữ ký, là nguồn sự thật.
- Vì sao tách bảng `payment`? → Một booking nhiều lần thử, mỗi lần mã riêng.
- Gửi email trong handler IPN? → Không; ghi outbox, worker gửi sau commit.
### Lỗi thường gặp
- Chốt trạng thái theo `vnp_ResponseCode=00` trên return URL.
- "Invalid checksum" vì dấu cách thành `+` thay vì `%20`.
- Quên nhân 100: khách chỉ bị trừ 68.200đ cho vé 6,8 triệu.
::::

Tham số `vnp_*` theo tài liệu VNPay 2.1.0; luôn đối chiếu tài liệu hiện hành cổng cấp.

## 1. Các bên và luồng từ 1 đến 9.2.3

**Ý chính:** backend chỉ tin số tiền nó tự tính (bước 2–4) và IPN có chữ ký (bước 9.1); mọi thứ qua trình duyệt đều sửa được hoặc có thể không tới.

```mermaid
sequenceDiagram
    actor U as Khách
    participant FE as Frontend
    participant BE as Backend
    participant DB as Database
    participant PF as Trang cổng (PGW FE)
    participant PB as Backend cổng (PGW BE)
    participant BK as Ngân hàng
    U->>FE: 1. Đặt vé
    FE->>BE: 2. Checkout
    BE->>DB: 3. Lưu booking PENDING_PAYMENT và payment PENDING
    BE-->>FE: 4. URL thanh toán đã ký
    FE->>PF: 5. Redirect sang trang cổng
    U->>PF: 6. Nhập thông tin thẻ/ví
    PF->>BK: 7. Xác thực (OTP)
    BK-->>PB: 8. Kết quả trừ tiền
    PB->>BE: 9.1.1 IPN server-to-server
    BE->>DB: 9.1.2 Xác minh, cập nhật trạng thái
    BE-->>PB: mã phản hồi
    PB-->>PF: 9.2.1 Kết quả
    PF->>FE: 9.2.2 Redirect về return URL
    FE->>BE: 9.2.3 Hỏi trạng thái booking
    BE-->>FE: trạng thái trong DB
```

| Bước | Ai làm | Tin được tới đâu |
| --- | --- | --- |
| 2–4 | Backend tính tiền, tạo bản ghi, ký URL | Số tiền không lấy từ client |
| 5–8 | Khách và cổng | Khách có thể bỏ ngang bất kỳ đâu |
| 9.1 | Cổng gọi thẳng backend (IPN) | **Nguồn sự thật**, có chữ ký, gửi lại khi không nhận phản hồi hợp lệ |
| 9.2 | Trình duyệt về return URL | Chỉ hiển thị; sửa được, có thể không tới |

9.1 và 9.2 chạy song song, **không có thứ tự**: ở 9.2.3 frontend hỏi backend và chấp nhận "đang xử lý".

:::pitfall[Cập nhật trạng thái thanh toán theo tham số của return URL]{level=mid}
Khách sửa được `vnp_ResponseCode=00`, hoặc đóng tab nên request không tới: vừa gian lận, vừa sót đơn đã trả. Trạng thái do IPN và job truy vấn cập nhật.
:::

**"Đã thanh toán" khác "tiền đã về":** IPN thành công ngày T, cổng quyết toán (settlement) ngày T+1; sổ cái và báo cáo doanh thu phải tách hai sự kiện.

```mermaid
flowchart LR
    K[Tài khoản khách] -->|"Ngày T: chuyển tiền"| G[Tài khoản cổng tại ngân hàng khách]
    G -->|báo kết quả| P[Cổng thanh toán]
    P -->|IPN| M[Backend merchant]
    P -->|"Ngày T+1: quyết toán trừ phí"| A[Tài khoản ngân hàng merchant]
```

::::deep[Bối cảnh, bài nên đọc trước và luồng tiền]
- Nên đọc trước: [Idempotency phần 2](/posts/idempotency-kafka-va-ipn-thanh-toan) (handler IPN tối giản) và [bài encoding, hash và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so) (cơ sở HMAC). Ví dụ là booking của [cụm bài thiết kế database đặt vé](/posts/thiet-ke-database-dat-ve-may-bay), áp dụng y nguyên cho đơn hàng.
- Chọn cổng nào (thứ tự bảo mật, độ tin cậy, hiệu năng, độ phức tạp; tiêu chí, phí, PCI DSS hiện hành) và timeout, retry, circuit breaker, webhook ở cụm [Tích hợp bên thứ ba](/posts/tich-hop-api-ben-thu-ba).
- Ước lượng và chia việc cho chính tính năng này (vertical slice, spike, báo "4–6 tuần, 80% xong trước tuần 5") là ví dụ mẫu của [bài ước lượng và chia việc](/posts/uoc-luong-va-chia-viec).
- Spec có thể đổi; tài liệu hiện hành do cổng cấp khi đăng ký merchant. Code ký URL đã chạy thử với JDK 21, SQL trên PostgreSQL 16.
- Có bảy bên tham gia. Return URL có thể tới trước IPN vài giây, nên không suy ra kết quả từ tham số URL.
- Dù có kiểm chữ ký return URL, kẻ gian vẫn phát lại được URL thành công của đơn khác nếu không kiểm mã đơn và số tiền. Return URL chỉ đưa khách về trang kết quả và kích hoạt frontend hỏi backend.
- Ngày T: tiền từ tài khoản khách vào tài khoản của cổng tại ngân hàng của khách; cổng báo kết quả (IPN). Ngày T+1: cổng chuyển tiền thật, đã trừ phí, sang tài khoản ngân hàng merchant. Giữa hai ngân hàng và cổng có đối soát hai phía ([phần 2](/posts/thanh-toan-ipn-muon-va-doi-soat)).
::::

## 2. Mô hình dữ liệu: booking và payment attempt

**Ý chính:** đừng gắn `payment_status` vào booking; mỗi **lần thử thanh toán** là một dòng `payment` với mã riêng.

```sql
CREATE TABLE payment (
  payment_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id     bigint      NOT NULL REFERENCES booking,
  txn_ref        text        NOT NULL UNIQUE,          -- vnp_TxnRef: một mã cho mỗi lần thử
  gateway        text        NOT NULL DEFAULT 'VNPAY',
  amount         bigint      NOT NULL CHECK (amount > 0),   -- VND, chưa nhân 100
  status         text        NOT NULL DEFAULT 'PENDING'
                 CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'REFUND_PENDING', 'REFUNDED')),
  pay_url        text        NOT NULL,
  expires_at     timestamptz NOT NULL,                 -- khớp vnp_ExpireDate
  gateway_txn_no text,                                 -- vnp_TransactionNo
  response_code  text,
  bank_code      text,
  paid_at        timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gateway, gateway_txn_no)
);
-- Tối đa một lần thử đang mở cho mỗi booking
CREATE UNIQUE INDEX payment_one_pending_idx ON payment (booking_id) WHERE status = 'PENDING';
CREATE INDEX payment_pending_expiry_idx ON payment (expires_at) WHERE status = 'PENDING';

-- Lưu nguyên văn mọi callback trước khi xử lý: để debug và để đối soát
CREATE TABLE gateway_callback (
  callback_id  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gateway      text        NOT NULL,
  channel      text        NOT NULL CHECK (channel IN ('IPN', 'RETURN', 'QUERY')),
  txn_ref      text,
  payload      jsonb       NOT NULL,
  signature_ok boolean     NOT NULL,
  reply_code   text,
  received_at  timestamptz NOT NULL DEFAULT now()
);
```

Hai state machine chạy cạnh nhau. Booking:

```mermaid
stateDiagram-v2
    [*] --> PENDING_PAYMENT
    PENDING_PAYMENT --> PAID: payment SUCCEEDED
    PENDING_PAYMENT --> EXPIRED: hết hạn, không còn payment đang mở
    PENDING_PAYMENT --> CANCELLED: khách huỷ
    PAID --> TICKETED: xuất vé
    TICKETED --> CANCELLED: huỷ và hoàn tiền
```

Payment (một lần thử):

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> SUCCEEDED: IPN hoặc truy vấn báo thành công
    PENDING --> FAILED: IPN hoặc truy vấn báo thất bại
    PENDING --> EXPIRED: quá hạn, truy vấn xác nhận chưa trả
    EXPIRED --> SUCCEEDED: IPN tới muộn
    SUCCEEDED --> REFUND_PENDING: booking không còn giữ được
    REFUND_PENDING --> REFUNDED: cổng xác nhận hoàn
```

Cạnh `EXPIRED → SUCCEEDED`: tiền thật đã trừ thì phải ghi nhận, dù lần thử đã hết hạn ([phần 2](/posts/thanh-toan-ipn-muon-va-doi-soat)).

:::tradeoff[Một txn_ref cho mỗi booking hay một txn_ref cho mỗi lần thử]{level=senior}
| Cách | Được | Mất |
| --- | --- | --- |
| Mã booking làm `vnp_TxnRef` | Đơn giản, tra ở cổng dễ | Cổng không nhận lại mã đã dùng: lỗi lần một là không thử lại được |
| Mỗi lần thử một `txn_ref` (`PAY-<booking>-<n>`) | Thử lại thoải mái, mỗi callback khớp một dòng | Hai lần thử cùng thành công (hai tab): lần sau thành `REFUND_PENDING` |
:::

::::deep[Lần thử, partial unique index và bounded context]
- Ví dụ nhiều lần thử: thẻ bị từ chối rồi thử ví, URL hết hạn rồi bấm lại. Bảng `gateway_callback` lưu nguyên văn mọi callback để debug và đối soát.
- State machine: danh sách trạng thái và các bước chuyển được phép. Cạnh `EXPIRED → SUCCEEDED` là nguồn của case study IPN tới muộn.
- Tài liệu VNPay yêu cầu `vnp_TxnRef` không trùng, ít nhất trong ngày; dùng mã booking thì cũng không phân biệt được callback của lần thử cũ với mới. Mỗi lần thử một mã thì lịch sử rõ.
- Partial unique index (unique chỉ áp cho các dòng thoả `WHERE`) giữ **tối đa một payment `PENDING`** mỗi booking: bấm "thanh toán" lần nữa khi URL cũ còn hạn thì trả lại đúng URL cũ.
- Tách bảng cũng là tách code: Payment là một bounded context (vùng nghiệp vụ có model riêng), Booking gọi nó qua một port. Khung package cho Booking, Flight, Payment ở [DDD và cấu trúc package](/posts/ddd-va-cau-truc-package).
::::

## 3. Bước 4: tạo URL thanh toán có chữ ký

**Ý chính:** URL sang trang cổng kèm **HMAC-SHA512** bằng hash secret chỉ mình và cổng biết; sửa số tiền là chữ ký sai.

| Bước ký | Làm gì |
| --- | --- |
| 1 | Sắp tham số theo tên (trừ `vnp_SecureHash`), bỏ tham số rỗng |
| 2 | Nối `ten=giatri_da_url_encode` bằng `&` |
| 3 | HMAC-SHA512 với hash secret, ra chuỗi hex |

Dễ sai: `vnp_Amount` **nhân 100**; `vnp_TxnRef` không được trùng; `vnp_CreateDate`/`vnp_ExpireDate` dạng `yyyyMMddHHmmss` giờ Việt Nam (GMT+7).

```java
final class Signer {
    private final byte[] secret;
    Signer(String secret) { this.secret = secret.getBytes(StandardCharsets.UTF_8); }

    static String canonical(SortedMap<String, String> params) {
        return params.entrySet().stream()
                .filter(e -> e.getValue() != null && !e.getValue().isEmpty())
                .map(e -> e.getKey() + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.US_ASCII))
                .collect(Collectors.joining("&"));
    }

    String sign(SortedMap<String, String> params) {
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(secret, "HmacSHA512"));
            return HexFormat.of().formatHex(mac.doFinal(canonical(params).getBytes(StandardCharsets.US_ASCII)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    boolean verify(Map<String, String> received) {
        SortedMap<String, String> fields = new TreeMap<>(received);
        String given = fields.remove("vnp_SecureHash");
        fields.remove("vnp_SecureHashType");
        if (given == null) return false;
        byte[] expected = sign(fields).getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, given.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII));
    }
}
```

:::pitfall[Chữ ký sai vì cách URL-encode lúc ký khác với cổng]{level=senior}
Java `URLEncoder.encode` ra `Thanh+toan`, `encodeURIComponent` ra `Thanh%20toan`: hai chuỗi byte khác, hai chữ ký khác. Giữ một test cố định với chữ ký mẫu.
:::

:::pitfall[Quên nhân 100 hoặc so số tiền sai đơn vị]{level=mid}
Quên nhân thì vé 6,8 triệu chỉ bị trừ 68.200đ mà cổng vẫn báo thành công. Đổi đơn vị ở **đúng một chỗ**.
:::

| Quy tắc khác | Vì sao |
| --- | --- |
| **Số tiền lấy từ DB**, frontend chỉ gửi `booking_code` | Không tin request |
| **Hash secret** trong secret manager (Vault, AWS Secrets Manager), có xoay khoá | Không nằm trong `application.yml` hay repo |
| **`vnp_ExpireDate` ngắn hơn hạn giữ chỗ**: URL 15 phút, ghế 20 phút | Khách trả ở phút 14 vẫn còn ghế ([phần 2](/posts/thanh-toan-ipn-muon-va-doi-soat)) |
| **IP khách** từ `X-Forwarded-For` chỉ qua proxy mình tin | Lấy địa chỉ proxy mình thêm, không lấy phần tử đầu client tự gửi |

::::deep[HMAC, các nguồn lệch chữ ký và đơn vị số tiền]
- HMAC là mã xác thực tính từ nội dung và một khoá bí mật: không có khoá thì không tạo được chữ ký đúng. Cổng tính lại chữ ký để kiểm.
- Lỗi "invalid checksum" số một không phải sai khoá mà là **sai chuỗi được ký**. `URLEncoder.encode` biến dấu cách thành `+`; JavaScript `encodeURIComponent` và nhiều HTTP client biến thành `%20`. Chạy thử: `Thanh toan` ra `vnp_OrderInfo=Thanh+toan` và `vnp_OrderInfo=Thanh%20toan`.
- Nguồn lệch khác: quên sắp theo tên, ký cả tham số rỗng, ký chuỗi đã decode trong khi cổng ký chuỗi đã encode, để framework decode tham số IPN rồi ký lại kiểu khác. Test cố định lấy tham số và chữ ký mẫu từ tài liệu hoặc giao dịch sandbox thật, để mọi thay đổi code ký đều bị bắt.
- Cổng kiểu VNPay nhận và trả `vnp_Amount` bằng số tiền nhân 100 (6.820.000đ là `682000000`). Nhân hai lần thì khách bị đòi 682 triệu. Ở chiều IPN, quên chia 100 khi so với `payment.amount` thì mọi giao dịch bị từ chối "sai số tiền".
- Đổi đơn vị bằng kiểu `GatewayAmount` hoặc cặp `toGateway`/`fromGateway`, dùng `long` và `Math.multiplyExact`, test với số tiền thật của sản phẩm.
::::

::::deep[Bảng tham số vnp_*, hàm buildPayUrl và kết quả chạy thử]
| Tham số | Ý nghĩa | Ghi chú |
| --- | --- | --- |
| `vnp_Version`, `vnp_Command` | `2.1.0`, `pay` | |
| `vnp_TmnCode` | Mã merchant | Cổng cấp khi đăng ký |
| `vnp_Amount` | Số tiền **nhân 100** | 6.820.000đ gửi `682000000` |
| `vnp_CurrCode` | `VND` | |
| `vnp_TxnRef` | Mã tham chiếu của lần thử | Không được trùng |
| `vnp_OrderInfo` | Mô tả đơn | Không dấu, tránh ký tự đặc biệt |
| `vnp_ReturnUrl` | URL trình duyệt quay về | Lấy từ cấu hình server, không nhận từ client |
| `vnp_IpAddr` | IP của khách | Lấy đúng IP thật sau reverse proxy |
| `vnp_CreateDate`, `vnp_ExpireDate` | `yyyyMMddHHmmss` theo giờ Việt Nam (GMT+7) | Hạn của URL |
| `vnp_SecureHash` | Chữ ký | Tính trên mọi tham số còn lại |

```java
static final DateTimeFormatter VNP_TIME =
        DateTimeFormatter.ofPattern("yyyyMMddHHmmss").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

String buildPayUrl(Payment p, String clientIp, Instant now) {
    SortedMap<String, String> q = new TreeMap<>();
    q.put("vnp_Version", "2.1.0");
    q.put("vnp_Command", "pay");
    q.put("vnp_TmnCode", cfg.tmnCode());
    q.put("vnp_Amount", Long.toString(Math.multiplyExact(p.amount(), 100L)));  // đơn vị của cổng
    q.put("vnp_CurrCode", "VND");
    q.put("vnp_TxnRef", p.txnRef());
    q.put("vnp_OrderInfo", "Thanh toan booking " + p.bookingCode());
    q.put("vnp_OrderType", "other");
    q.put("vnp_Locale", "vn");
    q.put("vnp_ReturnUrl", cfg.returnUrl());
    q.put("vnp_IpAddr", clientIp);
    q.put("vnp_CreateDate", VNP_TIME.format(now));
    q.put("vnp_ExpireDate", VNP_TIME.format(p.expiresAt()));
    String query = q.entrySet().stream()
            .map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.US_ASCII) + "="
                    + URLEncoder.encode(e.getValue(), StandardCharsets.US_ASCII))
            .collect(Collectors.joining("&"));
    return cfg.payUrl() + "?" + query + "&vnp_SecureHash=" + signer.sign(q);
}
```

Chạy thử bản đầy đủ với JDK 21 (khoá giả):

- URL sinh ra có `vnp_Amount=682000000`, `vnp_CreateDate=20261118100000` cho thời điểm 03:00 UTC.
- `verify` trả `true` với tham số gốc, `false` khi sửa `vnp_Amount` thành `100`, vẫn `true` khi chữ ký viết hoa.
- `Math.multiplyExact` ném `ArithmeticException` khi tràn số.
::::

## 4. Bước 9.1: handler IPN

**Ý chính:** kiểm theo thứ tự cố định, chuyển trạng thái idempotent trong một transaction, rồi trả `RspCode`.

IPN (Instant Payment Notification) là `GET` có chữ ký từ server cổng tới IPN URL đăng ký sẵn. Backend trả `{"RspCode": "..", "Message": ".."}`.

| RspCode | Khi nào | Cổng làm gì |
| --- | --- | --- |
| `00` | Đã ghi nhận kết quả (thành công hoặc thất bại) | Ngừng gửi |
| `01` | Không tìm thấy đơn theo `vnp_TxnRef` | Ghi nhận lỗi phía merchant |
| `02` | Đơn đã được xác nhận trước đó | Ngừng gửi |
| `04` | Số tiền không khớp | Ghi nhận lỗi |
| `97` | Chữ ký không hợp lệ | Ghi nhận lỗi |
| `99` | Lỗi khác (DB chết, exception) | Gửi lại sau |

Thứ tự: **lưu nguyên văn → chữ ký → đơn → số tiền → trạng thái → cập nhật**.

```java
@RestController
@RequiredArgsConstructor
class VnpayIpnController {
    private final Signer signer;
    private final CallbackLog callbackLog;
    private final PaymentResultService results;

    @GetMapping("/payments/vnpay/ipn")
    IpnReply ipn(@RequestParam Map<String, String> params) {
        boolean signatureOk = signer.verify(params);
        long logId = callbackLog.save("IPN", params, signatureOk);            // giao dịch riêng, luôn được lưu
        IpnReply reply;
        try {
            reply = !signatureOk ? IpnReply.INVALID_SIGNATURE
                                 : results.apply(GatewayResult.fromVnpay(params));
        } catch (Exception e) {
            log.error("IPN failed txnRef={}", params.get("vnp_TxnRef"), e);
            reply = IpnReply.UNKNOWN_ERROR;                                   // 99: để cổng gửi lại
        }
        callbackLog.reply(logId, reply.rspCode());
        return reply;
    }
}

record IpnReply(@JsonProperty("RspCode") String rspCode, @JsonProperty("Message") String message) {
    static final IpnReply CONFIRMED = new IpnReply("00", "Confirm Success");
    static final IpnReply ORDER_NOT_FOUND = new IpnReply("01", "Order not found");
    static final IpnReply ALREADY_CONFIRMED = new IpnReply("02", "Order already confirmed");
    static final IpnReply INVALID_AMOUNT = new IpnReply("04", "Invalid amount");
    static final IpnReply INVALID_SIGNATURE = new IpnReply("97", "Invalid signature");
    static final IpnReply UNKNOWN_ERROR = new IpnReply("99", "Unknown error");
}
```

`PaymentResultService.apply` dùng chung cho IPN và job truy vấn ([phần 2](/posts/thanh-toan-ipn-muon-va-doi-soat)); điều kiện trạng thái trong `WHERE` làm nó idempotent:

```sql
-- 1. Chuyển payment, chỉ từ trạng thái chưa chốt (EXPIRED vẫn nhận: tiền thật đã bị trừ)
UPDATE payment
SET    status = 'SUCCEEDED', gateway_txn_no = :txnNo, response_code = '00',
       bank_code = :bank, paid_at = :payDate, updated_at = now()
WHERE  txn_ref = :txnRef AND status IN ('PENDING', 'EXPIRED')
RETURNING booking_id;
-- 0 dòng: đã xử lý trước đó → trả 02 (hoặc 00), không làm gì thêm

-- 2. Chuyển booking, chỉ từ PENDING_PAYMENT, có version và history (xem bài booking/ledger)
UPDATE booking
SET    status = 'PAID', paid_at = :payDate, version = version + 1, updated_at = now()
WHERE  booking_id = :bookingId AND status = 'PENDING_PAYMENT';

-- 3a. 1 dòng: ghế HELD → BOOKED, ghi sổ cái, chèn outbox "xuất vé"
-- 3b. 0 dòng: booking đã hết hạn hoặc bị huỷ → IPN tới muộn (phần 2)
```

Thành công khi **cả hai** `vnp_ResponseCode = 00` và `vnp_TransactionStatus = 00`. Thất bại cũng ghi (payment `FAILED`) và trả `00`.

:::pitfall[Gọi việc chậm trong handler IPN làm cổng gửi lại và tạo tải dồn]{level=senior}
Xuất vé, email, hoá đơn điện tử trước khi trả lời thì dễ quá hạn và chạy lại cả chuỗi mỗi lần gửi lại; đưa vào outbox.
:::

::::deep[Gửi lại IPN, outbox và lưu callback]
- IPN URL cấu hình phía merchant, không gửi theo từng giao dịch như return URL. Request mang `vnp_TxnRef`, `vnp_Amount`, `vnp_ResponseCode`, `vnp_TransactionStatus`, `vnp_TransactionNo`, `vnp_BankCode`, `vnp_PayDate`, `vnp_SecureHash`.
- Idempotent: gọi lại nhiều lần cho cùng kết quả như một lần. `apply` chạy trong một transaction.
- Cổng chỉ chờ phản hồi một lúc ngắn; quá hạn là coi như lỗi. VNPay gửi lại khi merchant trả `01`, `04`, `97`, `99` hoặc không trả lời kịp, tối đa 10 lần trong khoảng 5 phút (đối chiếu tài liệu hiện hành). Handler phải chịu được cả trùng lần lượt lẫn hai IPN tới đồng thời.
- Handler chỉ nên: lưu callback, kiểm chữ ký, chạy transaction chuyển trạng thái, chèn outbox (bảng chờ gửi, ghi chung transaction, worker đọc ra xử lý sau commit), trả lời. Đo p99 của endpoint IPN và cảnh báo khi gần ngưỡng timeout của cổng.
- Chạy thử: IPN thành công lần đầu chuyển payment sang `SUCCEEDED` và booking sang `PAID` version 2; cùng IPN gửi lại cập nhật 0 dòng ở cả hai câu; tạo lần thử `PENDING` thứ hai cho cùng booking bị partial unique index từ chối.

:::tradeoff[Lưu nguyên văn callback trong transaction riêng hay chung với xử lý]{level=senior}
- **Chung một transaction** với chuyển trạng thái: đơn giản, callback và kết quả luôn nhất quán. Nhưng khi xử lý lỗi và rollback (deadlock, bug), bản ghi callback mất theo, đúng lúc cần nó nhất để điều tra.
- **Transaction riêng, commit trước** (như `callbackLog.save` ở trên): callback luôn còn, kể cả khi xử lý lỗi hay chữ ký sai. Đổi lại có thể có dòng callback không kèm thay đổi trạng thái, nên `reply_code` phải cập nhật sau để biết mình đã trả lời gì.
- **Ghi ra log tập trung** thay vì DB: không thêm tải ghi cho DB, nhưng khó JOIN với payment khi đối soát và phụ thuộc thời gian lưu log.

Với thanh toán, chọn transaction riêng: bảng callback là bằng chứng khi tranh chấp với cổng hoặc với khách.
:::
::::

## 5. Bước 9.2: return URL và màn hình kết quả

**Ý chính:** trang return chỉ hiển thị trạng thái lấy từ backend, không ghi gì xuống DB.

| Tình huống | Làm gì |
| --- | --- |
| Có `vnp_TxnRef` | Gọi `GET /bookings/{code}`, hiển thị |
| Còn `PENDING_PAYMENT` (IPN chưa tới) | "Đang xác nhận thanh toán", hỏi lại với backoff (1s, 2s, 4s), rồi chuyển tới "đơn của tôi" |
| Muốn báo sớm | Kiểm chữ ký tham số return |

::::deep[Return URL làm tín hiệu truy vấn sớm]
Backend có thể coi việc trình duyệt quay về là **tín hiệu** để truy vấn giao dịch sớm cho đúng lần thử đó ([phần 2](/posts/thanh-toan-ipn-muon-va-doi-soat)), thay vì chờ job định kỳ. Kết quả vẫn đi qua hàm `apply`.
::::

## 6. HTTPS và bảo mật

**Ý chính:** ngoài HTTPS còn cần chữ ký trên mọi thứ nhận vào, state machine chống phát lại, và không chạm dữ liệu thẻ.

| Biện pháp | Ghi chú |
| --- | --- |
| **HTTPS mọi chặng** | Return URL, IPN URL, API truy vấn |
| **Kiểm chữ ký** bằng `MessageDigest.isEqual` | So thời gian hằng, không lộ chữ ký qua thời gian phản hồi |
| **Chống phát lại** bằng state machine, unique constraint | IPN hợp lệ gửi lại vẫn đúng chữ ký |
| **Return URL cố định trong cấu hình** | Tránh open redirect |
| **Che log** | Không log hash secret; che email, số điện thoại |
| **Lọc IP nguồn IPN** | Lớp phụ, không thay chữ ký |

:::til[Luồng redirect thu nhỏ phạm vi PCI DSS của merchant]{level=mid}
Khách nhập thẻ trên **trang của cổng** nên server mình không thấy số thẻ; merchant thường chỉ cần SAQ A thay vì kiểm toán toàn bộ hạ tầng.
:::

::::deep[Chi tiết bảo mật và PCI DSS]
- IPN qua HTTP thường cho kẻ ở giữa đọc và phát lại.
- Hàm thời gian hằng luôn so hết mọi byte.
- Open redirect bị lợi dụng để chuyển khách sang trang giả. Log tham số IPN được (không có số thẻ).
- Lọc IP theo danh sách cổng công bố (nếu có).
- PCI DSS là bộ tiêu chuẩn bảo mật cho mọi hệ thống lưu, xử lý hoặc truyền dữ liệu thẻ; SAQ A là bảng câu hỏi tự đánh giá ngắn nhất.
- Tự làm form nhập thẻ "cho đẹp" rồi gửi số thẻ qua API là kéo cả backend, log và database vào phạm vi kiểm toán. Đó là lý do kỹ thuật, không chỉ là tiện, để giữ luồng redirect hoặc dùng field nhúng do cổng cung cấp.
::::

## Bài tập

### Bài 1: Review một handler IPN

Đề: một handler nhận return URL, nếu `vnp_ResponseCode == "00"` thì cập nhật booking `PAID` theo `vnp_TxnRef` bằng `UPDATE booking SET status = 'PAID' WHERE booking_code = ?`, rồi gửi email xác nhận, rồi redirect sang trang cảm ơn. Liệt kê lỗi và sửa.

::::deep[Lời giải bài 1: tám lỗi]
1. Dùng return URL làm nguồn sự thật: chuyển sang IPN, return chỉ hiển thị.
2. Không kiểm chữ ký: thêm `verify` trước mọi thứ.
3. Không kiểm số tiền (và đơn vị nhân 100): so `vnp_Amount / 100` với `payment.amount`.
4. Không kiểm `vnp_TransactionStatus`: kiểm cả hai mã.
5. UPDATE không điều kiện trạng thái: booking `EXPIRED` hay `CANCELLED` cũng bị đè thành `PAID`; thêm `AND status = 'PENDING_PAYMENT'` và xử lý nhánh 0 dòng.
6. Mã booking làm `txn_ref`: không thử lại được; tách bảng `payment`.
7. Gửi email đồng bộ trước khi commit: chuyển qua outbox.
8. Không ghi sổ cái, không ghi lịch sử, không lưu callback: thêm cả ba trong cùng transaction (callback lưu riêng).
::::

### Bài 2: Viết test cố định cho chữ ký

Đề: viết test bảo đảm mọi thay đổi trong code ký đều bị phát hiện, kể cả đổi thư viện encode.

::::deep[Lời giải bài 2: test với fixture]
Lấy một bộ tham số và chữ ký đã biết đúng (từ tài liệu hoặc giao dịch sandbox thật, lưu làm fixture), rồi kiểm ba điều:

- `sign(fixture)` ra đúng chữ ký mẫu.
- `verify` trả `true` với fixture và `false` khi đổi một ký tự của bất kỳ tham số nào.
- Một giá trị có dấu cách và ký tự đặc biệt (`/`, `:`, `&`) ký ra đúng như cổng.

Chạy test này trong CI; nó rẻ và bắt được lỗi "invalid checksum" trước khi lên production.
::::

## Ghi nhớ

- [ ] IPN là nguồn sự thật, return URL chỉ hiển thị; hai đường không có thứ tự.
- [ ] Bảng `payment` tách khỏi `booking`, hai state machine và cạnh `EXPIRED → SUCCEEDED`.
- [ ] Ba bước ký URL và ba nguồn "invalid checksum" hay gặp.
- [ ] Thứ tự kiểm của handler IPN và mã `00`, `01`, `02`, `04`, `97`, `99`.
- [ ] `vnp_Amount` = VND × 100, đổi đơn vị ở một chỗ.
- [ ] Việc chậm ra khỏi handler IPN qua outbox.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| payment gateway | /ˈpeɪ.mənt ˈɡeɪt.weɪ/ | cổng thanh toán | "We integrate the payment gateway through a redirect flow." |
| redirect flow | /riːˈdaɪ.rekt floʊ/ | luồng chuyển hướng | "In a redirect flow the card details never touch our servers." |
| return URL | /rɪˈtɝːn juː ɑːr el/ | URL quay về | "The return URL only drives the UI; it never changes payment state." |
| server-to-server callback | /ˈsɝː.vər tə ˈsɝː.vər ˈkɔːl.bæk/ | gọi lại giữa hai server | "The IPN is a signed server-to-server callback." |
| signature | /ˈsɪɡ.nə.tʃər/ | chữ ký | "We verify the HMAC signature before reading any parameter." |
| constant-time comparison | /ˈkɑːn.stənt taɪm kəmˈper.ə.sən/ | so sánh thời gian hằng | "Signatures are checked with a constant-time comparison." |
| payment attempt | /ˈpeɪ.mənt əˈtempt/ | lần thử thanh toán | "Each payment attempt gets its own transaction reference." |
| PCI DSS scope | /piː siː aɪ diː es es skoʊp/ | phạm vi tuân thủ PCI DSS | "The redirect keeps our PCI DSS scope minimal." |
| hash secret | /hæʃ ˈsiː.krət/ | khoá bí mật dùng để ký | "The hash secret lives in a secret manager and is rotated." |
| canonical string | /kəˈnɑː.nɪ.kəl strɪŋ/ | chuỗi chuẩn hoá đem đi ký | "Most checksum errors come from building a different canonical string." |
