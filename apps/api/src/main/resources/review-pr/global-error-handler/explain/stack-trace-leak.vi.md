# Trả stack trace và message gốc của exception cho client

Body 500 chứa `e.getMessage()` và cả stack trace. Với `DataIntegrityViolationException` đó là câu SQL, tên bảng, tên constraint; với lỗi kết nối là host và user của database; stack trace còn lộ tên package và phiên bản thư viện. Kẻ tấn công cố tình gửi input sai rồi đọc cấu trúc bên trong từ response, đúng loại lỗi OWASP xếp vào security misconfiguration. `trace` còn thành một phần của API contract công khai.

Sửa: trả message chung kèm mã tương quan (`traceId`) để đội hỗ trợ tìm trong log, bỏ `trace` khỏi `ApiError`. Chỉ trả message chi tiết cho exception nghiệp vụ do mình viết, vì nội dung của chúng mình kiểm soát được.
