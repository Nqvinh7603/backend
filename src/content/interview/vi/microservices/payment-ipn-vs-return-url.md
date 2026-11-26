---
title: "Tích hợp cổng thanh toán: IPN khác return URL thế nào và handler IPN cần kiểm tra gì?"
level: junior
access: pro
order: 110
tags: [payment, ipn, vnpay, security]
posts: [tich-hop-cong-thanh-toan-vnpay, idempotency-kafka-va-ipn-thanh-toan]
related: [webhook-handler-security-ordering, payment-reconciliation-late-ipn, kafka-dual-write-outbox]
---

## Trả lời ngắn

IPN là callback server-to-server có chữ ký, là nguồn sự thật về kết quả thanh toán; cổng gửi lại nếu không nhận được phản hồi hợp lệ. Return URL là trình duyệt quay về, tham số sửa được và có thể không bao giờ tới nếu khách đóng tab, nên chỉ để hiển thị. Số tiền luôn do backend tính từ DB và ký vào URL; handler IPN kiểm chữ ký, đơn, số tiền, trạng thái rồi mới chuyển trạng thái.

## Giải thích sâu

### Vì sao backend tính số tiền

Frontend nằm trong tay người dùng: sửa request để trả 1.000đ cho vé 6 triệu chỉ mất vài giây. Backend tính từ booking, ký HMAC (ví dụ HMAC-SHA512 với hash secret) vào URL; cổng kiểm chữ ký nên số tiền không sửa được trên đường đi.

### HMAC bảo vệ gì, không bảo vệ gì

- Bảo vệ: toàn vẹn và nguồn gốc (không có secret thì không sửa được số tiền, không giả được IPN).
- Không bảo vệ: phát lại (cần state machine + unique constraint), bí mật nội dung (cần HTTPS), lộ secret (cần secret manager và xoay khoá).

### Thứ tự kiểm tra trong handler IPN (theo mã kiểu VNPay)

1. Lưu nguyên văn callback vào `gateway_callback`.
2. Chữ ký sai → `97`.
3. Không tìm thấy giao dịch → `01`.
4. Số tiền lệch (chú ý đơn vị, VNPay nhân 100) → `04`.
5. Đã chốt trước đó → `02`.
6. Chuyển trạng thái bằng UPDATE có điều kiện → `00`. Kết quả thất bại cũng ghi và trả `00` để cổng ngừng gửi.
7. Lỗi hệ thống → `99` để cổng gửi lại.

### Bảng payment tách khỏi booking

Một booking có nhiều lần thử (thẻ bị từ chối, URL hết hạn, đổi phương thức); mỗi lần cần mã tham chiếu riêng vì cổng không nhận mã trùng. Partial unique index đảm bảo "tối đa một lần thử đang mở".

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Trang return hiển thị gì khi IPN chưa tới?" → hỏi lại backend, hiển thị "đang xác nhận", không kết luận từ tham số URL.
- So sánh chữ ký bằng thời gian hằng (`MessageDigest.isEqual`).
- Ý Senior: handler chỉ chuyển trạng thái và trả lời nhanh; việc phụ (email, xuất vé) đi qua outbox.
- **Hiểu lầm thường gặp:** cập nhật đơn thành công khi trình duyệt về return URL. Người dùng sửa được tham số, và nhiều người đóng tab trước khi quay về.
