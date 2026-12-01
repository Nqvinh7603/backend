---
title: "Thiết kế đối soát thanh toán thế nào, và xử lý IPN tới muộn sau khi đơn đã hết hạn ra sao?"
level: senior
access: pro
order: 540
subtopic: integrations
tags: [payment, reconciliation, ledger, ipn]
posts: [thanh-toan-ipn-muon-va-doi-soat, tich-hop-cong-thanh-toan-vnpay]
related: [payment-ipn-vs-return-url, distributed-scheduled-jobs-quartz-shedlock, idempotency-key-external-call-timeout]
quiz:
  question: "Đơn giữ chỗ 15 phút đã hết hạn và nhả ghế; 20 phút sau IPN báo thanh toán thành công mới tới. Xử lý đúng là gì?"
  options:
    - "Bỏ qua IPN vì đơn đã hết hạn, tiền sẽ tự quay về khách"
    - "Vẫn ghi nhận, giữ chỗ khác hoặc hoàn tiền tự động"
    - "Trả lỗi cho cổng để cổng tự huỷ giao dịch của khách"
    - "Ghi nhận rồi cấp lại đúng ghế cũ dù đã bán cho người khác"
  answer: 1
  why: "Tiền của khách là thật, nên IPN thành công luôn được ghi nhận; sau đó giữ chỗ khác hoặc hoàn tự động. Bỏ qua hay trả lỗi không làm tiền tự quay về, chỉ để lại tiền treo."
---

## Trả lời ngắn

**Đối soát** là so dữ liệu của mình (payment, sổ cái) với dữ liệu của cổng (sao kê, tiền về) để tìm chỗ lệch; cần vì **IPN có thể mất, tới muộn, hoặc code có bug**. IPN thành công tới muộn thì **vẫn ghi nhận** vì tiền là thật, thử giữ chỗ khác, không được thì **hoàn tiền tự động**.

```mermaid
flowchart TD
  R["Đối soát ba lớp"] -->|"gần thời gian thực"| J["Job truy vấn PENDING quá hạn"]
  R -->|"hằng ngày"| S["Sao kê FULL JOIN payment"]
  R -->|"T+1"| T["Settlement, bút toán kép"]
  J --> A["Hàm apply idempotent"]
  I["IPN, kể cả tới muộn"] --> A
```

**3 ý phải nói:**

1. Đối soát vì **IPN có thể mất, tới muộn, hoặc code có bug**; kết quả truy vấn đi qua **cùng hàm apply idempotent** với IPN.
2. Ba lớp: **job truy vấn** giao dịch treo (commit trước khi gọi mạng), **so sao kê hằng ngày**, **đối soát settlement**.
3. IPN thành công tới muộn: **vẫn ghi nhận**, giữ chỗ khác hoặc **hoàn tự động**; **hạn URL ngắn hơn hạn giữ chỗ** để hiếm xảy ra.

## 1. Ba lớp đối soát gồm gì?

1. **Gần thời gian thực**: job lấy lô payment PENDING quá hạn bằng `FOR UPDATE SKIP LOCKED`, cập nhật `last_queried_at` rồi **commit trước khi gọi mạng**; gọi API truy vấn qua rate limiter; kết quả đi qua **cùng hàm apply idempotent** với IPN.
2. **Hằng ngày**: nạp sao kê, FULL JOIN với payment thành công theo **ngày giờ Việt Nam** (chú ý múi giờ); phân loại: khớp, mình thiếu, cổng thiếu, lệch tiền, giao dịch lạ; mỗi loại có quy trình.
3. **Settlement** (T+1, sau phí và hoàn): ghi bút toán kép.

```text
Nợ  Ngân hàng            (thực nhận)
Nợ  Chi phí phí cổng
Có  Tiền cổng giữ hộ
→ số dư "tiền cổng giữ hộ" = phần chưa chuyển về
```

## 2. IPN thành công tới sau khi ghế đã bán?

- **Ghi nhận payment**, thử giữ ghế cùng hạng với giá đã chốt.
- Không được → `REFUND_PENDING`, **hoàn tự động**; báo khách cả hai trường hợp.
- Có metric và cảnh báo cho `REFUND_PENDING`.

## 3. Làm cho trường hợp đó hiếm thế nào?

- **Hạn URL thanh toán** (`vnp_ExpireDate`) **ngắn hơn hạn giữ chỗ**: URL 15 phút, ghế 20 phút, để cổng tự từ chối trước khi ghế bị nhả.
- Job hết hạn **không nhả booking còn payment mở**; hỏi cổng trước khi nhả.

## 4. Điều tra "trả tiền rồi mà web báo thất bại"?

1. Tra `gateway_callback` theo `txn_ref`: IPN có tới không, chữ ký hợp lệ không, mình trả mã gì (**97**: lệch encode khi ký, **04**: lệch đơn vị).
2. Song song gọi **API truy vấn** để biết sự thật phía cổng.
3. Kiểm trang return có **hỏi lại backend** không.

## Câu hỏi nối tiếp

- **Tiền lưu kiểu gì?** Số nguyên đơn vị nhỏ nhất (`BIGINT`) hoặc `NUMERIC`, không dùng `double`.
- **Sửa sai trong sổ cái thế nào?** Sổ cái chỉ append; sửa bằng **bút toán đảo**, không UPDATE.
- **Bẫy:** "Có IPN và retry thì không cần đối soát." Chỉ đối soát mới bắt được "cổng đã thu mà mình chưa ghi".

::::deep[Vận hành đối soát]
Dashboard hiện **số lệch theo loại và theo tuổi** (lệch bao nhiêu ngày chưa xử lý). Mỗi loại có owner và SLA, ví dụ "mình thiếu" phải xử lý trong 1 ngày làm việc. Lệch quá SLA thì báo động. Vì sao commit trước khi gọi mạng ở job truy vấn: giữ transaction và row lock trong lúc chờ API ngoài sẽ chặn IPN đang tới cho cùng payment, và làm cạn connection pool.
::::
