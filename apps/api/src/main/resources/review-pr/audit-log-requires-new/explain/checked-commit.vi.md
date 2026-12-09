# Checked exception làm transaction commit dở dang

`WalletFrozenException` kế thừa `Exception`, là checked exception. Mặc định `@Transactional` chỉ rollback với `RuntimeException` và `Error`; checked exception đi ra thì Spring vẫn commit. Trong `approve`, `refund.approve(adminId)` đã đổi trạng thái sang `APPROVED`, sau đó `credit` ném vì ví bị khoá. `catch (RuntimeException e)` không bắt nó nên cũng không có dòng audit `FAILED`. Transaction commit: refund ghi là đã duyệt, khách không nhận được tiền, admin thấy 409 và tưởng chưa có gì xảy ra. Duyệt lại cũng không được vì refund không còn `PENDING`.

Sửa: cho `WalletFrozenException` kế thừa `RuntimeException`, hoặc khai báo `@Transactional(rollbackFor = WalletFrozenException.class)` trên `approve`. Tốt hơn nữa là kiểm tra ví bị khoá trước khi đổi trạng thái refund.
