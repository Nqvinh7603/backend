`Bank.transfer` chuyển tiền giữa hai tài khoản; lệnh bị từ chối khi tài khoản nguồn không đủ tiền. Dòng đầu stdin là số dư ban đầu `A=100 B=50 …`. Mỗi dòng sau là một lệnh (tối đa 100 lệnh):

- `transfer X Y M`: chuyển M từ X sang Y, in `ok` hoặc `rejected`;
- `race X Y M1 M2`: cùng lúc một luồng chuyển M1 từ X sang Y và một luồng chuyển M2 từ Y sang X; luồng thứ hai bắt đầu khi luồng đầu đang trừ tiền. In `race R1 R2` (`ok`/`rejected` của từng luồng), hoặc `deadlock` nếu hai luồng kẹt nhau (harness dừng chạy các lệnh sau);
- `balance X`: in `X S`, S là số dư hiện tại.

Mọi số tiền là số nguyên, 1 ≤ M ≤ 10^9. Không lệnh nào được kẹt, dù chạy theo chiều nào.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Chỉ cần sửa `Bank`; harness (`Account`, `race`, `main`) giữ nguyên.
