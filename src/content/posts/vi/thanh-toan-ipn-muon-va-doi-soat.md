---
title: "Thanh toán sau khi tích hợp: IPN tới muộn, đối soát và bảng failure mode"
description: "Phần vận hành của tích hợp cổng thanh toán kiểu VNPay: case study IPN thành công tới sau khi đã nhả chỗ, job truy vấn giao dịch, đối soát sao kê với DB và sổ cái, test trên sandbox theo BDD, và bảng failure mode đầy đủ."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [payment-reconciliation, late-ipn, payment-testing, failure-modes, vnpay]
---

> Cụm bài **Tích hợp cổng thanh toán**: [1. Redirect, chữ ký và IPN](/posts/tich-hop-cong-thanh-toan-vnpay) · **2. IPN tới muộn, đối soát và failure mode**

[Phần 1](/posts/tich-hop-cong-thanh-toan-vnpay) đã tích hợp xong luồng redirect: backend tạo booking `PENDING_PAYMENT` và một **payment attempt** `PENDING` (bảng `payment`, mỗi lần thử một `txn_ref`, tối đa một lần thử đang mở mỗi booking), ký URL bằng HMAC-SHA512, và nhận IPN bằng một handler idempotent. Trái tim của handler là hàm `apply(result)` chạy trong một transaction: chuyển payment từ `PENDING` hoặc `EXPIRED` sang `SUCCEEDED`/`FAILED` bằng conditional update, rồi chuyển booking từ `PENDING_PAYMENT` sang `PAID`; câu nào cập nhật 0 dòng nghĩa là đã xử lý trước đó hoặc trạng thái không còn hợp lệ.

Phần này lo những gì xảy ra sau khi tích hợp "chạy được": IPN tới muộn, IPN không bao giờ tới, số liệu lệch với cổng, và cách test để không phát hiện những điều đó trên production. SQL trong bài đã chạy thử trên PostgreSQL 16.

Nên đọc trước: [phần 1](/posts/tich-hop-cong-thanh-toan-vnpay), và [bài booking và ledger](/posts/dat-ve-may-bay-booking-ledger-lich-su) cho phần sổ cái.

## 1. Case study: IPN tới sau khi đã nhả chỗ

**Bối cảnh.** Booking giữ ghế 15 phút. Khách mở trang cổng ở phút 13, nhập OTP chậm, ngân hàng trừ tiền ở phút 16. Job hết hạn chạy ở phút 15 đã chuyển booking sang `EXPIRED` và trả ghế; một khách khác vừa mua đúng ghế đó. IPN thành công tới ở phút 16.

**Ràng buộc.** Tiền đã bị trừ thật, không được "bỏ qua" IPN. Ghế có thể không còn. Khách không được mất tiền, và không được có hai người cùng một ghế.

**Các lựa chọn.**

1. **Ngăn từ đầu**: đặt `vnp_ExpireDate` ngắn hơn hạn giữ chỗ (URL 15 phút, ghế 20 phút), và job hết hạn **không** nhả booking còn payment `PENDING` chưa quá hạn cộng một khoảng đệm. Giảm mạnh xác suất nhưng không về 0 (cổng có thể xử lý chậm, đồng hồ lệch).
2. **Hỏi trước khi nhả**: với booking có payment còn mở, job gọi API truy vấn giao dịch; chỉ nhả khi cổng xác nhận chưa trả.
3. **Khi IPN muộn vẫn tới**: ghi nhận payment `SUCCEEDED` (tiền là thật), thử **giữ lại chỗ**: nếu chuyến vẫn còn ghế cùng hạng thì giữ ghế mới và chuyển booking sang `PAID`; nếu không thì chuyển payment sang `REFUND_PENDING` và chạy quy trình hoàn tiền tự động, báo khách.

**Thiết kế chọn**: kết hợp cả ba. (1) và (2) làm trường hợp hiếm, (3) làm trường hợp hiếm được xử lý đúng. Câu SQL của job hết hạn có điều kiện "không còn payment đang mở":

```sql
UPDATE booking b
SET    status = 'EXPIRED', version = version + 1, updated_at = now()
WHERE  b.status = 'PENDING_PAYMENT' AND b.expires_at < now()
  AND NOT EXISTS (
        SELECT 1 FROM payment p
        WHERE  p.booking_id = b.booking_id AND p.status = 'PENDING'
          AND  p.expires_at > now() - interval '5 minutes')     -- đệm cho cổng xử lý chậm
RETURNING booking_id;
```

:::pitfall[Job hết hạn nhả chỗ mà không biết có thanh toán đang dở]{level=senior}
Job "booking quá hạn thì nhả chỗ" viết ngây thơ chỉ nhìn `expires_at` của booking. Nếu khách đang ở trang cổng (đã nhập OTP, ngân hàng đang xử lý), job nhả ghế, người khác mua, rồi IPN thành công tới: khách đã bị trừ tiền cho ghế không còn. Job phải bỏ qua booking còn payment `PENDING` chưa quá hạn cộng khoảng đệm, và với payment đã quá hạn thì hỏi cổng bằng API truy vấn giao dịch trước khi nhả. Thêm metric "số IPN thành công cho booking đã hết hạn": con số này khác 0 là dấu hiệu các khoảng thời gian đang đặt sai.
:::

Và nhánh của hàm `apply` khi booking không còn ở `PENDING_PAYMENT` (UPDATE booking cập nhật 0 dòng):

```sql
UPDATE payment SET status = 'REFUND_PENDING', updated_at = now()
WHERE  txn_ref = :txnRef AND status = 'SUCCEEDED';
-- + chèn outbox "hoàn tiền" kèm idempotency key = txn_ref, và thông báo cho khách
```

Chạy thử cả hai: booking quá hạn nhưng còn payment `PENDING` hạn tới 2 phút nữa không bị hết hạn (0 dòng); IPN thành công cho booking đã `EXPIRED` chuyển payment `EXPIRED → SUCCEEDED → REFUND_PENDING` trong một transaction, booking giữ nguyên `EXPIRED`.

:::tradeoff[IPN tới muộn: cố giữ lại chỗ hay hoàn tiền ngay]{level=senior}
- **Cố giữ lại chỗ** (ghế khác cùng hạng, cùng giá đã chốt): trải nghiệm tốt nhất, khách không biết có sự cố. Nhưng giá có thể đã tăng (ai chịu phần chênh?), và nếu chỉ còn ghế hạng khác thì cần quy tắc sản phẩm rõ ràng.
- **Hoàn tiền tự động**: đơn giản, luôn đúng về tiền; khách phải đặt lại, có thể với giá cao hơn, và tiền hoàn về thẻ mất vài ngày.
- **Đưa vào hàng chờ xử lý tay**: chỉ hợp với số lượng rất nhỏ; tiền khách bị treo trong lúc chờ.
Quyết định là của product và tài chính; việc của kỹ sư là làm cho trường hợp này **hiếm** (hạn URL ngắn hơn hạn giữ chỗ, hỏi cổng trước khi nhả) và **không bao giờ im lặng** (payment luôn được ghi, có trạng thái `REFUND_PENDING`, có metric và cảnh báo).
:::

## 2. Đối soát

Đối soát (reconciliation) là đảm bảo ba nguồn khớp nhau: trạng thái trong DB của mình, sổ cái, và dữ liệu của cổng. Có hai nhịp.

### 2.1. Gần thời gian thực: truy vấn giao dịch

Job chạy mỗi vài phút, lấy các payment `PENDING` đã quá `expires_at` (hoặc khách đã quay về mà IPN chưa tới), gọi API truy vấn giao dịch của cổng (với VNPay là lệnh `querydr`, gọi server-to-server, có chữ ký riêng theo thứ tự trường cố định), rồi đưa kết quả qua **cùng hàm `apply`** như IPN ([phần 1](/posts/tich-hop-cong-thanh-toan-vnpay)). Cổng không tìm thấy giao dịch hoặc báo chưa thanh toán thì chuyển payment sang `EXPIRED`. Lỗi mạng thì để lần chạy sau. Chạy theo lô nhỏ, tôn trọng giới hạn tần suất của cổng.

:::tradeoff[Chờ IPN hay chủ động hỏi cổng]{level=senior}
- **Chỉ chờ IPN**: rẻ, không tốn request; nhưng IPN có thể mất hẳn (endpoint của mình chết lâu hơn chu kỳ gửi lại của cổng, cấu hình IPN URL sai sau một lần đổi domain).
- **Chỉ hỏi cổng** (polling mọi đơn): chắc chắn, nhưng tốn request, bị giới hạn tần suất, và chậm hơn IPN.
- **IPN làm đường chính, truy vấn làm lưới**: truy vấn chỉ cho các payment quá hạn mà chưa có kết quả, hoặc khi return URL tới trước IPN. Hai đường cùng đổ vào một hàm idempotent nên trùng lặp vô hại.
:::

### 2.2. Hằng ngày: đối chiếu file với DB và sổ cái

Cổng cung cấp file hoặc API sao kê giao dịch theo ngày. Nạp vào bảng tạm `gateway_statement` rồi so với các payment thành công trong cùng ngày (theo giờ Việt Nam):

```sql
WITH g AS (
  SELECT * FROM gateway_statement WHERE statement_date = DATE '2026-11-18'
), ours AS (
  SELECT * FROM payment
  WHERE  status IN ('SUCCEEDED', 'REFUND_PENDING', 'REFUNDED')
    AND  paid_at >= TIMESTAMPTZ '2026-11-18 00:00+07' AND paid_at < TIMESTAMPTZ '2026-11-19 00:00+07'
)
SELECT coalesce(g.txn_ref, ours.txn_ref) AS txn_ref,
       CASE
         WHEN ours.txn_ref IS NULL AND p.payment_id IS NULL THEN 'UNKNOWN_TO_US'
         WHEN ours.txn_ref IS NULL                          THEN 'NOT_PAID_HERE'
         WHEN g.txn_ref IS NULL                             THEN 'OURS_ONLY'
         WHEN ours.amount <> g.amount                       THEN 'AMOUNT_MISMATCH'
         ELSE 'MATCHED'
       END AS result
FROM g
FULL JOIN ours ON ours.txn_ref = g.txn_ref
LEFT JOIN payment p ON p.txn_ref = g.txn_ref;
```

:::pitfall[Cắt ngày đối soát theo UTC trong khi sao kê của cổng theo giờ Việt Nam]{level=mid}
Sao kê của cổng nội địa thường chia ngày theo giờ Việt Nam (GMT+7), còn `paid_at` lưu `timestamptz` và câu lọc viết `paid_at::date = '2026-11-18'` sẽ cắt ngày theo múi giờ của session (thường là UTC trên server). Mọi giao dịch từ 00:00 tới 07:00 sáng giờ Việt Nam rơi sang "ngày hôm trước", và mỗi sáng đối soát báo vài chục giao dịch `OURS_ONLY` và `UNKNOWN_TO_US` giả. Lọc bằng khoảng thời điểm có múi giờ tường minh (`paid_at >= '2026-11-18 00:00+07' AND paid_at < '2026-11-19 00:00+07'`), và trước khi kết luận lệch thì so thêm với sao kê ngày kế bên cho các giao dịch sát nửa đêm.
:::

Chạy thử với dữ liệu dựng sẵn ra đủ năm loại:

| Kết quả | Nghĩa | Xử lý |
| --- | --- | --- |
| `MATCHED` | Khớp | Không làm gì |
| `NOT_PAID_HERE` | Cổng đã thu, mình còn `PENDING`/`EXPIRED` | IPN và truy vấn đều lỡ: chạy `apply` bằng dữ liệu sao kê, điều tra vì sao lỡ |
| `UNKNOWN_TO_US` | Cổng có giao dịch mình không hề tạo | Nghiêm trọng: sai merchant, lộ khoá, hoặc môi trường test trỏ nhầm; báo động |
| `OURS_ONLY` | Mình ghi thành công, cổng không có | Nghiêm trọng nhất: có thể đã xuất vé không thu tiền; kiểm tra lại với cổng ngay |
| `AMOUNT_MISMATCH` | Lệch số tiền | Lỗi đơn vị hoặc bug; khoá đơn, điều tra |

Sau đó là đối soát **tiền về**: cổng chuyển tiền vào ngân hàng sau khi trừ phí (thường T+1). Ghi giao dịch `SETTLEMENT` vào sổ cái (Nợ ngân hàng, Nợ phí, Có tài khoản tiền cổng giữ hộ) và kiểm tra số dư tài khoản tiền cổng giữ hộ về đúng phần chưa chuyển. Cách ghi các bút toán này có ở [bài booking và ledger](/posts/dat-ve-may-bay-booking-ledger-lich-su).

## 3. Test trên sandbox

Cổng cấp môi trường sandbox với `vnp_TmnCode` và hash secret riêng khi đăng ký tài khoản test, cùng thẻ test công bố trên trang sandbox (với VNPay, thẻ nội địa ngân hàng NCB, OTP cố định; lấy thông tin hiện hành trên trang sandbox). Vài lưu ý:

- **IPN cần URL công khai**: máy dev không nhận được IPN. Dùng tunnel (cloudflared, ngrok) trỏ về máy dev, hoặc deploy lên môi trường staging có domain thật.
- **Không phụ thuộc sandbox trong CI**: sandbox chậm, có lúc bảo trì. Test tự động tự ký bộ tham số IPN bằng khoá test và gọi thẳng endpoint.
- **Test theo BDD, mỗi failure mode một kịch bản**:
  - *Given* payment `PENDING` 3.000.000đ, *When* IPN thành công hợp lệ tới, *Then* payment `SUCCEEDED`, booking `PAID` version 2, sổ cái cân, phản hồi `00`.
  - *Given* IPN trên đã xử lý, *When* đúng IPN đó tới lần nữa, *Then* không dòng nào đổi, phản hồi `02`.
  - *Given* bất kỳ, *When* IPN có chữ ký sai, *Then* không dòng nào đổi, phản hồi `97`, callback được lưu với `signature_ok = false`.
  - *Given* payment 3.000.000đ, *When* IPN báo `vnp_Amount = 290000000`, *Then* phản hồi `04`, có cảnh báo.
  - *Given* booking đã `EXPIRED`, *When* IPN thành công tới, *Then* payment `REFUND_PENDING`, có outbox hoàn tiền.
  - *Given* hai IPN giống nhau tới đồng thời, *When* xử lý song song, *Then* đúng một lần chuyển trạng thái, một bộ bút toán.
- **Integration test với Testcontainers PostgreSQL** cho các kịch bản trên, vì chúng phụ thuộc vào hành vi thật của conditional update và unique constraint.

## 4. Bảng failure mode

| Sự cố | Hậu quả nếu không xử lý | Cách xử lý |
| --- | --- | --- |
| IPN không tới | Khách đã trả tiền, booking vẫn chờ rồi hết hạn | Job truy vấn giao dịch; đối soát file hằng ngày |
| IPN tới nhiều lần | Ghi sổ hai lần, xuất vé hai lần | Conditional update theo trạng thái, unique `gateway_txn_no`, trả `02` |
| IPN tới đồng thời | Hai luồng cùng qua kiểm tra | Conditional update làm trọng tài, unique constraint là lưới cuối |
| IPN tới sau khi hết hạn | Mất tiền của khách hoặc bán trùng ghế | Mục 1: hạn URL ngắn hơn hạn giữ chỗ, hỏi trước khi nhả, `REFUND_PENDING` |
| Return URL tới trước IPN | Màn hình báo thất bại sai | Frontend hỏi backend, chấp nhận "đang xác nhận" |
| Khách đóng trình duyệt | Không có return URL | Không sao: IPN và truy vấn vẫn cập nhật; email xác nhận gửi qua outbox |
| Khách bấm thanh toán hai lần, mở hai tab | Hai lần thử, có thể cùng thành công | Một payment `PENDING` mỗi booking (trả lại URL cũ); lần thành công thứ hai → `REFUND_PENDING` |
| Chữ ký sai | Gian lận hoặc bug encode | Trả `97`, lưu callback, cảnh báo khi tỉ lệ tăng |
| Lệch số tiền | Thu thiếu hoặc thu thừa | Trả `04`, khoá đơn, một chỗ đổi đơn vị duy nhất |
| DB chết lúc nhận IPN | Mất kết quả | Trả `99` để cổng gửi lại; truy vấn giao dịch vá phần còn thiếu |
| Cổng chết lúc tạo URL | Khách không thanh toán được | Timeout ngắn, thông báo thử lại, không giữ chỗ quá hạn vì lỗi này |
| Hoàn tiền thất bại | Khách không nhận lại tiền | `REFUND_PENDING` với retry có idempotency key, cảnh báo khi quá N giờ |

## Bài tập

### Bài 1: Viết truy vấn đối soát

Đề: cho bảng `gateway_statement(statement_date, txn_ref, gateway_txn_no, amount, status)` nạp từ file của cổng. Viết truy vấn phân loại mọi giao dịch trong ngày thành khớp, mình thiếu, cổng thiếu, lệch tiền, và giao dịch lạ.

Lời giải: câu SQL ở mục 2.2. Điểm cần nghĩ: lọc ngày theo **giờ Việt Nam** (`paid_at` là `timestamptz`, ranh giới ngày là 00:00+07), dùng `FULL JOIN` để thấy cả hai phía thiếu, tách "mình có payment nhưng chưa thành công" khỏi "mình không có payment nào" vì cách xử lý khác hẳn. Giao dịch quanh nửa đêm có thể nằm ở hai file khác nhau; so thêm với file ngày kế tiếp trước khi kết luận `OURS_ONLY`.

### Bài 2: Thiết kế job truy vấn giao dịch

Đề: mô tả job "vá" các payment `PENDING` không nhận được IPN, an toàn khi chạy nhiều instance và không vượt giới hạn tần suất của cổng.

Lời giải: mỗi phút, lấy lô 50 payment `PENDING` có `expires_at < now() - interval '2 minutes'` bằng `FOR UPDATE SKIP LOCKED` (các instance chia nhau lô, xem [bài giữ ghế](/posts/dat-ve-may-bay-giu-ghe-dong-thoi)), gọi API truy vấn **sau khi commit** transaction chọn lô (không giữ khoá khi gọi mạng; thêm cột `last_queried_at`, cập nhật trong transaction chọn lô, để lần chạy sau không lấy lại ngay), đưa kết quả vào hàm `apply` dùng chung. Rate limiter phía mình (token bucket) theo hạn mức cổng. Quá N lần không có kết quả thì cảnh báo cho người xử lý.

## Câu hỏi phỏng vấn

### Junior

:::interview[Đối soát thanh toán là gì, vì sao cần dù đã có IPN?]{level=junior}
Đối soát là so dữ liệu giao dịch của mình (bảng payment, sổ cái) với dữ liệu của cổng (sao kê, tiền về) để tìm chỗ lệch. IPN có thể mất, tới muộn, hoặc code có bug; chỉ đối soát mới phát hiện được "cổng đã thu mà mình chưa ghi" hay "mình ghi thành công mà cổng không có". Không có nó, sai lệch chỉ lộ ra khi khách khiếu nại hoặc khi kế toán khoá sổ.
:::

### Mid

:::interview[Vì sao hạn của URL thanh toán phải ngắn hơn hạn giữ chỗ?]{level=mid}
Nếu bằng nhau hoặc dài hơn, khách có thể trả tiền ở phút cuối trong khi job đã nhả ghế cho người khác, tạo ra IPN tới muộn cho một booking đã hết hạn. Đặt `vnp_ExpireDate` ngắn hơn (URL 15 phút, ghế 20 phút) và cho job hết hạn chừa khoảng đệm cho payment còn mở, thì cổng tự từ chối thanh toán sau hạn URL và trường hợp tới muộn trở nên hiếm.
:::

:::interview[Job truy vấn giao dịch chạy trên nhiều instance thế nào cho an toàn?]{level=mid}
Mỗi lần chạy lấy một lô payment PENDING quá hạn bằng `FOR UPDATE SKIP LOCKED` để các instance chia nhau, cập nhật `last_queried_at` rồi commit trước khi gọi mạng (không giữ khoá khi chờ cổng), gọi API truy vấn có rate limiter theo hạn mức của cổng, và đưa kết quả qua hàm apply idempotent. Hai instance có lỡ cùng xử lý một payment thì conditional update vẫn chỉ cho một lần chuyển trạng thái.
:::

:::interview[Settlement là gì và ghi vào sổ cái thế nào?]{level=mid}
Là lúc cổng chuyển tiền đã thu về tài khoản ngân hàng của merchant, thường T+1, sau khi trừ phí và trừ các khoản đã hoàn. Ghi một giao dịch nhiều chân: Nợ ngân hàng phần thực nhận, Nợ chi phí phí cổng, Có tài khoản tiền cổng giữ hộ. Sau settlement, số dư tài khoản giữ hộ phải bằng phần chưa được chuyển; lệch là tín hiệu cần đối soát.
:::

### Senior

:::interview[IPN thành công tới sau khi booking đã hết hạn và ghế đã bán cho người khác. Bạn xử lý thế nào?]{level=senior}
Ghi nhận payment thành công vì tiền là thật, rồi thử giữ ghế khác cùng hạng với giá đã chốt; không được thì chuyển REFUND_PENDING và hoàn tự động, báo khách. Quan trọng hơn là làm nó hiếm: hạn URL ngắn hơn hạn giữ chỗ, job hết hạn không nhả booking còn payment đang mở, và hỏi cổng trước khi nhả. Có metric và cảnh báo cho số REFUND_PENDING.
:::

:::interview[Thiết kế đối soát với cổng thanh toán thế nào?]{level=senior}
Hai nhịp. Gần thời gian thực: job truy vấn giao dịch cho payment quá hạn chưa có kết quả, dùng chung hàm idempotent với IPN. Hằng ngày: nạp sao kê của cổng, FULL JOIN với payment thành công theo ngày giờ Việt Nam, phân loại khớp, mình thiếu, cổng thiếu, lệch tiền, giao dịch lạ; mỗi loại có quy trình xử lý. Sau đó đối soát tiền về: ghi settlement vào sổ cái, kiểm số dư tài khoản tiền cổng giữ hộ.
:::

:::interview[Làm sao test tích hợp thanh toán mà không phụ thuộc sandbox của cổng trong CI?]{level=senior}
Test chữ ký bằng bộ tham số và chữ ký mẫu cố định. Integration test với Testcontainers: tự ký bộ tham số IPN bằng khoá test và gọi thẳng endpoint, mỗi failure mode một kịch bản BDD (thành công, gửi lại, đồng thời, sai chữ ký, sai số tiền, tới muộn). API của cổng (tạo URL, truy vấn) đặt sau interface và giả lập bằng WireMock. Sandbox thật chỉ dùng cho smoke test thủ công hoặc nightly với tunnel.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| late notification | /leɪt ˌnoʊ.t̬ə.fəˈkeɪ.ʃən/ | thông báo tới muộn | "A late notification still records the payment, then triggers a refund if needed." |
| reconciliation | /ˌrek.ənˌsɪl.iˈeɪ.ʃən/ | đối soát | "Daily reconciliation compares the gateway statement with our payments." |
| settlement | /ˈset̬.əl.mənt/ | quyết toán, tiền về | "Settlement arrives the next day minus the gateway fee." |
| refund | /ˈriː.fʌnd/ | hoàn tiền | "Refunds go through an outbox with an idempotency key." |
| sandbox | /ˈsænd.bɑːks/ | môi trường thử | "We use the sandbox for smoke tests, not for CI." |
| failure mode | /ˈfeɪl.jər moʊd/ | kiểu hỏng | "I list every failure mode and how the design handles it." |
| statement | /ˈsteɪt.mənt/ | sao kê | "We load the gateway statement into a staging table every morning." |
| clearing account | /ˈklɪr.ɪŋ əˈkaʊnt/ | tài khoản trung gian | "The clearing account should drop back after each settlement." |
| rate limit | /reɪt ˈlɪm.ɪt/ | giới hạn tần suất | "The query job has its own rate limiter to stay under the gateway's limit." |
| smoke test | /smoʊk test/ | kiểm thử khói, chạy thử nhanh | "We run a manual smoke test against the sandbox before each release." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
