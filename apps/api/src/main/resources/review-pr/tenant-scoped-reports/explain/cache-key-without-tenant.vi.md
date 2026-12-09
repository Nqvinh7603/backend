# Cache key chỉ có tháng nên các tenant dùng chung một entry

`@Cacheable(key = "#month")` lưu kết quả vào `revenue-summary::2026-10` bất kể `tenantId` truyền vào là gì. Tenant 7 mở tháng 10 trước; entry giờ chứa doanh thu và khách hàng của tenant 7. Tenant 9 hỏi tháng 10 thì Spring trả luôn giá trị trong cache, không gọi method, nên tenant 9 thấy số của tenant 7, và thấy mãi cho tới khi entry bị xoá. Sửa nguồn tenant ở controller cũng không giúp gì: key vẫn bỏ qua tenant.

Sửa: đưa tenant vào key, `key = "#tenantId + ':' + #month"`, hoặc bỏ `key` để Spring tạo key từ mọi tham số. Khi deploy bản sửa thì xoá các entry `revenue-summary` đang có.
