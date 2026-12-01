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
---

## Trả lời ngắn

**IPN** là callback **server-to-server có chữ ký**, là **nguồn sự thật** về kết quả thanh toán; **return URL** là trình duyệt quay về, tham số **sửa được** và có thể **không bao giờ tới**, nên **chỉ để hiển thị**. Số tiền luôn do **backend tính từ DB và ký vào URL**.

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

1. **IPN** có chữ ký là **nguồn sự thật**, cổng gửi lại nếu không nhận phản hồi hợp lệ; **return URL** chỉ để hiển thị.
2. **Backend tính số tiền** từ DB và ký **HMAC** vào URL, nên số tiền không sửa được trên đường đi.
3. Handler IPN: **lưu nguyên văn**, kiểm chữ ký, đơn, số tiền, trạng thái, rồi **UPDATE có điều kiện**; lỗi hệ thống trả `99` để cổng gửi lại.

## 1. Vì sao backend tính số tiền?

- Frontend nằm trong tay người dùng: sửa request để trả **1.000đ cho vé 6 triệu** chỉ mất vài giây.
- Backend tính từ booking, ký **HMAC** (ví dụ HMAC-SHA512 với hash secret) vào URL; cổng kiểm chữ ký nên số tiền không sửa được trên đường đi.

## 2. HMAC bảo vệ gì, không bảo vệ gì?

| Bảo vệ | Không bảo vệ (cần thêm) |
|---|---|
| Toàn vẹn: không có secret thì không sửa được số tiền | Phát lại → state machine + unique constraint |
| Nguồn gốc: không giả được IPN | Bí mật nội dung → HTTPS |
| | Lộ secret → secret manager, xoay khoá |

## 3. Handler IPN kiểm theo thứ tự nào? (mã kiểu VNPay)

1. **Lưu nguyên văn** callback vào `gateway_callback`.
2. Chữ ký sai → `97`.
3. Không tìm thấy giao dịch → `01`.
4. Số tiền lệch (chú ý đơn vị, **VNPay nhân 100**) → `04`.
5. Đã chốt trước đó → `02`.
6. Chuyển trạng thái bằng **UPDATE có điều kiện** → `00`. Kết quả thất bại cũng ghi và trả `00` để cổng ngừng gửi.
7. Lỗi hệ thống → `99` để cổng gửi lại.

So sánh chữ ký bằng **thời gian hằng** (`MessageDigest.isEqual`).

## 4. Vì sao tách bảng payment khỏi booking?

- Một booking có **nhiều lần thử**: thẻ bị từ chối, URL hết hạn, đổi phương thức.
- Mỗi lần cần **mã tham chiếu riêng** vì cổng không nhận mã trùng.
- **Partial unique index** đảm bảo "tối đa một lần thử đang mở".

## Câu hỏi nối tiếp

- **Trang return hiện gì khi IPN chưa tới?** Hỏi lại backend, hiện "đang xác nhận"; không kết luận từ tham số URL.
- **Handler nên làm nhiều không?** Không: chỉ chuyển trạng thái và trả lời nhanh; email, xuất vé đi qua outbox.
- **Bẫy:** "Cập nhật đơn thành công khi trình duyệt về return URL." Người dùng sửa được tham số, và nhiều người đóng tab trước khi quay về.

::::deep[Vì sao lỗi hệ thống trả 99 còn thất bại nghiệp vụ trả 00]
Mã trả về là để **điều khiển việc cổng gửi lại**, không phải để báo kết quả thanh toán. Thanh toán thất bại (khách huỷ, thẻ bị từ chối) là thông tin đã nhận đủ: ghi lại và trả `00` để cổng ngừng gửi. Lỗi hệ thống (DB chết) nghĩa là mình **chưa ghi được**: trả `99` để cổng gửi lại sau, và handler idempotent nên lần gửi lại không gây hại.
::::
