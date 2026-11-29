Ngân hàng đẩy sự kiện thanh toán và hoàn tiền; khi lỗi mạng nó gửi lại, nên cùng một sự kiện có thể đến nhiều lần, và sự kiện có thể đến lệch thứ tự. Mỗi dòng stdin là `pay REF AMOUNT` hoặc `refund REF AMOUNT` (1 ≤ AMOUNT ≤ 10^9), tối đa 1000 dòng.

Hai sự kiện trùng nhau khi cùng loại, cùng `REF` và cùng `AMOUNT`. Một lần hoàn tiền không bao giờ trùng với một lần thanh toán, kể cả khi cùng mã và cùng số tiền.

In mỗi sự kiện giữ lại (lần đầu gặp) một dòng `pay REF AMOUNT` / `refund REF AMOUNT` theo thứ tự đến, rồi dòng cuối `net N`: tổng thanh toán trừ tổng hoàn tiền của các sự kiện giữ lại.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.
