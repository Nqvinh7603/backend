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

IPN là cổng gọi thẳng server, có chữ ký; đơn chỉ đổi trạng thái theo nó. Return URL đi qua trình duyệt, sửa được, có thể không tới, chỉ để hiển thị.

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

## 1. Return URL chỉ dùng để hiển thị kết quả

Khách trả tiền rồi tắt tab thì trình duyệt không quay về. Nếu code đổi trạng thái đơn ở trang return thì đơn này mãi chưa thanh toán. Trang đó mà không kiểm chữ ký thì ai cũng gõ được URL báo thành công.

Trang return chỉ hỏi backend trạng thái đơn, IPN chưa tới thì hiện "đang xác nhận".

## 2. Tính số tiền ở backend và ký HMAC

Request từ frontend sửa được trong vài giây, nên đừng nhận số tiền từ đó. Backend lấy giá trong DB, đưa vào URL thanh toán rồi ký HMAC, tức chữ ký tạo bằng khoá bí mật chung với cổng. Sửa số tiền thì chữ ký không khớp, cổng từ chối.

## 3. Thứ tự kiểm tra trong handler IPN

Mã dưới đây theo kiểu VNPay:

1. Lưu nguyên văn callback.
2. Chữ ký sai trả `97`, không thấy giao dịch trả `01`.
3. Số tiền lệch trả `04`. VNPay gửi số tiền đã nhân 100, nhớ đổi trước khi so.
4. Giao dịch đã chốt từ trước trả `02`.
5. UPDATE trạng thái có điều kiện, xong trả `00`.
6. Hệ thống mình lỗi thì trả `99` để cổng gửi lại.

## Câu hỏi nối tiếp

- **Gửi email, xuất vé ngay trong handler được không?** Không nên, handler cần trả lời nhanh. Đẩy việc đó qua outbox.
- **So chữ ký thế nào?** Dùng `MessageDigest.isEqual`, thời gian so không phụ thuộc chỗ sai nên không lộ thông tin.
- **Bẫy:** Return URL có chữ ký hợp lệ vẫn chưa đủ, vì khách tắt tab là nó không tới và đơn kẹt.
