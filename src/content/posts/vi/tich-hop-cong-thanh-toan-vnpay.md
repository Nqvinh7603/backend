---
title: "Tích hợp cổng thanh toán kiểu VNPay: redirect, chữ ký và IPN"
description: "Trọn luồng thanh toán redirect từ bước 1 đến 9.2.3: các bên và mức tin cậy, payment attempt và state machine, ký URL bằng HMAC-SHA512 và lỗi checksum hay gặp, handler IPN idempotent với mã phản hồi, return URL và bảo mật."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [payment-gateway, vnpay, payment-ipn, hmac-signature, state-machine]
---

> Cụm bài **Tích hợp cổng thanh toán**: **1. Redirect, chữ ký và IPN** · [2. IPN tới muộn, đối soát và failure mode](/posts/thanh-toan-ipn-muon-va-doi-soat)

Phần lớn bug thanh toán nằm **xung quanh** lời gọi API: khách đóng tab giữa chừng, cổng gọi callback ba lần, số tiền lệch 100 lần vì quên đơn vị. Bài này đi trọn luồng redirect kiểu VNPay (Momo, ZaloPay, OnePay, Stripe Checkout cùng khuôn), bước 1 tới 9.2.3. [Phần 2](/posts/thanh-toan-ipn-muon-va-doi-soat) lo vận hành: IPN tới muộn, đối soát, sandbox và failure mode.

:::summary
```mermaid
sequenceDiagram
    participant BE as Backend
    participant U as Trình duyệt
    participant G as Cổng
    BE->>U: URL thanh toán đã ký (số tiền từ DB)
    U->>G: khách trả tiền
    G->>BE: 9.1 IPN có chữ ký: nguồn sự thật
    G->>U: 9.2 về return URL: chỉ hiển thị
```

- **IPN** (cổng gọi thẳng server, có chữ ký) là nguồn sự thật; **return URL** chỉ để hiển thị.
- Mỗi **lần thử thanh toán** là một dòng `payment` với `txn_ref` riêng; tối đa một `PENDING` mỗi booking.
- Ký URL: sắp tham số theo tên, nối `ten=giatri_da_encode` bằng `&`, **HMAC-SHA512** với hash secret.
- Số tiền do backend tính; `vnp_Amount` = VND × 100.
- "Invalid checksum" thường do **chuỗi đem ký** khác cổng (dấu cách thành `+` hay `%20`), không phải sai khoá.

**Đọc tiếp nếu:** bạn sắp tích hợp VNPay hoặc một cổng redirect tương tự.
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

## 1. Vấn đề

Handler cập nhật booking `PAID` khi return URL có `vnp_ResponseCode=00`. Một người sửa tham số trên trình duyệt và **nhận vé không trả tiền**. Cùng tuần, khách đóng tab sau khi trả nên return URL không tới: đơn đã trả tiền vẫn treo.

## 2. Ý chính

Return URL là khách tự kể "tôi trả rồi"; IPN là sao kê ngân hàng có đóng dấu. Chỉ ghi sổ theo sao kê. Backend chỉ tin số tiền nó tự tính và IPN có chữ ký; mọi thứ qua trình duyệt đều sửa được hoặc có thể không tới. 9.1 và 9.2 chạy song song, **không có thứ tự**.

| Kiểm khi nhận IPN, theo thứ tự | Sai thì trả `RspCode` |
| --- | --- |
| Lưu nguyên văn callback | |
| Chữ ký (`MessageDigest.isEqual`) | `97` |
| Đơn tồn tại theo `vnp_TxnRef` | `01` |
| Số tiền: `vnp_Amount / 100 == payment.amount` | `04` |
| Trạng thái chưa chốt | `02` (đã xác nhận trước đó) |
| Cập nhật trong một transaction | `00` khi đã ghi; `99` khi DB lỗi để cổng gửi lại |

Thành công khi **cả hai** `vnp_ResponseCode = 00` và `vnp_TransactionStatus = 00`. Thất bại cũng ghi (payment `FAILED`) và trả `00`.

### 2.1 Quy tắc khác

- **Mỗi lần thử một `txn_ref`** (`PAY-<booking>-<n>`): cổng không nhận lại mã đã dùng. Partial unique index giữ tối đa một payment `PENDING` mỗi booking.
- **`vnp_ExpireDate` ngắn hơn hạn giữ chỗ**: URL 15 phút, ghế 20 phút.
- **Hash secret** trong secret manager, không trong repo.
- **Việc chậm** (xuất vé, email, hoá đơn) đi qua outbox, không chạy trong handler IPN.

## 3. Trong Java

```java
final class Signer {
    private final byte[] secret;
    Signer(String secret) { this.secret = secret.getBytes(StandardCharsets.UTF_8); }

    String sign(Map<String, String> params) throws Exception {
        String data = new TreeMap<>(params).entrySet().stream()        // sắp theo tên
            .filter(e -> !e.getKey().equals("vnp_SecureHash") && !e.getValue().isEmpty())
            .map(e -> e.getKey() + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8))
            .collect(Collectors.joining("&"));
        Mac mac = Mac.getInstance("HmacSHA512");
        mac.init(new SecretKeySpec(secret, "HmacSHA512"));
        return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }
}
// "Thanh toan" -> vnp_OrderInfo=Thanh+toan (URLEncoder) khác Thanh%20toan (encodeURIComponent)
// vnp_Amount: 6.820.000đ -> 682000000; đổi đơn vị ở đúng một chỗ
```

Cập nhật idempotent: `UPDATE payment ... WHERE txn_ref = ? AND status IN ('PENDING','EXPIRED')`; `EXPIRED` vẫn nhận vì tiền thật đã trừ.

::::deep[Bảng `payment`]
```sql
CREATE TABLE payment (
  payment_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id     bigint      NOT NULL REFERENCES booking,
  txn_ref        text        NOT NULL UNIQUE,          -- vnp_TxnRef: một mã cho mỗi lần thử
  amount         bigint      NOT NULL,                 -- VND, không nhân 100
  status         text        NOT NULL,                 -- PENDING, SUCCEEDED, FAILED, EXPIRED, REFUND_PENDING
  gateway_txn_no text        UNIQUE,                   -- vnp_TransactionNo
  expires_at     timestamptz NOT NULL
);
CREATE UNIQUE INDEX one_pending_payment ON payment (booking_id) WHERE status = 'PENDING';
```

Bảng `gateway_callback` lưu nguyên văn mọi callback để debug và đối soát. Payment là một bounded context riêng; Booking gọi nó qua một port.
::::

## 4. Làm việc với AI

**Giao cho AI:** hàm ký từ tài liệu cổng, test fixture với chữ ký mẫu, handler IPN theo bảng thứ tự kiểm.

**Tự kiểm trong code AI viết:**

- [ ] Return URL không ghi gì xuống DB.
- [ ] Số tiền lấy từ DB; frontend chỉ gửi `booking_code`.
- [ ] Handler IPN kiểm đủ thứ tự: chữ ký, đơn, số tiền, trạng thái.
- [ ] `UPDATE` có điều kiện trạng thái; không có email hay xuất vé trong handler.
- [ ] Có test fixture cho chữ ký, gồm giá trị có dấu cách và ký tự đặc biệt.

## 5. Bài tập

### Bài 1: Review handler

Handler nhận return URL, nếu `vnp_ResponseCode == "00"` thì `UPDATE booking SET status = 'PAID' WHERE booking_code = ?` theo `vnp_TxnRef`, gửi email, rồi redirect sang trang cảm ơn. Liệt kê lỗi.

::::deep[Lời giải Bài 1]
1. Return URL làm nguồn sự thật: chuyển sang IPN.
2. Không kiểm chữ ký.
3. Không kiểm số tiền (và đơn vị nhân 100).
4. Không kiểm `vnp_TransactionStatus`.
5. `UPDATE` không điều kiện trạng thái: booking `EXPIRED` cũng bị đè thành `PAID`.
6. Mã booking làm `txn_ref`: không thử lại được; tách bảng `payment`.
7. Gửi email trước khi commit: chuyển qua outbox.
::::

### Bài 2: "Invalid checksum" chỉ với một số đơn

Đơn có `vnp_OrderInfo` là "Thanh toan don 123" bị cổng báo invalid checksum; đơn "ThanhToan123" thì không. AI đề xuất "đổi secret và tạo lại". Chẩn đoán và cách phòng.

::::deep[Lời giải Bài 2]
Không phải sai khoá: chuỗi đem ký có dấu cách, encode thành `+` trong khi cổng ký chuỗi với `%20` (hoặc ngược lại). Đổi secret không sửa gì.

Sửa: encode đúng như tài liệu cổng (hoặc như code mẫu chính thức). Phòng: test fixture với bộ tham số và chữ ký mẫu lấy từ tài liệu hoặc giao dịch sandbox thật, có giá trị chứa dấu cách, `/`, `:`, `&`; chạy trong CI.
::::

## Tóm tắt

- IPN là nguồn sự thật, return URL chỉ hiển thị.
- Bảng `payment` tách khỏi `booking`, mỗi lần thử một `txn_ref`.
- Ký: sắp theo tên, encode, HMAC-SHA512; "invalid checksum" thường do chuỗi ký.
- `vnp_Amount` = VND × 100, đổi đơn vị ở một chỗ.
- Handler IPN: chữ ký → đơn → số tiền → trạng thái; việc chậm qua outbox.

Đọc thêm: [IPN tới muộn và đối soát](/posts/thanh-toan-ipn-muon-va-doi-soat).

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
