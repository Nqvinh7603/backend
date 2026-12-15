Ví điện tử xử lý hàng nghìn lệnh chuyển mỗi phút; lệnh bị từ chối không được để số dư sửa dở.

**Yêu cầu**

Viết `transfer`: ném exception nghiệp vụ (unchecked, cùng cha `WalletException`) và **kiểm tra hết rồi mới sửa số dư**. Trong `main`, bắt từng loại và in đúng dòng.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là các tài khoản `id:balance` cách nhau dấu cách (`A:1000 B:0`); mỗi dòng sau là lệnh `from to amount`.
- Đầu ra mỗi lệnh, kiểm theo đúng thứ tự: số tiền ≤ 0 → `REJECTED InvalidAmount`; cùng tài khoản → `REJECTED SameAccount`; tài khoản không có → `REJECTED UnknownAccount <id>` (kiểm `from` trước `to`); thiếu tiền → `REJECTED InsufficientFunds missing <số thiếu>`.
- Thành công: `OK #n`, n là số lần chuyển thành công tính tới giờ.
- Dòng cuối: số dư theo thứ tự tài khoản ở dòng đầu, `A=700.00 B=300.00`. Mọi số in 2 chữ số thập phân.

**Giới hạn**

- Mỗi tài khoản xuất hiện một lần ở dòng đầu; số tiền là số thập phân, có thể âm.
- Số dư đầu và số tiền của lệnh làm tròn 2 chữ số thập phân (`HALF_UP`) trước khi kiểm: `0.001` thành `0.00`, tức `InvalidAmount`.
