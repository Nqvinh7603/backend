Ví điện tử nhận hàng trăm lệnh nạp mỗi giây, có lúc hai lệnh nạp vào cùng một ví cùng lúc.

**Yêu cầu**

`Wallet` nạp tiền, đọc và ghi số dư qua `BalanceStore`. Không lần nạp nào được mất, dù có bao nhiêu luồng.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra. Chỉ sửa `Wallet`; harness (`BalanceStore`, `race`, `main`) giữ nguyên.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số dư ban đầu `W1=1000 W2=0 …`; mỗi dòng sau là một lệnh.
- `deposit ID A`: một luồng nạp A vào ví ID.
- `race ID A B`: hai luồng cùng nạp A và B vào ví ID; luồng hai bắt đầu khi luồng đầu đang ở trong `store.read`.
- `balance ID`: in `ID X`, X là số dư hiện tại.

**Giới hạn**

- Tối đa 100 lệnh; số tiền nguyên, 1 ≤ A, B ≤ 10^9.
