`Wallet` nạp tiền vào ví, đọc và ghi số dư qua `BalanceStore`. Dòng đầu stdin là số dư ban đầu `W1=1000 W2=0 …`. Mỗi dòng sau là một lệnh (tối đa 100 lệnh):

- `deposit ID A`: một luồng nạp A vào ví ID;
- `race ID A B`: hai luồng cùng nạp, A và B, vào ví ID; luồng thứ hai bắt đầu khi luồng đầu đang ở trong `store.read`;
- `balance ID`: in `ID X`, X là số dư hiện tại.

Mọi số tiền là số nguyên 1 ≤ A, B ≤ 10^9. Không lần nạp nào được mất, dù có bao nhiêu luồng.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Chỉ cần sửa `Wallet`; harness (`BalanceStore`, `race`, `main`) giữ nguyên.
