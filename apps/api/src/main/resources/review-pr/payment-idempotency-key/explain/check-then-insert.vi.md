# Tra key rồi mới ghi, không có ràng buộc unique

Luồng là "tìm key, chưa có thì charge, cuối cùng mới lưu key". Client timeout sau 5 giây và retry khi request đầu vẫn đang chờ cổng thanh toán (6 giây): request thứ hai không thấy key vì record đầu chưa được ghi, nên charge thêm lần nữa. Khách bị trừ tiền hai lần, đúng lỗi PR muốn sửa. Index trên `idempotency_key` không unique nên cả hai record đều insert được. Test gửi hai request tuần tự nên không thấy.

Sửa: thêm `UNIQUE (user_id, idempotency_key)` và claim key trước khi charge: insert record `IN_PROGRESS` trong một transaction ngắn và commit ngay. Request trùng gặp unique violation thì nhận 409, hoặc response đã lưu khi record đã `COMPLETED`.
