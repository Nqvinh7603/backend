Kho đang phải tạo vận đơn bằng tay trên web của FastShip. PR này gọi thẳng API của hãng khi nhân viên bấm "Giao hàng" cho đơn đã đóng gói.

**Thay đổi**
- `CarrierClient`: gọi `POST /v2/shipments` qua `RestClient` của Spring, API key lấy từ biến môi trường.
- Tự retry tối đa 3 lần với backoff tăng dần (500 ms, 1 s) để chịu được lỗi mạng chập chờn của hãng.
- `FulfilmentService.ship`: kiểm đơn ở trạng thái `PACKED`, tạo vận đơn rồi lưu mã vận đơn. Method không mở transaction để không giữ connection DB trong lúc gọi API ngoài.

**Kiểm thử**
- Gọi sandbox của FastShip với 20 đơn: tất cả có mã vận đơn.
- Unit test với `MockRestServiceServer`: lỗi 503 hai lần rồi 201 thì vẫn tạo được vận đơn.
