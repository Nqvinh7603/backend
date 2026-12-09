# Cả file chạy trong một transaction không bao giờ được clear

`@Transactional` bọc cả 100.000 dòng và không chỗ nào gọi `flush()` hay `clear()`. Mọi `SupplierProduct` đã save đều nằm lại trong persistence context, kèm snapshot, tới lúc commit: heap tăng theo kích thước file thay vì đứng yên. Tệ hơn, mỗi query `existsBy...` kích hoạt auto-flush, và auto-flush dirty-check mọi entity đang quản lý: dòng 80.000 phải kiểm 79.999 entity, nên import chậm dần theo bình phương. Trong lúc đó một connection và một transaction mở suốt nhiều phút, và một dòng hỏng ở dòng 99.000 rollback toàn bộ.

Sửa: xử lý theo từng chunk 500 đến 1.000 dòng, mỗi chunk một transaction riêng (method `REQUIRES_NEW` ở bean khác, hoặc `TransactionTemplate`), gọi `flush()` và `clear()` sau mỗi chunk. Dòng hỏng thì trả về danh sách lỗi thay vì làm hỏng cả file.
