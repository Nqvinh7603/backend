Ngân hàng đẩy sự kiện thanh toán và hoàn tiền; khi lỗi mạng nó gửi lại, nên một sự kiện có thể đến 2–3 lần và lệch thứ tự.

**Yêu cầu**

Bỏ sự kiện trùng, giữ lần đến đầu tiên. Trùng là cùng loại, cùng `REF`, cùng `AMOUNT`; hoàn tiền không bao giờ trùng với thanh toán, kể cả cùng mã và cùng số tiền.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng là `pay REF AMOUNT` hoặc `refund REF AMOUNT`.
- Đầu ra: mỗi sự kiện giữ lại một dòng `pay REF AMOUNT` / `refund REF AMOUNT` theo thứ tự đến, rồi dòng cuối `net N`: tổng thanh toán trừ tổng hoàn tiền đã giữ.

**Giới hạn**

- Tối đa 1000 dòng; 1 ≤ AMOUNT ≤ 10^9.
