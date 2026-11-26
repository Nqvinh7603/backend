Dòng đầu stdin là các tài khoản `id:balance` cách nhau bởi dấu cách, ví dụ `A:1000 B:0`. Mỗi dòng sau là một lệnh chuyển `from to amount`.

Viết `transfer` ném exception nghiệp vụ (unchecked, cùng cha `WalletException`) và **kiểm tra hết rồi mới sửa số dư**. Với lệnh thứ *k*:

- thành công: `OK #n` (n là số lần chuyển thành công tính đến giờ);
- số tiền ≤ 0: `REJECTED InvalidAmount`;
- cùng tài khoản: `REJECTED SameAccount`;
- tài khoản không có: `REJECTED UnknownAccount <id>` (kiểm `from` trước `to`);
- không đủ tiền: `REJECTED InsufficientFunds missing <thiếu>`.

Thứ tự kiểm: số tiền, cùng tài khoản, tài khoản không có, số dư. Cuối cùng in số dư theo thứ tự tài khoản ở dòng đầu: `A=700.00 B=300.00`. Mọi số in 2 chữ số thập phân.
