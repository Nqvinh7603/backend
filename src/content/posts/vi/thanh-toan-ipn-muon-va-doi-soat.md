---
title: "Thanh toán sau khi tích hợp: IPN tới muộn, đối soát và bảng failure mode"
description: "Phần vận hành của tích hợp cổng thanh toán kiểu VNPay: case study IPN thành công tới sau khi đã nhả chỗ, job truy vấn giao dịch, đối soát sao kê với DB và sổ cái, test trên sandbox theo BDD, và bảng failure mode đầy đủ."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [payment-reconciliation, late-ipn, payment-testing, failure-modes, vnpay]
---

> Cụm bài **Tích hợp cổng thanh toán**: [1. Redirect, chữ ký và IPN](/posts/tich-hop-cong-thanh-toan-vnpay) · **2. IPN tới muộn, đối soát và failure mode**

Tích hợp "chạy được" rồi vẫn còn IPN tới muộn, IPN không tới, và số liệu lệch với cổng. Bài này xử lý IPN muộn, thiết kế đối soát và test mọi failure mode. Nên đọc trước: [phần 1](/posts/tich-hop-cong-thanh-toan-vnpay), và [bài booking và ledger](/posts/dat-ve-may-bay-booking-ledger-lich-su) cho phần sổ cái.

:::summary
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

- **IPN** thành công tới muộn vẫn là tiền thật: luôn ghi `SUCCEEDED`, rồi giữ lại chỗ hoặc chuyển `REFUND_PENDING`.
- Làm nó hiếm: hạn URL 15 phút, giữ chỗ 20 phút; không nhả booking còn payment đang mở.
- IPN là đường chính, job `querydr` là lưới an toàn; cả hai vào cùng hàm `apply` **idempotent**.
- **Đối soát** hằng ngày: `FULL JOIN` sao kê với payment, ra 5 loại; `OURS_ONLY` nặng nhất.
- Bẫy hay gặp: cắt ngày đối soát theo UTC trong khi sao kê theo giờ Việt Nam (+07).

**Đọc tiếp nếu:** bạn đã nối xong cổng thanh toán và sắp lên production.
:::

::::sheet
### IPN tới sau khi đã nhả chỗ
Khách bị trừ tiền ở phút 16, job đã nhả ghế ở phút 15. **IPN** (thông báo kết quả từ cổng) thành công tới muộn vẫn là **tiền thật**: không bao giờ bỏ qua.

```mermaid
flowchart TD
  A["IPN thành công tới muộn"] --> B["Ghi SUCCEEDED"]
  B --> C{"Còn ghế cùng hạng?"}
  C -->|"Có"| D["Giữ lại, booking PAID"]
  C -->|"Không"| E["REFUND_PENDING, hoàn tiền"]
```

### Làm cho nó hiếm
Đặt khoảng thời gian sao cho trường hợp này hiếm, rồi xử lý đúng khi nó vẫn xảy ra.

- Hạn URL ngắn hơn hạn giữ chỗ: 15 so với 20 phút
- Job hết hạn **không** nhả booking còn payment `PENDING`
- Hỏi cổng trước khi nhả chỗ
- Đệm 5 phút cho cổng xử lý chậm

### IPN và truy vấn giao dịch
**IPN là đường chính**, job truy vấn (`querydr`) là lưới an toàn: chỉ hỏi payment quá hạn chưa có kết quả. Cả hai đổ vào cùng hàm **`apply` idempotent**, nên trùng lặp vô hại.

| Cách | Đánh đổi |
| --- | --- |
| Chỉ chờ IPN | Rẻ, nhưng IPN có thể mất hẳn |
| Chỉ hỏi cổng | Chắc, tốn request, bị giới hạn |
| IPN + truy vấn | Cân bằng, cần `apply` idempotent |

### Đối soát hằng ngày
Nạp sao kê của cổng, `FULL JOIN` với payment thành công cùng ngày **theo giờ Việt Nam**, để thấy chỗ thiếu ở cả hai phía.

| Kết quả | Nghĩa |
| --- | --- |
| `NOT_PAID_HERE` | Cổng đã thu, mình còn `PENDING` |
| `UNKNOWN_TO_US` | Cổng có giao dịch mình không tạo |
| `OURS_ONLY` | Mình ghi thành công, cổng không có |
| `AMOUNT_MISMATCH` | Lệch số tiền |

### Test không phụ thuộc sandbox
Sandbox chỉ để thử bằng tay. CI **tự ký IPN** bằng khoá test, gọi thẳng endpoint, mỗi failure mode một kịch bản BDD trên Testcontainers PostgreSQL.

- IPN tới hai lần: không dòng nào đổi, trả `02`
- Chữ ký sai: trả `97`, lưu callback
- Booking đã hết hạn: `REFUND_PENDING`
- Hai IPN đồng thời: đúng một lần chuyển trạng thái

### Ghi nhớ
- IPN thành công tới muộn: ghi tiền, rồi giữ chỗ hoặc hoàn.
- Conditional update là trọng tài, unique constraint là lưới cuối.
- `OURS_ONLY` nghiêm trọng nhất: có thể xuất vé không thu tiền.
- IPN cần URL công khai: dùng tunnel hoặc staging.
### Điểm phỏng vấn
- Vì sao cần đối soát dù có IPN? → IPN có thể mất, trùng, hoặc sai.
- Vì sao hạn URL ngắn hơn hạn giữ chỗ? → Khách không trả được sau khi chỗ đã nhả.
- Test thanh toán không cần sandbox thế nào? → Tự ký IPN bằng khoá test.
### Lỗi thường gặp
- Cắt ngày đối soát theo UTC, sao kê theo giờ Việt Nam (+07).
- Bỏ qua IPN muộn vì booking đã `EXPIRED`: khách mất tiền.
- Job hết hạn nhả chỗ mà không biết có thanh toán đang dở.
::::

## 1. Vấn đề

Giữ ghế 15 phút. Khách mở cổng phút 13, bị trừ tiền phút 16, nhưng job đã nhả ghế ở phút 15 cho người khác. IPN tới, handler thấy booking `EXPIRED` và bỏ qua: **khách mất 3.000.000đ**, không ai biết.

## 2. Ý chính

IPN là thư báo của ngân hàng; job truy vấn là gọi điện hỏi khi thư chưa tới; đối soát là cuối ngày so sổ với sao kê.

| Lớp chống IPN muộn | Làm gì |
| --- | --- |
| 1. Ngăn từ đầu | `vnp_ExpireDate` 15 phút, giữ ghế 20 phút; job hết hạn bỏ qua booking còn payment `PENDING` |
| 2. Hỏi trước khi nhả | chỉ nhả khi cổng xác nhận chưa trả |
| 3. IPN muộn vẫn tới | ghi `SUCCEEDED`; còn ghế cùng hạng thì `PAID`, không thì `REFUND_PENDING` |

Thêm metric "IPN thành công cho booking đã hết hạn": khác 0 là các khoảng thời gian đặt sai. Kỹ sư làm cho nó **hiếm** và **không bao giờ im lặng**.

### 2.1 Đối soát ra những loại nào?

| Kết quả | Nghĩa | Xử lý |
| --- | --- | --- |
| `MATCHED` | khớp | không làm gì |
| `NOT_PAID_HERE` | cổng đã thu, mình còn `PENDING`/`EXPIRED` | chạy `apply` bằng dữ liệu sao kê, điều tra |
| `UNKNOWN_TO_US` | cổng có giao dịch mình không tạo | báo động: sai merchant, lộ khoá |
| `OURS_ONLY` | mình ghi thành công, cổng không có | nặng nhất: có thể đã xuất vé không thu tiền |
| `AMOUNT_MISMATCH` | lệch số tiền | khoá đơn, điều tra |

### 2.2 Chờ IPN hay hỏi cổng?

Cả hai. IPN có thể mất hẳn (endpoint chết, URL sai sau đổi domain), nên job hỏi cổng cho payment quá hạn. Trùng lặp vô hại vì cả hai vào cùng hàm `apply`.

## 3. Trong Java

```java
@Scheduled(fixedDelay = 60_000)
void reconcilePending() {
    List<Payment> batch = tx.execute(s -> payments.lockStale(50));  // FOR UPDATE SKIP LOCKED, set last_queried_at
    for (Payment p : batch) {                                     // gọi mạng SAU khi commit, không giữ khoá
        rateLimiter.acquire();                                    // tôn trọng hạn mức của cổng
        gateway.queryDr(p.txnRef()).ifPresent(paymentService::apply);
    }
}

@Transactional
public void apply(GatewayResult r) {
    int n = payments.markResult(r.txnRef(), r.status());          // WHERE status IN ('PENDING','EXPIRED')
    if (n == 0) return;                                           // đã xử lý: IPN trùng trả "02"
    if (!r.succeeded()) return;                                   // thanh toán thất bại: không có tiền để ghi nhận hay hoàn
    if (!bookings.markPaid(r.bookingId()))                        // booking đã EXPIRED
        payments.markRefundPending(r.txnRef());                   // + outbox hoàn tiền, key = txn_ref
}
```

Đối soát lọc ngày bằng `paid_at >= '2026-11-18 00:00+07' AND paid_at < '2026-11-19 00:00+07'`, không dùng `paid_at::date`.

## 4. Làm việc với AI

**Giao cho AI:** truy vấn `FULL JOIN` đối soát, kịch bản BDD cho IPN, test CI tự ký IPN bằng khoá test (không phụ thuộc sandbox).

**Tự kiểm trong code AI viết:**

- [ ] Handler IPN không bỏ qua IPN thành công khi booking đã hết hạn.
- [ ] Job hết hạn không nhả booking còn payment `PENDING`.
- [ ] IPN và job truy vấn gọi cùng một hàm `apply` có conditional update.
- [ ] Đối soát lọc ngày theo `+07`, không theo `::date`.

## 5. Bài tập

### Bài 1: Đối soát sáng nào cũng báo lệch

Mỗi sáng, job đối soát báo vài chục `OURS_ONLY` và đúng chừng đó `UNKNOWN_TO_US`, toàn giao dịch từ 00:00 đến 07:00. Tài chính kiểm tay thì khớp. AI đề xuất "bỏ qua lệch dưới 50 giao dịch". Chẩn đoán và sửa.

::::deep[Lời giải Bài 1]
Sao kê chia ngày theo giờ Việt Nam, còn truy vấn dùng `paid_at::date` cắt theo múi của session (UTC). Giao dịch 00:00–07:00 giờ Việt Nam rơi sang "hôm trước" ở phía mình.

Sửa: lọc bằng khoảng `+07` tường minh, và so thêm sao kê ngày kế bên cho giao dịch sát nửa đêm trước khi kết luận `OURS_ONLY`. Không đặt ngưỡng bỏ qua: nó che luôn lệch thật.
::::

### Bài 2: Hai tab cùng thanh toán

Khách mở hai tab, bấm thanh toán ở cả hai, cả hai lần đều bị trừ tiền. Thiết kế để không bán trùng và không giữ tiền thừa.

::::deep[Lời giải Bài 2]
- Mỗi booking tối đa **một** payment `PENDING`: tab thứ hai nhận lại URL cũ (unique partial index trên `booking_id WHERE status = 'PENDING'`).
- Nếu vẫn có hai lần thành công (URL cũ hết hạn, tạo lần thử mới), lần thứ hai: `apply` thấy booking đã `PAID`, chuyển payment sang `REFUND_PENDING`, outbox hoàn tiền với idempotency key = `txn_ref`.
::::

## Tóm tắt

- IPN thành công tới muộn vẫn ghi `SUCCEEDED`, rồi giữ lại chỗ hoặc hoàn tiền.
- Hạn URL ngắn hơn hạn giữ chỗ; không nhả booking còn payment mở.
- IPN và job truy vấn cùng vào một hàm `apply` idempotent.
- Đối soát `FULL JOIN` ra 5 loại; `OURS_ONLY` nặng nhất.
- Lọc ngày bằng khoảng `+07`, không dùng `::date`.

Đọc thêm: [Tích hợp cổng thanh toán VNPay](/posts/tich-hop-cong-thanh-toan-vnpay).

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
