Ví giữ tạm tới 10.000 khoản tiền (hold), mỗi hold có hạn `expiresAt` (giây).

**Yêu cầu**

Nhả (xoá khỏi danh sách) mọi hold đã hết hạn, tức `expiresAt <= now`.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là thời điểm hiện tại `now`; mỗi dòng sau là một hold `id expiresAt`, theo thứ tự tạo.
- Đầu ra: `released <số hold đã nhả>`, rồi id của các hold còn lại, mỗi id một dòng, giữ nguyên thứ tự.

**Giới hạn**

- Tối đa 10.000 hold.
