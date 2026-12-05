Nhật ký kiểm toán ghi hàng nghìn sự kiện mỗi giờ và được xuất ra file trong khi vẫn có luồng ghi thêm.

**Yêu cầu**

`AuditLog` ghi sự kiện và xuất ra một `Sink`. Xuất không được hỏng khi có luồng đang ghi; bản xuất chứa đúng các sự kiện có lúc bắt đầu xuất.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra. Chỉ sửa `AuditLog`; harness (`Sink`, `exportDuring`, `main`) giữ nguyên.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng một lệnh.
- `record E`: ghi sự kiện E.
- `export`: in `export e1 e2 …` (các sự kiện theo thứ tự ghi).
- `export-during E1 E2 …`: một luồng xuất trong khi luồng khác ghi E1, E2, … (luồng ghi bắt đầu khi đã có sự kiện đầu tiên ra `Sink`). In như `export`, hoặc `export failed: TÊN_LỚP_EXCEPTION` nếu xuất lỗi.
- `size`: in `size N`, số sự kiện đã ghi.

**Giới hạn**

- Tối đa 100 lệnh; `export-during` chỉ chạy khi nhật ký đã có ít nhất một sự kiện.
