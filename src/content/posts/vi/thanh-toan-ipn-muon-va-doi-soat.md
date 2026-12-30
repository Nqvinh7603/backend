---
title: "Thanh toán sau khi tích hợp: IPN tới muộn, đối soát và bảng failure mode"
description: "Khách bị trừ 3 triệu ở phút 16, còn ghế thì đã bị nhả từ phút 15, và hệ thống lặng lẽ bỏ qua tin báo của cổng. Bài này xử lý tin báo tới muộn, tin báo không tới, đối soát cuối ngày, và một bảng các kiểu hỏng để viết test."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [payment-reconciliation, late-ipn, payment-testing, failure-modes, vnpay]
---

> Cụm bài **Tích hợp cổng thanh toán**: [1. Redirect, chữ ký và IPN](/posts/tich-hop-cong-thanh-toan-vnpay) · **2. IPN tới muộn, đối soát và failure mode**

:::summary
Cổng báo thành công thì tiền đã trừ thật, tới muộn mấy cũng phải ghi lại, rồi mới tính chuyện giữ được ghế hay phải hoàn tiền. Tin báo có thể không tới, nên cần thêm một job đi hỏi cổng. Cuối ngày so sổ của mình với sao kê, vì có những chỗ lệch mà hai cách kia không thấy được.
:::

::::sheet
### Xử lý IPN thành công tới sau khi booking hết hạn
**IPN** là thông báo kết quả cổng thanh toán gửi về server. IPN báo thành công nghĩa là khách đã bị trừ tiền, nên tới muộn vẫn phải ghi nhận.

```mermaid
flowchart TD
  A["IPN thành công tới muộn"] --> B["Ghi SUCCEEDED"]
  B --> C{"Còn ghế cùng hạng?"}
  C -->|"Có"| D["Giữ lại, booking PAID"]
  C -->|"Không"| E["REFUND_PENDING, hoàn tiền"]
```

### Đặt hạn URL thanh toán ngắn hơn hạn giữ ghế
URL thanh toán hết hạn trước khi ghế được nhả thì khách khó trả tiền cho một ghế đã mất.

- URL hết hạn ở phút 15, ghế giữ tới phút 20
- Hai mốc cùng tính từ lúc giữ ghế
- Cổng có 5 phút để xử lý chậm
- Còn payment `PENDING` thì hỏi cổng trước khi nhả ghế

### Kết hợp IPN với job truy vấn querydr
Kết quả chủ yếu tới qua IPN, còn job gọi `querydr` để hỏi các payment quá hạn. Cả hai gọi cùng hàm `apply` **idempotent**, nên kết quả trùng chỉ được xử lý một lần.

| Cách | Đánh đổi |
| --- | --- |
| Chỉ chờ IPN | Đơn giản, nhưng IPN có thể mất hẳn |
| Chỉ hỏi cổng | Khách chờ lâu, cổng giới hạn số lần hỏi |
| IPN và truy vấn | Ít sót kết quả, cần `apply` idempotent |

### Đối soát hằng ngày với sao kê của cổng thanh toán
**Đối soát** là so sao kê của cổng với các payment thành công cùng ngày theo giờ Việt Nam. `FULL JOIN` cho thấy giao dịch thiếu ở cả hai bên.

| Kết quả | Nghĩa |
| --- | --- |
| `NOT_PAID_HERE` | Cổng đã thu tiền, mình còn `PENDING` |
| `UNKNOWN_TO_US` | Cổng có giao dịch mình không tạo |
| `OURS_ONLY` | Mình ghi thành công, cổng không có |
| `AMOUNT_MISMATCH` | Số tiền hai bên khác nhau |

### Test IPN trên CI không cần sandbox
Test tự ký IPN bằng khoá thử rồi gọi thẳng endpoint. Mỗi **failure mode** có một test.

- IPN tới lần hai không đổi dòng nào, trả `02`
- Chữ ký sai thì lưu lại nội dung và trả `97`
- Booking hết hạn mà hết ghế thì chuyển `REFUND_PENDING`
- Hai IPN cùng lúc chỉ đổi trạng thái một lần

### Ghi nhớ
- IPN tới muộn thì ghi tiền trước, xử lý ghế sau.
- `UPDATE` có điều kiện trạng thái chặn việc xử lý IPN hai lần.
- `OURS_ONLY` nặng nhất vì có thể đã xuất vé mà chưa thu tiền.
- Thử IPN ở máy local cần URL công khai, ví dụ qua tunnel.
### Điểm phỏng vấn
- Vì sao có IPN rồi vẫn cần đối soát? → IPN và job truy vấn đều có thể sót giao dịch.
- Vì sao hạn URL ngắn hơn hạn giữ ghế? → Để khách không trả tiền sau khi ghế đã nhả.
- Test thanh toán không cần sandbox thế nào? → Test tự ký IPN bằng khoá thử.
### Lỗi thường gặp
- Chia ngày theo UTC trong khi sao kê theo giờ Việt Nam (+07).
- Bỏ qua IPN tới muộn vì booking `EXPIRED`, khách mất tiền.
- Job hết hạn nhả ghế khi khách còn thanh toán đang chờ.
::::

Hệ thống giữ ghế 15 phút. Khách mở trang thanh toán ở phút 13, tới phút 16 mới bị trừ 3.000.000 đồng, trong khi ghế đã được nhả ở phút 15 và người khác vừa đặt. Cổng gọi IPN báo thành công, handler thấy booking đang là `EXPIRED` nên bỏ qua. Log không có lỗi, khách mất tiền, không có vé, và cả đội chỉ biết khi khách gọi lên.

## Ghi nhận tiền khi IPN tới sau lúc booking hết hạn

**Tiền đã rời tài khoản của khách thì luôn ghi `SUCCEEDED` trước, dù booking đã hết hạn. Sau đó mới tính giữ lại ghế hay hoàn tiền.**

```java
@Transactional
public void apply(GatewayResult r) {
    int n = payments.markResult(r.txnRef(), r.status());          // WHERE status IN ('PENDING','EXPIRED')
    if (n == 0) return;                                           // đã xử lý: IPN trùng trả "02"
    if (!r.succeeded()) return;                                   // thanh toán thất bại: không có tiền để ghi nhận hay hoàn
    if (!bookings.markPaid(r.bookingId()))                        // booking đã EXPIRED
        payments.markRefundPending(r.txnRef());                   // + outbox hoàn tiền, key = txn_ref
}
```

| Tình huống | Kết quả |
| --- | --- |
| Booking hết hạn, còn ghế cùng hạng | `markPaid` giữ lại một ghế, khách có vé |
| Booking hết hạn, hết ghế | Payment sang `REFUND_PENDING`, một worker gọi hoàn tiền |
| IPN gửi hai lần | Điều kiện trạng thái trong `markResult` chỉ cho xử lý một lần |

## Đặt hạn URL thanh toán ngắn hơn hạn giữ ghế

**Cho URL thanh toán hết hạn trước khi nhả ghế, để khách không bắt đầu trả tiền được cho một ghế đã mất.**

| Mốc, tính từ lúc giữ ghế | Chuyện xảy ra |
| --- | --- |
| Phút 13 | Khách mở trang thanh toán, URL chỉ còn hạn 2 phút |
| Phút 15 | URL hết hạn, cổng có 5 phút để xử lý chậm |
| Phút 20 | Nhả ghế |

- Job hết hạn phải kiểm bảng `payment`. Còn lần thanh toán đang chờ thì hỏi cổng, cổng xác nhận chưa trả tiền mới nhả ghế.
- Đếm số IPN thành công tới sau khi booking hết hạn và đặt cảnh báo. Con số này khác 0 thì xem lại các mốc giờ.

## Hỏi kết quả bằng API querydr khi không nhận được IPN

**IPN có thể mất hẳn, nên cần thêm một job hỏi cổng về những payment quá hạn mà chưa có câu trả lời.**

Ví dụ endpoint ngừng chạy đúng lúc cổng gọi, hoặc đổi tên miền mà quên báo. VNPay có API `querydr` để hỏi theo từng `txn_ref`:

```java
@Scheduled(fixedDelay = 60_000)
void reconcilePending() {
    List<Payment> batch = tx.execute(s -> payments.lockStale(50));  // FOR UPDATE SKIP LOCKED, set last_queried_at
    for (Payment p : batch) {                                     // gọi mạng SAU khi commit, không giữ khoá
        rateLimiter.acquire();                                    // tôn trọng hạn mức của cổng
        gateway.queryDr(p.txnRef()).ifPresent(paymentService::apply);
    }
}
```

Kết quả đi vào đúng hàm `apply`, nên IPN và job tới cùng lúc cũng chỉ một bên đổi được trạng thái.

```mermaid
flowchart TD
  A["IPN từ cổng"] --> C["apply idempotent"]
  B["Job querydr định kỳ"] --> C
  C --> D["Ghi SUCCEEDED"]
  D --> E{"Booking còn hạn?"}
  E -- "có" --> F["PAID"]
  E -- "không" --> G["Giữ lại chỗ hoặc REFUND_PENDING"]
  H["Đối soát hằng ngày"] -.-> D
```

Vẫn giữ IPN làm đường chính, vì cổng giới hạn số lần hỏi và khách phải chờ tới lượt job chạy mới thấy vé.

## Đối soát hằng ngày với sao kê của cổng thanh toán

**Mỗi ngày, `FULL JOIN` sao kê của cổng với các payment thành công của mình để thấy chỗ thiếu ở cả hai bên.**

| Lệch | Nên làm |
| --- | --- |
| Cổng đã thu, mình còn `PENDING` | Chạy `apply` với dữ liệu sao kê, rồi tìm vì sao IPN lẫn job đều sót |
| Cổng có giao dịch mình không tạo | Báo động, có thể cấu hình nhầm merchant hoặc lộ khoá |
| Lệch số tiền | Khoá đơn lại để kiểm |
| Mình ghi thành công, cổng không có | Nặng nhất, vé có thể đã xuất cho người chưa trả tiền |

Sao kê chia ngày theo giờ Việt Nam, nên lọc bằng khoảng giờ ghi rõ múi: `paid_at >= '2026-11-18 00:00+07' AND paid_at < '2026-11-19 00:00+07'`. Có sổ cái ghi kép thì đối chiếu thêm một lượt, xem [bài booking và ledger](https://steelreed.com/posts/dat-ve-may-bay-booking-ledger-lich-su/).

## Viết test cho từng failure mode của thanh toán

**Test tự ký IPN bằng một khoá thử rồi gọi thẳng endpoint. Đừng để CI phụ thuộc vào sandbox của cổng, vì có lúc không truy cập được.**

Bảng này là danh sách để viết test, và để tra khi có sự cố:

| Chuyện xảy ra | Hệ thống phải làm |
| --- | --- |
| IPN tới hai lần | lần sau không đổi dòng nào, trả `02` |
| Hai IPN cùng lúc | đúng một lần chuyển trạng thái |
| Chữ ký sai | lưu lại nguyên văn, trả `97` |
| IPN thành công, booking đã hết hạn | giữ lại ghế, không được thì `REFUND_PENDING` |
| IPN không tới | job `querydr` tìm ra |
| Database lỗi lúc nhận IPN | trả `99` để cổng gọi lại |

## Bài tập

### Bài 1: Đối soát lệch các giao dịch từ 00:00 tới 07:00

Mỗi sáng job đối soát báo vài chục giao dịch chỉ có ở mình (`OURS_ONLY`), và đúng chừng đó giao dịch chỉ có ở cổng (`UNKNOWN_TO_US`). Tất cả nằm trong khoảng 00:00 tới 07:00. Kế toán kiểm tay thì khớp hết. AI đề xuất bỏ qua khi lệch dưới 50 giao dịch. Bạn nghĩ sao?

::::deep[Lời giải Bài 1]
Bảy tiếng đúng bằng khoảng cách giữa giờ Việt Nam và UTC. Câu truy vấn dùng `paid_at::date`, cắt ngày theo múi giờ của session là UTC, nên giao dịch từ nửa đêm tới 7 giờ sáng bị tính vào hôm trước.

Sửa: lọc bằng khoảng `+07` như trong bài. Giao dịch sát nửa đêm thì so thêm với sao kê của ngày bên cạnh trước khi kết luận. Đừng đặt ngưỡng bỏ qua, vì hôm nào lệch thật 30 giao dịch thì bạn cũng không biết.
::::

### Bài 2: Khách thanh toán hai lần ở hai tab

Khách mở hai tab, bấm thanh toán ở cả hai, và cả hai lần đều bị trừ tiền. Làm sao để không bán trùng và không giữ tiền thừa của khách?

::::deep[Lời giải Bài 2]
Ngăn từ đầu bằng unique index trên `booking_id` với điều kiện `status = 'PENDING'`. Tab thứ hai nhận lại URL của lần thanh toán đang chờ, thay vì tạo lần mới.

Vẫn còn một trường hợp bị trừ tiền hai lần. URL cũ hết hạn, khách tạo lần mới, rồi cả hai đều thành công. Khi đó `apply` ghi nhận tiền của lần thứ hai, thấy booking đã `PAID` nên chuyển payment này sang `REFUND_PENDING`. Worker hoàn tiền dùng `txn_ref` làm idempotency key, để không hoàn hai lần.
::::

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
| clearing account | /ˈklɪr.ɪŋ əˈkaʊnt/ | tài khoản trung gian | "The clearing account should return to zero after each settlement." |
| rate limit | /reɪt ˈlɪm.ɪt/ | giới hạn tần suất | "The query job has its own rate limiter to stay under the gateway's limit." |
| smoke test | /smoʊk test/ | kiểm thử khói, chạy thử nhanh | "We run a manual smoke test against the sandbox before each release." |
