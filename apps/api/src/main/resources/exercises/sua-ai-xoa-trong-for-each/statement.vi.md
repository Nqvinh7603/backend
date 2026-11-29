Ví giữ tạm một số khoản tiền (hold), mỗi hold có hạn `expiresAt` (giây). Dòng đầu stdin là thời điểm hiện tại `now`, mỗi dòng sau là một hold `id expiresAt` theo thứ tự tạo. Hold có `expiresAt <= now` đã hết hạn và phải được nhả (xoá khỏi danh sách).

In `released <số hold đã nhả>`, rồi id của các hold còn lại, mỗi id một dòng, giữ nguyên thứ tự.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

Giới hạn: tối đa 10.000 hold.
