# Tenant lấy từ header mà client tự đặt được

`X-Tenant-Id` chỉ là một header của request: người dùng kế toán của tenant 7 mở dev tools, gửi lại request với `X-Tenant-Id: 9` là xem được doanh thu và top khách hàng của tenant 9. `hasRole('FINANCE')` chỉ kiểm tra vai trò, không kiểm tra vai trò đó thuộc tenant nào. Endpoint `/invoices` ngay phía trên làm đúng với `user.tenantId()` lấy từ token đã xác thực; endpoint mới đi vòng qua nó.

Sửa: lấy tenant từ principal đã xác thực, `@AuthenticationPrincipal TenantUser user` rồi `user.tenantId()`. Nếu thật sự có người dùng làm cho nhiều tenant, giữ header để chọn nhưng đối chiếu với danh sách tenant trong token, không thuộc thì trả 403.
