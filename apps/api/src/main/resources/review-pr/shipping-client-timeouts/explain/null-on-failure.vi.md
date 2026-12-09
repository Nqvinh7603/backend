# Trả về null khi lỗi biến sự cố của hãng thành NPE

Sau lần thử cuối, `createShipment` log rồi trả về `null`. `ship` gọi tiếp `shipment.trackingNumber()` và ném `NullPointerException`: nhân viên kho thấy lỗi 500 chung chung, cảnh báo báo "NPE in FulfilmentService", còn nguyên nhân thật (hãng trả 503, sai API key) chỉ còn một dòng WARN chứa message, không có stack trace. Chữ ký method không nói gì về null, nên mọi chỗ gọi sau này đều dính cùng cái bẫy.

Sửa: ném exception riêng, ví dụ `CarrierUnavailableException` giữ lỗi cuối làm cause, rồi map trong `@RestControllerAdvice` thành 503 kèm thông báo "thử lại sau". Đơn vẫn ở `PACKED`, nên giao lại được khi hãng hoạt động. Tách lỗi vĩnh viễn (4xx: địa chỉ sai) khỏi lỗi tạm thời để giao diện báo nhân viên cần sửa gì.
