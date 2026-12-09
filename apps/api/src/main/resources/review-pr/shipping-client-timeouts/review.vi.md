**Request changes.** Đường chạy thuận ổn, nhưng tích hợp với hãng vận chuyển sống hay chết ở nhánh lỗi: hãng treo là cả service đứng, và vòng retry có thể đặt cùng một đơn nhiều lần.

**Chặn merge**
- `CarrierClient.java:22`: không có connect timeout hay read timeout; hãng treo một lần là mọi thread Tomcat bị giữ, kéo sập cả endpoint không liên quan.
- `CarrierClient.java:30` và `:37`: `POST /v2/shipments` không idempotent mà bị retry với mọi `RestClientException`, kể cả khi mất response và 4xx; tạo trùng lượt lấy hàng và phí, không có idempotency key.

**Nên sửa**
- `CarrierClient.java:46`: trả `null` sau lần thử cuối biến thành NPE ở `FulfilmentService.java:36` và che mất lỗi thật của hãng; ném exception riêng và map ra 503.

**Điểm tốt**
- `ship` cố ý chạy ngoài transaction nên không giữ connection DB trong lúc gọi HTTP, và kiểm tra `PACKED` trước khi gọi hãng.
- API key lấy từ biến môi trường, không nằm trong repo.

**Test nên thêm**
- `MockRestServiceServer` (hoặc WireMock) trả 504 sau khi hãng "đã tạo" vận đơn: assert chỉ có một request tạo nếu không có key, hoặc mọi lần thử đều mang cùng `Idempotency-Key`.
- Stub WireMock trễ 30 s: assert `ship` lỗi trong khoảng read timeout đã cấu hình.
