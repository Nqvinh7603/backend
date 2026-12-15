# Key không gắn với user

Record chỉ lưu key, và `findByIdempotencyKey` tra theo key trên toàn hệ thống. Key do client tạo, nên hai user khác nhau gửi cùng key là nhận response của nhau: một client tự sinh key kiểu `checkout-<cartId>` thì chuyện trùng là bình thường. User B gửi key trùng với user A: B nhận response thanh toán của A (payment id, số tiền) với 201, dù B không bị charge đồng nào; client của B coi đơn là đã trả. Key còn bị ghi ra log, ai đọc được log là lấy được response của người khác.

Sửa: thêm cột `user_id`, lưu `userId` vào record, tra bằng `findByUserIdAndIdempotencyKey`, và đặt unique trên `(user_id, idempotency_key)`. Key của user này không bao giờ trả kết quả cho user khác.
