# Checked exception không làm transaction rollback

`OutOfStockException extends Exception` là checked exception. Mặc định `@Transactional` chỉ rollback với `RuntimeException` và `Error`; checked exception thoát ra thì Spring vẫn commit. Đơn ba dòng: dòng 1 và 2 đã trừ tồn, dòng 3 hết hàng và ném lỗi. Controller trả 409, đơn không tạo, nhưng hai sản phẩm đầu bị trừ thật và không ai cộng lại.

Sửa: cho `OutOfStockException` kế thừa `RuntimeException`, hoặc khai báo `@Transactional(rollbackFor = OutOfStockException.class)`. Thêm test tích hợp: đơn có dòng cuối hết hàng thì tồn của mọi dòng phải giữ nguyên.
