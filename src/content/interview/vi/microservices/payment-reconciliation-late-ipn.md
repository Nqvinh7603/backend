---
title: "Thiết kế đối soát thanh toán thế nào, và xử lý IPN tới muộn sau khi đơn đã hết hạn ra sao?"
level: senior
access: pro
order: 220
tags: [payment, reconciliation, ledger, ipn]
posts: [thanh-toan-ipn-muon-va-doi-soat, tich-hop-cong-thanh-toan-vnpay]
related: [payment-ipn-vs-return-url, distributed-scheduled-jobs-quartz-shedlock, idempotency-key-external-call-timeout]
---

## Trả lời ngắn

Đối soát là so dữ liệu của mình (payment, sổ cái) với dữ liệu của cổng (sao kê, tiền về) để tìm chỗ lệch; cần vì IPN có thể mất, tới muộn, hoặc code có bug. Thiết kế hai nhịp: job truy vấn giao dịch treo gần thời gian thực, và so sao kê hằng ngày, sau đó đối soát settlement. IPN thành công tới muộn thì vẫn ghi nhận vì tiền là thật, thử giữ chỗ khác, không được thì hoàn tiền tự động, và thiết kế để trường hợp này hiếm.

## Giải thích sâu

### Ba lớp

1. **Gần thời gian thực**: job lấy lô payment PENDING quá hạn bằng `FOR UPDATE SKIP LOCKED`, cập nhật `last_queried_at` rồi commit trước khi gọi mạng; gọi API truy vấn qua rate limiter; kết quả đi qua cùng hàm apply idempotent với IPN.
2. **Hằng ngày**: nạp sao kê, FULL JOIN với payment thành công theo ngày giờ Việt Nam (chú ý múi giờ), phân loại: khớp, mình thiếu, cổng thiếu, lệch tiền, giao dịch lạ; mỗi loại có quy trình.
3. **Settlement** (T+1, sau phí và hoàn): ghi bút toán kép: Nợ ngân hàng phần thực nhận, Nợ chi phí phí cổng, Có tài khoản tiền cổng giữ hộ. Số dư tài khoản giữ hộ phải bằng phần chưa chuyển.

### IPN thành công tới sau khi ghế đã bán

Ghi nhận payment, thử giữ ghế cùng hạng với giá đã chốt; không được thì `REFUND_PENDING` và hoàn tự động; báo khách cả hai trường hợp; có metric và cảnh báo cho `REFUND_PENDING`. Làm cho hiếm:
- Hạn URL thanh toán (`vnp_ExpireDate`) ngắn hơn hạn giữ chỗ (URL 15 phút, ghế 20 phút), để cổng tự từ chối trước khi ghế bị nhả.
- Job hết hạn không nhả booking còn payment mở; hỏi cổng trước khi nhả.

### Điều tra "trả tiền rồi mà web báo thất bại"

Tra `gateway_callback` theo txn_ref: IPN có tới không, chữ ký hợp lệ không, mình trả mã gì (97: lệch encode khi ký, 04: lệch đơn vị). Song song gọi API truy vấn để biết sự thật phía cổng; cuối cùng kiểm trang return có hỏi lại backend không.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Tiền lưu kiểu gì?" → số nguyên đơn vị nhỏ nhất (`BIGINT`) hoặc `NUMERIC`, không dùng `double`.
- Ý Senior: sổ cái chỉ append, sửa sai bằng bút toán đảo, không UPDATE.
- Đối soát có dashboard số lệch theo loại và tuổi lệch; lệch không được xử lý trong SLA thì báo động.
- **Hiểu lầm thường gặp:** đã có IPN và retry thì không cần đối soát. Chỉ đối soát mới bắt được "cổng đã thu mà mình chưa ghi".
