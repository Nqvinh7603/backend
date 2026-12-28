Đây là bước 5 của dự án Sổ chi tiêu: ghép các mảnh đã làm thành một chương trình nhận lệnh.

**Yêu cầu**

Viết ba hàm `add`, `list`, `report`. Vòng lặp đọc lệnh, enum `Category` và record `Expense` đã có sẵn.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng một lệnh, đọc tới khi hết.
- `add 2026-12-01 FOOD 45000 Phở bò`: ghi khoản chi, in `Đã ghi: Phở bò`. Ngày, nhóm hoặc số tiền sai, hoặc số tiền không lớn hơn 0, thì không ghi và in `Không ghi được: ` kèm phần đứng sau chữ `add`.
- `list`: mỗi khoản một dòng `01/12/2026 | FOOD | 45000 | Phở bò`, ngày cũ trước, cùng ngày thì theo thứ tự nhập. Sổ trống thì in `Chưa có khoản nào`.
- `report 2026-12`: mỗi nhóm có chi trong tháng một dòng `FOOD: 45000`, theo thứ tự trong enum, rồi `Tổng: 45000`.

**Giới hạn**

- Tối đa 100 lệnh; mỗi lệnh `add` luôn đủ bốn phần; tháng sau `report` luôn viết đúng; mỗi số tiền tối đa 2.000.000.000.
