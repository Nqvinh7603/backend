---
title: "Tích hợp cổng thanh toán kiểu VNPay: redirect, chữ ký và IPN"
description: "Có người sửa tham số trên trình duyệt và nhận vé mà không trả đồng nào, còn khách trả tiền thật rồi đóng tab thì đơn cứ treo. Đi qua luồng VNPay từ lúc tạo URL, ký, tới lúc nhận IPN và trả lời cho cổng."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [payment-gateway, vnpay, payment-ipn, hmac-signature, state-machine]
---

> Cụm bài **Tích hợp cổng thanh toán**: **1. Redirect, chữ ký và IPN** · [2. IPN tới muộn, đối soát và failure mode](/posts/thanh-toan-ipn-muon-va-doi-soat)

:::summary
Khách trả tiền xong thì có hai đường báo về: trình duyệt quay lại trang của bạn, và cổng gọi thẳng vào server, gọi là IPN. Chỉ IPN đã kiểm chữ ký và số tiền mới được đổi trạng thái đơn, trang quay về chỉ để hiển thị. Mỗi lần khách bấm thanh toán là một dòng riêng với một mã riêng.
:::

::::sheet
### IPN và return URL báo kết quả thanh toán
Cổng báo kết quả qua hai đường song song. Chỉ **IPN**, do server cổng gọi và có chữ ký, được đổi trạng thái đơn. **Return URL** chỉ để hiển thị.

```mermaid
flowchart TD
  A["Backend tính tiền, ký URL"] --> B["Khách trả trên trang cổng"]
  B --> C["IPN: cổng gọi backend"]
  B --> D["Return URL: trình duyệt về"]
  C --> E["Cập nhật DB"]
  D --> F["Frontend hỏi trạng thái"]
  E -.-> F
```

### Bảng payment lưu từng lần thử thanh toán
Một booking có thể có nhiều lần thử, mỗi lần là một dòng `payment` với `txn_ref` riêng. Partial unique index chỉ cho phép một lần thử `PENDING`.

```sql
CREATE UNIQUE INDEX payment_one_pending_idx
  ON payment (booking_id)
  WHERE status = 'PENDING';
-- EXPIRED → SUCCEEDED: IPN tới muộn,
-- tiền thật đã trừ thì vẫn ghi nhận
```

### Ký URL thanh toán bằng HMAC-SHA512
Chữ ký **HMAC-SHA512** dùng khoá bí mật chỉ bạn và cổng biết, nên sửa số tiền trên URL thì chữ ký sai. Backend lấy số tiền từ database.

- Sắp tham số theo tên, bỏ tham số rỗng
- Nối `ten=giatri_da_encode` bằng `&`, rồi HMAC
- `vnp_Amount` = VND × 100: 6.820.000đ gửi `682000000`
- So chữ ký bằng `MessageDigest.isEqual`

### Thứ tự kiểm IPN và mã RspCode
Handler kiểm lần lượt theo bảng, đổi trạng thái trong một transaction, rồi trả `RspCode` cho cổng.

| Bước kiểm | Mã trả về |
| --- | --- |
| Chữ ký sai | `97` |
| Không có đơn theo `vnp_TxnRef` | `01` |
| Số tiền không khớp | `04` |
| Đơn đã xử lý trước đó / vừa ghi xong | `02` / `00` |

### Xử lý IPN gửi trùng và việc chạy chậm
Cổng gửi lại IPN khi bạn báo lỗi hoặc trả lời chậm. `UPDATE ... WHERE status IN (...)` giúp handler **idempotent**, còn việc chậm thì ghi vào outbox.

- Lưu nguyên văn callback ở transaction riêng
- Khách trả thất bại thì ghi `FAILED` và trả `00`
- Hệ thống lỗi thì trả `99` để cổng gửi lại
- Worker đọc outbox sau commit để xuất vé, gửi email

### Ghi nhớ
- Khách trả ngày T, tiền về tài khoản của bạn ngày T+1.
- Giao dịch thành công khi `ResponseCode` và `TransactionStatus` đều là `00`.
- Hạn của URL (15 phút) ngắn hơn hạn giữ ghế (20 phút).
- Khách nhập thẻ trên trang cổng giúp giảm phạm vi PCI DSS.
### Điểm phỏng vấn
- IPN khác return URL thế nào? → Chỉ IPN được đổi trạng thái đơn, return URL để hiển thị.
- Vì sao tách bảng `payment`? → Mỗi lần thử cần một mã riêng.
- Có gửi email trong handler IPN không? → Không, handler ghi outbox rồi worker gửi sau commit.
### Lỗi thường gặp
- Đổi đơn sang đã trả khi thấy `vnp_ResponseCode=00` trên return URL.
- Mã hoá dấu cách thành `%20` thay vì `+`, gây lỗi "Invalid checksum".
- Quên nhân 100 nên vé 6,8 triệu chỉ thu 68.200đ.
::::

Trang bán vé nối với VNPay, chạy thử trơn tru. Khách trả xong, trình duyệt quay về trang của mình kèm `vnp_ResponseCode=00`, code thấy `00` thì đổi booking sang `PAID` và gửi vé. Tuần đầu có một người tự gõ địa chỉ đó vào trình duyệt với số `00`, và nhận vé mà không trả đồng nào. Cũng tuần đó, một khách trả tiền thật rồi đóng luôn tab. Trình duyệt không quay về, đơn đã trả tiền cứ nằm chờ.

Hai lỗi này có chung một nguyên nhân. Backend đổi trạng thái đơn theo dữ liệu đi qua trình duyệt, mà dữ liệu đó khách sửa được và có thể không bao giờ tới.

## Nhận kết quả thanh toán qua IPN và return URL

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

Cổng báo kết quả về bằng hai đường. Đường qua trình duyệt gọi là return URL, chính là đường đã gây ra hai lỗi trên. Đường còn lại là IPN, server của cổng gọi thẳng server của bạn, kèm chữ ký. Chỉ IPN được ghi xuống database. Trang quay về thì hỏi trạng thái đơn từ backend rồi hiện ra.

Hai đường chạy song song, không biết đường nào tới trước. Trang quay về mà đơn chưa chốt thì hiện "đang xác nhận" và hỏi lại sau vài giây, đừng báo thất bại.

## Lưu từng lần thử thanh toán trong bảng payment

Khách trả lần đầu bị từ chối thẻ, bấm lại lần hai. Cổng không nhận lại một mã đã dùng, nên dùng mã booking làm mã thanh toán là lần hai hỏng ngay. Tách riêng một bảng `payment`, mỗi lần thử một `txn_ref`, ví dụ `PAY-<booking>-<n>`:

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

Index ở cuối bảo đảm mỗi booking chỉ có một lần thanh toán đang chờ, kể cả khi khách mở hai tab. Hạn của URL nên ngắn hơn hạn giữ ghế, chẳng hạn 15 và 20 phút, để không ai trả tiền cho cái ghế vừa bị nhả.

## Ký URL thanh toán bằng HMAC-SHA512

Số tiền do backend tính từ database, frontend chỉ gửi mã booking lên. Sau đó bạn ghép các tham số thành một chuỗi rồi ký bằng khoá bí mật cổng cấp. Ai sửa số tiền trên URL thì chữ ký không còn khớp.

```java
final class Signer {
    private final byte[] secret;
    Signer(String secret) { this.secret = secret.getBytes(StandardCharsets.UTF_8); }

    String sign(Map<String, String> params) throws Exception {
        String data = new TreeMap<>(params).entrySet().stream()        // sắp theo tên
            .filter(e -> !e.getKey().startsWith("vnp_SecureHash") && !e.getValue().isEmpty())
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

Cổng làm lại đúng phép tính này ở phía họ, nên hai bên phải ra cùng một chuỗi tới từng ký tự. `vnp_Amount` là số tiền nhân 100. Quên nhân thì vé 6,8 triệu chỉ thu 68.200 đồng, nên để việc đổi đơn vị ở một chỗ duy nhất, còn trong database cứ lưu đúng số tiền. Khoá bí mật nằm trong secret manager, đừng để trong repo.

Tên tham số ở đây theo tài liệu VNPay 2.1.0, khi làm hãy đối chiếu với bản cổng đưa cho bạn. Momo, ZaloPay hay OnePay đi cùng một luồng, chỉ khác tên và cách ghép chuỗi.

## Xử lý IPN và trả RspCode cho cổng

Việc đầu tiên là lưu nguyên văn những gì cổng gửi vào một bảng riêng, trước khi kiểm bất cứ thứ gì. Sau này có tranh cãi thì đó là bằng chứng duy nhất bạn có.

Rồi kiểm theo thứ tự: chữ ký, đơn có tồn tại không, số tiền có khớp không, đơn đã chốt chưa. Kiểm chữ ký trước vì chưa qua bước đó thì chưa có gì trong request đáng tin. Giao dịch thành công khi cả `vnp_ResponseCode` và `vnp_TransactionStatus` đều là `00`.

Cổng đọc `RspCode` bạn trả về để biết có cần gọi lại không. Theo tài liệu VNPay, `00` và `02` là đã xong, các mã khác hoặc hết giờ chờ thì họ gọi lại, tối đa 10 lần, cách nhau 5 phút. Vì vậy khách trả thất bại thì bạn vẫn ghi `FAILED` và trả `00`, vì bạn đã nhận được tin. Chỉ khi database của mình lỗi mới trả `99`, để họ gọi lại sau.

Đã có gọi lại thì sẽ có gọi trùng. Đổi trạng thái bằng `UPDATE payment ... WHERE txn_ref = ? AND status IN ('PENDING','EXPIRED')`, đổi được 0 dòng nghĩa là đã xử lý rồi, trả `02`. `EXPIRED` có mặt ở đó vì tin báo có thể tới muộn mà tiền thì đã trừ thật.

Xuất vé, gửi email, xuất hoá đơn thì đừng làm trong handler này. Ghi một dòng vào bảng outbox cùng transaction, một worker làm sau. Mail server chậm mà nằm trong handler thì cổng tưởng bạn không trả lời và gọi lại.

## Bài tập

### Bài 1: Tìm lỗi trong handler nhận return URL

Handler nhận return URL. Nếu `vnp_ResponseCode == "00"` thì chạy `UPDATE booking SET status = 'PAID' WHERE booking_code = ?` với mã lấy từ `vnp_TxnRef`, gửi email, rồi chuyển sang trang cảm ơn. Bạn tìm được bao nhiêu lỗi?

::::deep[Lời giải Bài 1]
1. Chốt đơn theo return URL. Phải chuyển sang IPN.
2. Không kiểm chữ ký.
3. Không so số tiền, và nhớ chia 100 trước khi so.
4. Không xem `vnp_TransactionStatus`.
5. `UPDATE` không có điều kiện trạng thái, nên booking đã `EXPIRED` cũng bị đổi thành `PAID`.
6. Lấy mã booking làm mã thanh toán, khách không thử lại được. Tách bảng `payment`.
7. Gửi email ngay trong handler. Đưa qua outbox.
::::

### Bài 2: Lỗi "Invalid checksum" chỉ xảy ra ở vài đơn

Đơn có `vnp_OrderInfo` là "Thanh toan don 123" thì cổng báo sai chữ ký, đơn "ThanhToan123" thì không. AI khuyên đổi khoá bí mật rồi tạo lại URL. Bạn thấy sao, và làm gì để lần sau không gặp nữa?

::::deep[Lời giải Bài 2]
Khoá sai thì mọi đơn đều hỏng, nên đổi khoá không giúp gì. Hai đơn chỉ khác nhau ở dấu cách. Code mẫu Java của VNPay dùng `URLEncoder`, dấu cách thành `+`. Nếu chuỗi của bạn được ghép bằng thứ khác, như `encodeURIComponent` của JavaScript, dấu cách thành `%20` và chữ ký ra khác.

Sửa: mã hoá đúng như code mẫu của cổng. Để không gặp lại, viết một test với bộ tham số và chữ ký lấy từ một giao dịch sandbox thật, trong đó có dấu cách, `/`, `:` và `&`, rồi cho chạy trong CI.
::::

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
