Một quán ăn tính phí giao hàng ở ba chỗ: lúc báo giá, lúc in hoá đơn, lúc trả tiền tài xế. Cả ba cần dùng chung một hàm.

**Yêu cầu**

Viết thân hàm `shippingFee(km, orderTotal)`: trả ra phí giao hàng. Phần đọc và in đã có sẵn.

- Đơn từ 300.000 đồng: phí là 0.
- Còn lại: 3 km đầu tổng cộng 15.000 đồng, mỗi km sau đó thêm 4.000 đồng.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số km, dòng sau là giá trị đơn hàng (đồng).
- Đầu ra: một dòng là phí giao hàng.

**Giới hạn**

- Số km từ 1 đến 50; giá trị đơn từ 1.000 đến 10.000.000; tất cả là số nguyên.
