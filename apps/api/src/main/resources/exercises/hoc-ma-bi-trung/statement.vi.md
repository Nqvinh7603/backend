Sao kê tháng này có 5 mã chuyển khoản, và có mã bị ghi hai lần. Bạn cần tìm chỗ ghi trùng đầu tiên.

**Yêu cầu**

Viết hàm `firstRepeated(codes)`: đi từ đầu danh sách, trả về mã đầu tiên **bị ghi lần thứ hai**. Không có mã nào trùng thì trả về `null`.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số mã, sau đó mỗi dòng một mã.
- Đầu ra: mã tìm được, hoặc `Không có mã trùng`. Phần đọc và in đã có sẵn.
- Với `A7, B2, C9, B2, A7`, đáp án là `B2`: lần thứ hai của `B2` tới trước lần thứ hai của `A7`.

**Giới hạn**

- 0 đến 1.000 mã; mỗi mã dài 1 đến 20 ký tự, gồm chữ không dấu và số; chữ hoa khác chữ thường.
