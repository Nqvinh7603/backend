`AuditLog` ghi các sự kiện kiểm toán và xuất chúng ra một `Sink` (file, kho lưu trữ). Mỗi dòng stdin là một lệnh (tối đa 100 lệnh):

- `record E`: ghi sự kiện E;
- `export`: xuất nhật ký, in `export e1 e2 …` (các sự kiện theo thứ tự ghi);
- `export-during E1 E2 …`: một luồng xuất trong khi luồng khác ghi thêm E1, E2, …; luồng ghi bắt đầu khi luồng xuất đã ghi sự kiện đầu ra `Sink`. In kết quả xuất như lệnh `export`, hoặc `export failed: TÊN_LỚP_EXCEPTION` nếu xuất bị lỗi;
- `size`: in `size N`, số sự kiện đã ghi.

Mỗi lệnh `export-during` chỉ chạy khi nhật ký đã có ít nhất một sự kiện. Xuất không được hỏng khi có luồng đang ghi; bản xuất chứa đúng các sự kiện có lúc bắt đầu xuất.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Chỉ cần sửa `AuditLog`; harness (`Sink`, `exportDuring`, `main`) giữ nguyên.
