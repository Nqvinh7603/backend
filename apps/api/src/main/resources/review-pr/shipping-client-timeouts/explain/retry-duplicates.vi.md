# Retry một POST không idempotent tạo vận đơn trùng

`POST /v2/shipments` mỗi lần gọi tạo một vận đơn mới, mà vòng lặp retry với mọi `RestClientException`. Trong đó có cả trường hợp hãng đã tạo vận đơn nhưng response bị mất: 502 hay 504 từ gateway của hãng, connection reset sau khi body đã gửi đi, hay read timeout khi sau này thêm timeout. Mỗi lần retry đặt thêm một lượt lấy hàng: một đơn, ba nhãn, ba lần bị tính phí. Cùng khối catch đó còn retry cả 4xx: 400 vì địa chỉ sai hay 401 vì sai API key thì thử ba lần vẫn không bao giờ thành công.

Sửa: gửi idempotency key suy từ đơn hàng (ví dụ `Idempotency-Key: ORD-1042`) để hãng trả lại vận đơn đầu tiên khi bị gọi lặp; cách này cũng chặn luôn trường hợp bấm "Giao hàng" hai lần. Chỉ retry 5xx, 429 và lỗi I/O, không retry 4xx khác. Nếu hãng không hỗ trợ idempotency thì tra vận đơn theo mã tham chiếu trước khi tạo lại.
