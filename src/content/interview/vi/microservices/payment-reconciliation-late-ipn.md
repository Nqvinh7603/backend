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

**Đối soát** là so dữ liệu của mình với cổng, vì **IPN có thể mất, tới muộn**. IPN thành công tới muộn vẫn **ghi nhận**, giữ chỗ khác hoặc **hoàn tự động**.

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

## 1. Ba lớp đối soát gồm gì?

Giống cuối ngày đếm két so với sổ bán hàng.

1. **Gần thời gian thực**: job lấy payment `PENDING` quá hạn, gọi API truy vấn của cổng; kết quả đi qua **cùng hàm cập nhật idempotent** với IPN.
2. **Hằng ngày**: nạp sao kê, so với payment theo ngày giờ Việt Nam, phân loại chỗ lệch.
3. **Settlement** (T+1, tiền về sau phí): ghi sổ kế toán kép.

## 2. IPN thành công tới sau khi ghế đã bán?

- Bỏ qua hay trả lỗi cho cổng **không làm tiền tự quay về**, chỉ để lại tiền treo.
- **Ghi nhận payment**, thử giữ ghế cùng hạng với giá đã chốt.
- Không được thì `REFUND_PENDING`, **hoàn tự động**, báo khách; có cảnh báo cho trạng thái này.

## 3. Làm cho trường hợp đó hiếm thế nào?

- **Hạn URL thanh toán ngắn hơn hạn giữ chỗ**: URL 15 phút, ghế 20 phút, để cổng tự từ chối trước khi ghế bị nhả.
- Job hết hạn hỏi cổng trước khi nhả ghế.

## Câu hỏi nối tiếp

- **Tiền lưu kiểu gì?** Số nguyên đơn vị nhỏ nhất (`BIGINT`) hoặc `NUMERIC`, không dùng `double`.
- **Sửa sai trong sổ cái thế nào?** Sổ chỉ ghi thêm; sửa bằng **bút toán đảo**, không UPDATE.
- **Bẫy:** "Có IPN và retry thì không cần đối soát." Chỉ đối soát mới bắt được "cổng đã thu mà mình chưa ghi".
