Ngân hàng chạy song song hàng trăm lệnh chuyển, có lúc hai lệnh chuyển ngược chiều giữa cùng hai tài khoản.

**Yêu cầu**

`Bank.transfer` chuyển tiền giữa hai tài khoản, từ chối khi nguồn không đủ tiền. Không lệnh nào được kẹt, dù chạy theo chiều nào.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra. Chỉ sửa `Bank`; harness (`Account`, `race`, `main`) giữ nguyên.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số dư ban đầu `A=100 B=50 …`; mỗi dòng sau là một lệnh.
- `transfer X Y M`: chuyển M từ X sang Y, in `ok` hoặc `rejected`.
- `race X Y M1 M2`: một luồng chuyển M1 từ X sang Y, cùng lúc một luồng chuyển M2 từ Y sang X (luồng hai bắt đầu khi luồng đầu đang trừ tiền). In `race R1 R2` (`ok`/`rejected` từng luồng), hoặc `deadlock` nếu hai luồng kẹt nhau; khi đó harness dừng.
- `balance X`: in `X S`, S là số dư hiện tại.

**Giới hạn**

- Tối đa 100 lệnh; số tiền nguyên, 1 ≤ M ≤ 10^9.
