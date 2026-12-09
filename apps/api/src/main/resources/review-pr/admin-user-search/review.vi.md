**Request changes**: chức năng tìm kiếm ghép chuỗi từ request vào JPQL và trả nguyên entity `User`, nên một ô tìm kiếm trong trang admin đọc được password hash và reset token.

**Chặn merge**
- `UserSearchRepository.java:18-20`: `q` và `sort` được nối thẳng vào JPQL; riêng `sort` đã đủ để dò từng ký tự của cột bất kỳ (boolean-based blind). `@PreAuthorize` không làm câu truy vấn an toàn hơn.
- `AdminUserController.java:28`, `AdminUserService.java:26`: trả `List<User>`, JSON chứa `passwordHash` và `passwordResetToken`.

**Nên sửa**
- `UserSearchRepository.java:23`: không có `setMaxResults`; từ khoá một ký tự load gần cả bảng, và `lower(...) like '%...%'` luôn quét toàn bảng.

**Điểm tốt**
- Route nằm trong controller đã có `@PreAuthorize("hasRole('ADMIN')")`, và `get` ngay cạnh đã dùng `AdminUserResponse`, chỉ cần làm theo đúng mẫu đó.

**Test nên thêm**
- `sort=id * 0 + case when ... end` và `q=x' or 'a'<>'` phải nhận 400 hoặc không trả thêm dòng nào.
- Serialize response tìm kiếm: không có trường `passwordHash` hay `passwordResetToken`; tìm "a" trả tối đa 50 dòng.
