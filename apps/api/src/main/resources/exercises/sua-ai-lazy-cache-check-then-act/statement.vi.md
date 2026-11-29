`RateCache` giữ tỷ giá theo loại tiền và chỉ hỏi `RateSource` (chậm, tính tiền theo lượt gọi) khi loại tiền chưa có trong cache. Dòng đầu stdin là bảng tỷ giá `USD=25400 EUR=27100 …`. Mỗi dòng sau là một lệnh:

- `get CUR`: một luồng đọc tỷ giá, in `CUR rate`;
- `race CUR`: hai luồng cùng đọc `CUR`, luồng thứ hai bắt đầu khi luồng đầu đang ở trong `source.load`; in `CUR rateA rateB`.

Cuối cùng harness in `loads CUR=n` cho từng loại tiền đã gọi nguồn, theo thứ tự chữ cái. Mỗi loại tiền phải gọi nguồn đúng một lần, dù có bao nhiêu luồng.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Chỉ cần sửa `RateCache`; harness (`RateSource`, `race`, `main`) giữ nguyên.
