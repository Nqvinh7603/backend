**Request changes.** Cache giảm query đúng như hứa, nhưng giờ nó quyết định phân quyền sai: quyền bị lẫn giữa các tổ chức, và thu hồi quyền không có tác dụng.

**Chặn merge**
- `PermissionService.java:18`: `key = "#userId"` thiếu `orgId`; org nào user mở trước sẽ quyết định quyền của họ ở mọi org.
- `MembershipService.java:21`, `:29` và `:33`: `evictPermissions` được gọi qua `this`, nên `@CacheEvict` không bao giờ chạy; thành viên đã bị xoá vẫn giữ quyền vô thời hạn.

**Nên sửa**
- `application.yml:11`: Caffeine nằm riêng từng pod và `expireAfterWrite` bị bỏ; một lần evict chỉ tới 1 trong 3 pod, các bản sao khác không bao giờ hết hạn, và `countries`/`plans` cũng mất TTL.

**Điểm tốt**
- `Set.copyOf` trả set bất biến, nên không caller nào sửa được instance dùng chung trong cache.
- `OrgAccess.can` mặc định từ chối khi không có `AppUser` đã đăng nhập.

**Test nên thêm**
- `@SpringBootTest` với cache thật: user là admin ở org 7 và viewer ở org 9, kiểm org 7 rồi org 9; mong `can(9, "project:delete")` là false.
- Xoá một thành viên rồi gọi lại `can` qua bean: mong false.
