# Cùng key nhưng body khác vẫn trả response cũ

Khi gặp lại key, code trả response đã lưu mà không so request mới với request cũ. Client có bug dùng lại key: lần đầu trả 100.000đ, lần sau với cùng key gửi 500.000đ cho một đơn khác. Server trả 201 kèm response của lần 100.000đ, không charge gì thêm. Client tin là đã thanh toán 500.000đ và giao hàng: mất 400.000đ, không có lỗi nào để phát hiện.

Sửa: lưu hash của request (SHA-256 của body đã chuẩn hoá, gồm số tiền, loại tiền, thẻ) vào record. Gặp lại key thì so hash: khớp mới replay response, không khớp trả 422 (Unprocessable Content), theo khuyến nghị của bản draft IETF về header `Idempotency-Key`.
