Cộng điểm thưởng cho khách khi nhận event `order.paid` từ order-service: 1 điểm cho mỗi 10.000 đ.

**Thay đổi**
- `OrderPaidListener`: nhận event, giao cho thread pool 8 luồng để consumer poll tiếp ngay, không bị chậm khi DB chậm.
- `LoyaltyService.addPoints`: quy đổi số tiền ra điểm (làm tròn xuống) và cộng vào tài khoản.
- Cấu hình consumer trong `application.yml`; lỗi parse hay dữ liệu xấu được log rồi bỏ qua để một message hỏng không chặn cả partition.

**Kiểm thử**
- Gửi 1.000 event vào Kafka local: xử lý hết trong 2 giây, điểm cộng đúng.
