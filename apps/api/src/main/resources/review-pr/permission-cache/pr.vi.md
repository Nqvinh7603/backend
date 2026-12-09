Mỗi request vào API của workspace đang kiểm quyền bằng một query join 3 bảng (membership, role, permission), chiếm 35% số query lên DB. PR này thêm bean `orgAccess` cho `@PreAuthorize` và cache kết quả.

**Thay đổi**
- `PermissionService.permissionsOf` có `@Cacheable`, trả `Set` bất biến vì instance trong cache dùng chung cho mọi caller.
- `OrgAccess.can(orgId, permission)` dùng trong `@PreAuthorize("@orgAccess.can(#orgId, 'project:write')")`; chưa đăng nhập thì trả `false`.
- `MembershipService`: đổi role hay xoá thành viên thì evict cache của user đó, nên không cần TTL nữa; bỏ `expireAfterWrite` và tăng `maximumSize` cho đủ chỗ.
- Dùng lại Caffeine đang có, không cần thêm Redis: mỗi pod trong 3 pod giữ cache riêng, nhanh hơn một hop mạng.

**Kiểm thử**
- Gọi `GET /orgs/7/projects` 100 lần: chỉ 1 query quyền.
- Unit test `MembershipService` với repository mock: `changeRole` lưu role mới, `removeMember` xoá membership.
