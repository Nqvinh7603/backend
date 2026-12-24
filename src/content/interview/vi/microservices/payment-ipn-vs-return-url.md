---
title: "Tích hợp cổng thanh toán: IPN khác return URL thế nào và handler IPN cần kiểm tra gì?"
level: mid
access: pro
order: 530
subtopic: integrations
tags: [payment, ipn, vnpay, security]
posts: [tich-hop-cong-thanh-toan-vnpay, idempotency-kafka-va-ipn-thanh-toan]
related: [webhook-handler-security-ordering, payment-reconciliation-late-ipn, kafka-dual-write-outbox]
quiz:
  question: "Khách thanh toán xong, trình duyệt quay về return URL với tham số báo thành công, nhưng IPN chưa tới. Backend nên làm gì với đơn?"
  options:
    - "Chỉ dùng để hiển thị; đổi trạng thái đơn khi IPN có chữ ký tới"
    - "Đánh dấu đã thanh toán ngay vì return URL đến từ cổng thanh toán"
    - "Đánh dấu đã thanh toán nếu số tiền trên return URL khớp với đơn"
    - "Đánh dấu đã thanh toán rồi bỏ qua IPN tới sau vì đã có kết quả"
  answer: 0
  why: "Tham số return URL đi qua trình duyệt nên sửa được, và nhiều người đóng tab trước khi quay về. IPN server-to-server có chữ ký mới là nguồn sự thật để cập nhật đơn."
  wrong:
    - "Return URL do trình duyệt của khách gọi, không phải cổng. Khách tự gõ URL với tham số thành công cũng được."
    - "Số tiền trên URL cũng do trình duyệt gửi nên sửa được. Khớp số tiền không chứng minh đã trả tiền."
    - "IPN mới là nguồn sự thật. Bỏ qua nó thì một đơn được đánh dấu nhờ URL giả sẽ không bao giờ bị phát hiện."
---

## Trả lời ngắn

**IPN** là callback **server gọi server, có chữ ký**: **nguồn sự thật**. **Return URL** đi qua trình duyệt, **sửa được**, có thể **không tới**: **chỉ để hiển thị**.

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant S as Backend
  participant P as Cổng thanh toán
  S->>B: Redirect, số tiền ký HMAC
  B->>P: Khách trả tiền
  P->>S: IPN có chữ ký, nguồn sự thật
  S-->>P: Mã 00, ngừng gửi lại
  P-->>B: Return URL, chỉ hiển thị
```

**3 ý phải nói:**

1. Chỉ IPN được đổi trạng thái đơn.
2. Backend tính số tiền, ký HMAC.
3. Handler IPN kiểm đủ rồi mới cập nhật.

## 1. Vì sao không tin return URL?

Giống khách tự cầm tờ "đã thanh toán" về quầy: giấy sửa được. Thu ngân tin tin nhắn ngân hàng gửi thẳng (IPN).

- Tham số return URL đi qua trình duyệt, người dùng sửa được.
- Nhiều người đóng tab trước khi quay về, nên return URL có thể không bao giờ tới.
- Trang return hỏi lại backend, hiện "đang xác nhận".

## 2. Vì sao backend tính số tiền?

Frontend nằm trong tay người dùng: sửa request để trả **1.000đ cho vé 6 triệu** chỉ mất vài giây. Backend tính từ DB, ký **HMAC** (chữ ký bằng khoá bí mật) vào URL; cổng kiểm chữ ký nên số tiền không sửa được.

## 3. Handler IPN kiểm theo thứ tự nào? (mã kiểu VNPay)

1. **Lưu nguyên văn** callback.
2. Chữ ký sai → `97`. Không thấy giao dịch → `01`.
3. Số tiền lệch (VNPay nhân 100) → `04`. Đã chốt trước đó → `02`.
4. **UPDATE có điều kiện** trạng thái → `00`.
5. Lỗi hệ thống → `99` để cổng gửi lại.

## Câu hỏi nối tiếp

- **Handler nên làm nhiều không?** Không: chỉ đổi trạng thái và trả lời nhanh; email, xuất vé đi qua outbox.
- **So chữ ký thế nào?** So trong thời gian hằng (`MessageDigest.isEqual`) để tránh lộ qua thời gian phản hồi.
- **Bẫy:** "Cập nhật đơn thành công khi trình duyệt về return URL." Tham số sửa được, và nhiều người không bao giờ quay về.
