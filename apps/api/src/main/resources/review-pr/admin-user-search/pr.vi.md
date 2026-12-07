Thêm ô tìm người dùng ở trang quản trị: tìm theo email hoặc họ tên, không phân biệt hoa thường, sắp theo cột người dùng chọn.

**Thay đổi**
- `UserSearchRepository`: truy vấn JPQL động, dựng câu theo từ khoá và cột sắp xếp.
- `AdminUserService.search` và route `GET /api/admin/users/search?q=&sort=`.
- Route nằm trong controller quản trị sẵn có nên đã được `@PreAuthorize("hasRole('ADMIN')")` bảo vệ.

**Kiểm thử**
- Tìm "nguyen" ra 3 người trong dữ liệu mẫu; `sort=email` sắp đúng.
