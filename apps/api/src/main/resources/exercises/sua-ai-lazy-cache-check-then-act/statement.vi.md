Nguồn tỷ giá tính tiền theo từng lượt gọi, nên `RateCache` chỉ được hỏi `RateSource` một lần cho mỗi loại tiền.

**Yêu cầu**

`RateCache` chỉ gọi `source.load` khi loại tiền chưa có trong cache. Mỗi loại tiền gọi nguồn đúng một lần, dù có bao nhiêu luồng.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra. Chỉ sửa `RateCache`; harness (`RateSource`, `race`, `main`) giữ nguyên.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là bảng tỷ giá `USD=25400 EUR=27100 …`; mỗi dòng sau là một lệnh.
- `get CUR`: một luồng đọc tỷ giá, in `CUR rate`.
- `race CUR`: hai luồng cùng đọc `CUR`, luồng hai bắt đầu khi luồng đầu đang ở trong `source.load`; in `CUR rateA rateB`.
- Cuối cùng harness in `loads CUR=n` cho từng loại tiền đã gọi nguồn, theo thứ tự chữ cái.

**Giới hạn**

- Mọi loại tiền được hỏi đều có trong bảng tỷ giá.
