# Phân quyền, cờ tính năng và gói trả phí

Tài liệu học nhanh cho khu `/admin/access` (API module `access` + `rbac`, web `features/admin`, `features/shell`).

## 1. Ba câu hỏi khác nhau, ba cơ chế khác nhau

| Câu hỏi | Cơ chế | Ai đổi | Ví dụ |
| --- | --- | --- | --- |
| Người này **được làm** gì trong khu quản trị? | **RBAC**: vai trò → quyền (`role`, `role_permission`, `app_user.role_id`) | Chủ site / admin, ở màn Vai trò | `members.approve` mới xác nhận được đơn |
| Tính năng chưa ra mắt **mở cho ai**? | **Cờ tính năng**: một nhóm người xem (`feature_flag.audience`) | Người có `features.manage`, ở màn Tính năng | Review PR: chỉ chủ site → mọi thành viên |
| Người này **đã trả tiền** cho gì? | **Gói**: Pro / Max tính từ `entitlement` | Thanh toán, quà, admin cấp Pro | Câu hỏi Pro, giới hạn Max |

Tách ra vì chúng thay đổi theo nhịp khác nhau và sai theo cách khác nhau:

- Quyền gắn với **trách nhiệm** (ai được xoá bình luận). Nó phải chặt: thiếu quyền là 403, và code kiểm từng endpoint.
- Cờ gắn với **thời điểm ra mắt**. Nó tạm thời: ra mắt xong thì cờ ở `EVERYONE` rồi có thể xoá khỏi code.
- Gói gắn với **tiền**. Nó có hạn, có lịch sử, có hoàn tiền; không ai "gán" Pro như gán vai trò.

Vì vậy PRO, MAX, MEMBER, GUEST **không phải vai trò**: chúng là *nhóm người xem* suy ra từ phiên đăng nhập và gói. Cờ và mục menu dùng chung một thang nhóm người xem (`Audience`):

```
OFF < OWNER < STAFF < MAX < PRO < MEMBER < EVERYONE
```

Mỗi nhóm gồm cả các nhóm bên trái nó (OWNER ⊂ STAFF ⊂ … ⊂ EVERYONE), nên chủ site luôn thử được thứ thành viên sắp nhận. STAFF là người có ít nhất một quyền quản trị.

## 2. Mô hình dữ liệu

```mermaid
erDiagram
    app_user }o--|| role : "role_id (một vai trò)"
    role ||--o{ role_permission : có
    permission ||--o{ role_permission : "được gán"
    app_user ||--o{ entitlement : "Pro / Max"
    feature_flag ||--o{ menu_item : "required_flag (tuỳ chọn)"
    permission ||--o{ menu_item : "required_permission (tuỳ chọn)"
    app_user ||--o{ audit_log : "actor_id"

    feature_flag { varchar key PK
      varchar audience
      varchar note
      bigint updated_by
      timestamptz updated_at }
    menu_item { varchar key PK
      varchar group_key
      varchar label_vi
      varchar label_en
      varchar path
      varchar icon
      int sort_order
      boolean visible
      varchar badge
      varchar audience }
```

- `permission` và `feature_flag` là **danh mục do code định nghĩa** (`Permission.java`, `Flag.java`). Bảng chỉ giữ dữ liệu đổi được (ai có quyền, ai thấy cờ). Giao diện không tạo được quyền hay cờ mới, vì không có dòng code nào kiểm chúng. Test giữ enum và bảng khớp nhau.
- Mỗi người **một vai trò** (`app_user.role_id`, có từ V5; đây chính là bảng `user_role` với ràng buộc "tối đa một"). Không làm nhiều vai trò mỗi người vì hạng (`rank`) chặn leo thang theo *một* con số: chỉ quản lý được người và vai trò xếp dưới mình. Cần quyền ghép thì tạo vai trò tuỳ chỉnh.
- Vai trò có sẵn (không xoá được): OWNER (100, mọi quyền, không sửa được, chỉ có qua `OWNER_EMAILS`), ADMIN (80), EDITOR (50), MODERATOR (40: kiểm duyệt bình luận, duyệt đóng góp), CONTRIBUTOR (20: sửa nội dung, đang dành sẵn), MEMBER (10: không có quyền quản trị). Vai trò tuỳ chỉnh tạo ở tab Vai trò.
- Quyền tách theo endpoint (V57): `analytics.read` (hoạt động, nguồn, phễu, giới thiệu), `orders.view` (xem đơn, yêu cầu Pro, cảnh báo) tách khỏi `members.approve` (hành động), `plans.manage` (gói, mã giảm giá, mã quà). Vai trò nào có quyền cũ thì được thêm quyền mới, nên không ai mất gì.
- `users.detail` và `users.impersonate` là quyền **chỉ của chủ sở hữu** (`ownerOnly`): server từ chối trao cho vai trò khác, kể cả khi chính OWNER bấm.
- `menu_item` chỉ chứa nhóm Chính và Của tôi. Nhóm Quản trị suy ra từ quyền trong code (`features/admin/sections.ts`), để không ai ẩn được lối vào `/admin/access`.

## 3. Một request đi qua những gì

```mermaid
sequenceDiagram
    participant B as Trình duyệt
    participant P as Next proxy
    participant F as AccountStatusFilter
    participant C as Controller
    participant S as FeatureFlags
    B->>P: GET /review-pr/
    P->>C: GET /api/auth/session (cookie)
    F->>F: đọc vai trò + quyền từ DB (1 query) → ROLE_*, PERM_*
    C->>S: isEnabled(REVIEW_PR, authentication)
    S-->>C: audience từ cache, so với người xem
    C-->>P: { reviewPr: true/false }
    P-->>B: trang, hoặc 404
```

1. **Quyền:** `AccountStatusFilter` nạp lại vai trò và quyền từ DB ở *mỗi* request, nên đổi vai trò có hiệu lực ngay lượt sau, không cần đăng nhập lại. Endpoint quản trị kiểm bằng `@PreAuthorize("hasAuthority('PERM_…')")`.
2. **Cờ:** mọi cổng hỏi `FeatureFlags.isEnabled(flag, authentication)`: endpoint (404 nếu tắt), `/api/auth/session` (proxy của web 404 trang), `/api/me` (`features.*` cho giao diện).
3. **Menu:** `GET /api/menu` trả các mục người này được thấy (đã lọc theo `visible`, nhóm người xem, cờ, quyền). Web vẽ sidebar từ đó; API lỗi thì vẽ menu tĩnh trong `nav.ts`. Ẩn mục chỉ là giao diện: trang vẫn có cổng riêng.

## 4. Cache và lúc nào thay đổi có hiệu lực

| Dữ liệu | Cách đọc | Hiệu lực sau khi sửa |
| --- | --- | --- |
| Vai trò, quyền | Mỗi request một query (không cache, không phiên bản) | Request kế tiếp, không cần đăng nhập lại |
| Cờ, menu | Caffeine (`feature-flags`, `menu-items`), TTL 60 s | Request kế tiếp trên máy chủ đã sửa; tối đa 60 s trên máy chủ khác |

Vì sao cache cờ mà không cache quyền? Cờ được đọc ở gần như mọi trang (menu, proxy) và đổi vài lần một tháng; quyền thì nhạy cảm, nên luôn đọc mới (một query theo khoá chính, rẻ).

Cache bị **xoá sau khi transaction commit** (`AfterCommit.clear`), không phải trước. Nếu xoá trước commit, một request song song có thể đọc dòng cũ và nhét lại vào cache cho tới hết TTL.

**Biến môi trường và bảng, cái nào thắng?** `REVIEW_PR_PUBLIC`, `LEVEL_TEST_PUBLIC`, `INCIDENT_LABS_PUBLIC`, `NOTEBOOK_PUBLIC` bằng `true` *ghim* cờ ở nhóm ra mắt và thắng bảng (màn Tính năng khoá ô chọn và nói vì sao). Không đặt hay `false` thì bảng quyết. Chọn vậy để một lần deploy đã ra mắt không bị ai vô tình tắt từ giao diện; muốn quản lý ở giao diện thì gỡ biến.

## 5. Rào chắn

- Server luôn là nơi quyết: ẩn ở giao diện chỉ là cho gọn mắt.
- Đổi cờ cần `features.manage`, sửa menu cần `menu.manage` (mặc định chỉ OWNER có). Mọi thay đổi ghi `audit_log` (`feature.change`, `menu.update`, `menu.reorder`).
- Mở một cờ tới nhóm ra mắt hay Mọi người phải bấm xác nhận "Ra mắt".
- Mỗi cờ chỉ nhận các nhóm hợp lý với nó (Pro Max chỉ có Quản trị xem trước / Mọi người).
- Cờ không có dòng trong bảng, hoặc mục menu trỏ tới cờ code không còn biết, thì **đóng**, không bao giờ mở nhầm.
- Hạng vai trò chặn leo thang: không ai trao quyền mình không có, không ai sửa vai trò ngang hay trên mình, OWNER chỉ có qua `OWNER_EMAILS`.
- **Không tự cắt đường về:** không ai sửa được vai trò của chính mình hay đổi vai trò của chính mình (`RbacPolicy.checkCanEdit`, `UserPolicy`).
- **Luôn còn người quản lý quyền:** mọi thay đổi vai trò, quyền hay trạng thái người dùng mà để lại 0 người đang hoạt động có `roles.manage` thì bị từ chối và rollback (`RoleService.requireAccessManagerLeft`). OWNER có mọi quyền và không sửa được, nên chừng nào còn một chủ sở hữu thì luôn có đường về.
- Mọi thay đổi vai trò, quyền, người dùng, lời mời, cờ, menu đều vào `audit_log`; tab Phân quyền › Nhật ký lọc đúng các thao tác đó (`GET /api/admin/audit?prefix=role.&prefix=feature.…`).

## 6. Thêm một cờ hay một quyền trong 3 bước

**Cờ tính năng mới** (ví dụ `incident_labs`, `notebook` đã làm đúng như vậy):

1. Thêm hằng vào `Flag.java` (khoá, tên cho web, nhóm ra mắt, biến môi trường nếu có).
2. Migration mới: `insert into feature_flag (key, audience, note) values ('incident_labs', 'OWNER', '…');`
3. Ở cổng của tính năng: `if (!flags.isEnabled(Flag.INCIDENT_LABS, authentication)) throw new NotFoundException(...)`. Thêm tên hiển thị vào `access-strings.ts`. Muốn có mục menu thì thêm dòng `menu_item` với `required_flag`.

**Quyền mới** (ví dụ `notebook.edit`):

1. Thêm hằng vào `Permission.java`.
2. Migration mới: `insert into permission …` và gán cho OWNER (và vai trò cần nó).
3. Đặt `@PreAuthorize("hasAuthority('PERM_notebook.edit')")` lên endpoint; ở web thêm quyền vào tab trong `sections.ts` nếu có màn quản trị.
