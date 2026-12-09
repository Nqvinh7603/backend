# Query native lấy top khách hàng không lọc tenant

Mọi query JPQL trong repository đều có `i.tenantId = :tenantId`, riêng query native `topCustomers` chỉ lọc theo ngày, và `revenueSummary` gọi nó mà không truyền tenant. Bảng `invoice` dùng chung cho mọi tenant, nên "top 10 khách hàng" của tenant 7 thực ra là 10 khách lớn nhất của cả nền tảng, kèm id và tổng tiền. Dashboard của tenant 7 hiện khách hàng của công ty khác, còn danh sách của chính nó thì sai.

Sửa: thêm `i.tenant_id = :tenantId` vào query native và truyền `tenantId` từ service. Index thành `(tenant_id, issued_at)` để query vẫn nhanh. Một test với hai tenant, kiểm tra mỗi bên chỉ thấy khách của mình, sẽ bắt được lỗi này cho cả các query sau này.
