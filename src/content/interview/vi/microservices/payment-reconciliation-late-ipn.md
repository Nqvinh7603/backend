---
title: "Thiết kế đối soát thanh toán thế nào, và xử lý IPN tới muộn sau khi đơn đã hết hạn ra sao?"
level: senior
access: max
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
  wrong:
    - "Cổng đã trừ tiền thật và không tự hoàn. Bỏ qua thì khách mất tiền mà không nhận được gì."
    - "IPN chỉ thông báo việc đã xong. Trả lỗi chỉ làm cổng gửi lại IPN, giao dịch không bị huỷ."
    - "Ghế đó đã thuộc về người khác, cấp lại là một ghế hai chủ. Chỉ có thể giữ ghế khác hoặc hoàn tiền."
---

## Trả lời ngắn

Đối soát là so dữ liệu của mình với cổng, vì IPN có thể mất hoặc tới muộn. IPN thành công tới muộn vẫn phải ghi nhận, rồi giữ chỗ khác hoặc hoàn tiền.

```mermaid
flowchart TD
  R["Đối soát ba lớp"] -->|"gần thời gian thực"| J["Job truy vấn PENDING quá hạn"]
  R -->|"hằng ngày"| S["Sao kê FULL JOIN payment"]
  R -->|"T+1"| T["Settlement, bút toán kép"]
  J --> A["Hàm apply idempotent"]
  I["IPN, kể cả tới muộn"] --> A
```

**3 ý phải nói:**

1. Tiền khách là thật.
2. Ba lớp đối soát.
3. Hạn URL ngắn hơn hạn giữ chỗ.

## 1. Ba lớp đối soát thanh toán

Lớp đầu xử lý payment quá hạn còn `PENDING`. Khách bỏ ngang hay IPN bị lạc thì phải hỏi cổng mới biết. Job định kỳ lấy những payment này, gọi API truy vấn rồi dùng chung hàm cập nhật với IPN. Hàm đó idempotent nên hai bên tới cùng lúc chỉ ghi một lần.

Lớp thứ hai chạy hằng ngày: `FULL JOIN` sao kê của cổng với bảng payment theo giờ Việt Nam để thấy bên nào thiếu, số nào lệch. Lớp thứ ba là settlement ở T+1, lúc tiền đã trừ phí về tài khoản, ghi sổ bằng bút toán kép.

## 2. Xử lý IPN tới muộn khi ghế đã bán

Bỏ qua IPN hay trả lỗi thì tiền khách cũng không tự quay về. Thứ tự xử lý:

1. Ghi nhận payment.
2. Thử giữ ghế khác cùng hạng với giá đã chốt.
3. Hết ghế thì chuyển `REFUND_PENDING`, hoàn tự động và báo khách.

Đơn nằm lâu ở `REFUND_PENDING` phải có cảnh báo.

## 3. Hạn URL thanh toán ngắn hơn hạn giữ ghế

Ví dụ URL hạn 15 phút, ghế giữ 20 phút, nhờ đó cổng từ chối thanh toán trước khi ghế bị nhả. Đơn còn payment đang mở thì job nhả ghế hỏi cổng trước. IPN muộn sẽ hiếm, nhưng vẫn phải có code xử lý.

## Câu hỏi nối tiếp

- **Tiền lưu kiểu gì?** `BIGINT` theo đơn vị nhỏ nhất hoặc `NUMERIC`, không dùng `double`.
- **Sửa sai trong sổ cái thế nào?** Ghi thêm bút toán đảo, không UPDATE.
- **Bẫy:** Bỏ đối soát thì không ai biết khoản cổng đã thu mà mình chưa ghi, tới khi khách gọi.
