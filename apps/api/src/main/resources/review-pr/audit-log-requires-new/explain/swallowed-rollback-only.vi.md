# Bắt exception từ bean `@Transactional` khác không cứu được transaction

`revokePoints` là `@Transactional` trên một bean khác, nên nó tham gia (join) transaction của `approve`. Khi `InsufficientPointsException` (một `RuntimeException`) đi ra khỏi proxy của `LoyaltyService`, Spring đánh dấu transaction chung là rollback-only, trước khi `catch` ở `approve` kịp chạy. `approve` ghi warn rồi chạy tiếp như không có gì, nhưng lúc commit Spring ném `UnexpectedRollbackException`: refund không được duyệt, ví không được cộng, admin nhận 500. Mọi khách đã tiêu điểm của đơn đều không bao giờ được hoàn tiền, ngược với ý "điểm không được chặn hoàn tiền".

Sửa: đừng để exception đi qua ranh giới transaction cho một trường hợp bình thường. Cho `revokePoints` trả kết quả (ví dụ thu hồi phần điểm còn lại, trả về số điểm thu được) thay vì ném, hoặc đặt `noRollbackFor = InsufficientPointsException.class` trên chính `revokePoints`.
