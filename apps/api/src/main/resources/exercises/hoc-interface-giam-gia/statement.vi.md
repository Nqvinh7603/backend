App giao đồ ăn hay có mã "giảm 10%, tối đa 50.000 đồng". Chương trình đã có interface `Discount` và kiểu giảm theo phần trăm, giờ cần thêm kiểu có mức tối đa.

**Yêu cầu**

Viết hàm `apply(int total)` trong `CappedPercentOff`: trả về số tiền còn lại sau khi giảm `percent` phần trăm, nhưng không giảm quá `max` đồng.

**Đầu vào / Đầu ra**

- Đầu vào: số tiền của đơn, số mã giảm giá, rồi từng mã. `PHANTRAM` kèm một dòng phần trăm. `TOIDA` kèm hai dòng: phần trăm và mức giảm tối đa.
- Đầu ra: sau mỗi mã in `Còn lại: …`. Mã sau tính trên số tiền còn lại của mã trước. Phần in đã có sẵn.

**Giới hạn**

- Số tiền từ 0 đến 10.000.000; 1 đến 5 mã; phần trăm từ 0 đến 100; mức tối đa từ 0 đến 1.000.000.
