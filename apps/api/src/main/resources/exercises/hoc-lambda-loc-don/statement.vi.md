Chủ quán online có 15 đơn trong ngày và muốn xem ba danh sách: đơn đã trả tiền, đơn lớn, và mọi đơn xếp từ rẻ tới đắt.

**Yêu cầu**

Hàm lọc `keep` và phần in đã có sẵn. Bạn chỉ sửa ba lambda: `isPaid`, `isBig`, `byTotal`.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số đơn. Mỗi đơn gồm ba dòng: mã đơn, tổng tiền, trạng thái (`PAID` là đã trả, `NEW` là chưa trả).
- Đầu ra: ba dòng, mỗi dòng là các mã đơn cách nhau bằng dấu cách.
- `isPaid`: trạng thái là `PAID`.
- `isBig`: tổng tiền từ 500000 trở lên.
- `byTotal`: tổng tiền nhỏ đứng trước. Bằng nhau thì giữ thứ tự nhập.

**Giới hạn**

- 1 đến 50 đơn; tổng tiền từ 0 đến 100.000.000; mã đơn không có dấu cách.
