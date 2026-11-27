---
title: "Phân quyền, SSO và OAuth2: từ RBAC tới OpenID Connect"
description: "Hai case study phân quyền (RBAC và role + permission) với schema và Spring Security, kiểm tra quyền sở hữu, ABAC/ReBAC, case study SSO bằng cookie domain cha và cách làm chuẩn với IdP + OpenID Connect, OAuth2 khác OIDC thế nào, và lời giải bài tập JWT + permission bằng JDK 21."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-advanced
tags: [rbac, permission-based-access, sso, oauth2, openid-connect]
---

> Cụm bài **Bảo mật backend**: [1. Encoding, hash, mã hoá và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so) · [2. Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10) · [4. Xác thực: session, cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt) · **5. Phân quyền, SSO và OAuth2**

Xác thực trả lời "anh là ai", phân quyền trả lời "anh được làm gì, trên dữ liệu nào". OWASP Top 10 bản 2021 xếp **Broken Access Control** ở vị trí số 1; cấu trúc JWT ở [phần 4](/posts/xac-thuc-session-cookie-va-jwt).

:::summary
- RBAC thuần kiểm role trong code: role chồng lấn, bùng nổ, đổi quyền phải deploy.
- Mặc định: code kiểm permission (`flights:create`), role là dữ liệu đổi lúc runtime.
- Bẫy số 1 là IDOR: đưa `owner_id`/`tenant_id` vào truy vấn, trả 404.
- Permission trong JWT thì quyền cũ tới khi hết hạn; access token 5–15 phút.
- SSO bằng cookie domain cha tin mọi subdomain; chuẩn là IdP trung tâm + OIDC.
- OAuth2 uỷ quyền (access token), OIDC xác thực (ID token); app có người dùng dùng code + PKCE.

**Hình dung:** sân bay: cửa an ninh kiểm căn cước (xác thực), cửa ra máy bay kiểm thẻ lên tàu đúng chuyến (phân quyền trên đối tượng), IdP là quầy cấp thẻ chung.
:::

::::sheet
### RBAC thuần và giới hạn
**RBAC** (phân quyền theo vai trò) gán role cho user, code ghi role nào được gọi API nào. Đơn giản, nhưng role nằm **cứng trong code**.

- Role chồng lấn: OPERATOR và SUPPORT chỉ khác một quyền.
- Bùng nổ role: `OPERATOR_HN`, `OPERATOR_READONLY`… hàng trăm role.
- Đổi quyền phải sửa `@PreAuthorize` rồi deploy lại.

### Role cộng permission
**Permission = resource + action** (`flights:create`), **role = tập permission**. Code chỉ kiểm permission nên ổn định; role là dữ liệu, đổi lúc runtime.

```mermaid
flowchart TD
  U["User"] -->|"role_binding"| R["Role: OPERATOR"]
  R -->|"permission_binding"| P1["flights:create"]
  R --> P2["flights:read"]
  C["@PreAuthorize hasAuthority"] --> P1
```

### Quyền trên đối tượng: IDOR
`bookings:read` nói được đọc booking, không nói **booking nào**. Chỉ kiểm permission là lỗi **IDOR**: đổi id trên URL là đọc dữ liệu người khác.

```java
@PreAuthorize("hasAuthority('bookings:read')")
BookingDto get(long id, Jwt jwt) {
  return bookings
    .findByIdAndOwnerId(id, userId(jwt))
    .map(BookingDto::from)
    .orElseThrow(() -> notFound()); // 404
}
```

### Permission trong JWT hay tra lại
Nhét permission vào token thì không gọi DB, nhưng quyền **cũ tới khi token hết hạn**. Thường kết hợp hai cách.

| Cách | Được | Mất |
| --- | --- | --- |
| Permission trong token | Không gọi DB | Token to, quyền cũ |
| Tra mỗi request | Thu hồi gần tức thì | Thêm một lần tra |
| Kết hợp | Token 5–15 phút, quyền nhạy cảm tra lại | Phức tạp hơn |

### SSO và OAuth2, OIDC
Cookie domain cha chỉ chạy trong một domain và tin mọi subdomain. Cách chuẩn: **IdP trung tâm** giữ phiên toàn cục, app nói chuyện bằng **OpenID Connect**.

| | Access token | ID token |
| --- | --- | --- |
| Dành cho | API (resource server) | Client (app) |
| Trả lời | Được làm gì | Là ai |
| Định dạng | JWT hoặc opaque | Luôn là JWT |

### Ghi nhớ
- 401: không biết anh là ai; 403: biết nhưng không có quyền.
- Authorization code + PKCE cho mọi app có người dùng.
- Client credentials cho service gọi service.
- Implicit và password grant đã bị khuyến cáo bỏ.
### Điểm phỏng vấn
- Vì sao kiểm permission thay role? → Permission ổn định, role là dữ liệu đổi runtime.
- OAuth2 khác OIDC? → OAuth2 uỷ quyền, OIDC xác thực bằng ID token.
- Vì sao cần PKCE? → Code bị chặn vô dụng khi thiếu verifier.
### Lỗi thường gặp
- Kiểm permission mà quên kiểm sở hữu: IDOR, đọc được booking người khác.
- Dùng access token làm bằng chứng đăng nhập: bị chiếm tài khoản.
- Đặt token trên cookie domain cha: subdomain bị chiếm là mất phiên.
::::

## 1. Case study: RBAC thuần

**Ý chính:** RBAC (Role-Based Access Control) gán role cho user, code ghi role nào gọi API nào; đơn giản nhưng role nằm cứng trong code.

Hệ thống chuyến bay có admin, nhân viên vận hành, khách hàng:

```sql
CREATE TABLE app_user (user_id BIGINT PRIMARY KEY, username VARCHAR(64) NOT NULL UNIQUE);
CREATE TABLE role     (role_id BIGINT PRIMARY KEY, role_name VARCHAR(64) NOT NULL UNIQUE);
CREATE TABLE role_binding (
    user_id BIGINT NOT NULL REFERENCES app_user(user_id),
    role_id BIGINT NOT NULL REFERENCES role(role_id),
    PRIMARY KEY (user_id, role_id)
);
```

Token mang claim `"roles": ["ADMIN"]`; Spring Security 6 cần `@EnableMethodSecurity`:

```java
@PreAuthorize("hasAnyRole('ADMIN', 'OPERATOR')")
@PostMapping("/flights")
FlightDto create(@RequestBody @Valid CreateFlight cmd) { ... }
```

| Giới hạn | Ví dụ |
| --- | --- |
| Role chồng lấn | OPERATOR và SUPPORT chỉ khác quyền huỷ vé |
| Bùng nổ role | `OPERATOR_HN`, `OPERATOR_READONLY`… hàng trăm role |
| Đổi quyền phải deploy | Sửa `@PreAuthorize` rồi deploy lại |

::::deep[Spring Security: `hasRole`, `hasAuthority` và tiền tố]
:::pitfall[`hasRole('ADMIN')` kiểm authority `ROLE_ADMIN`, không phải `ADMIN`]{level=mid}
`hasRole('ADMIN')` tự thêm tiền tố và tìm authority `ROLE_ADMIN`; `hasAuthority('ADMIN')` tìm đúng chuỗi. Converter đọc claim `roles` thành `ADMIN` không tiền tố thì mọi `hasRole` trả 403 dù token đúng.

Resource server mặc định biến mỗi scope thành `SCOPE_<scope>`, nên kiểm scope phải viết `hasAuthority('SCOPE_flights:create')`. Chọn một quy ước, cấu hình `JwtGrantedAuthoritiesConverter` cho khớp, test cả được phép lẫn bị từ chối.
:::

Bùng nổ role nghĩa là tới hàng trăm role không ai dám xoá. Khi role đi qua JWT vào Spring Security, tiền tố `ROLE_` là chỗ hay sai.
::::

## 2. Case study: role + permission

**Ý chính:** **permission = resource + action**, **role = tập permission**; code chỉ kiểm permission nên ổn định, role là dữ liệu admin đổi lúc runtime.

```sql
CREATE TABLE permission (permission_id BIGINT PRIMARY KEY, permission_name VARCHAR(128) NOT NULL UNIQUE);
CREATE TABLE permission_binding (
    role_id       BIGINT NOT NULL REFERENCES role(role_id),
    permission_id BIGINT NOT NULL REFERENCES permission(permission_id),
    PRIMARY KEY (role_id, permission_id)
);
-- Quyền hiệu lực của một user
SELECT DISTINCT p.permission_name
FROM role_binding rb
JOIN permission_binding pb ON pb.role_id = rb.role_id
JOIN permission p          ON p.permission_id = pb.permission_id
WHERE rb.user_id = :userId;
```

Code viết `@PreAuthorize("hasAuthority('flights:create')")` và không đổi nữa; cho SUPPORT quyền huỷ vé chỉ là một `INSERT INTO permission_binding`. Bản Spring chạy thật: [refresh token xoay vòng và phân quyền theo permission](/posts/refresh-token-xoay-vong-va-phan-quyen-spring).

| Permission ở đâu | Được | Mất |
| --- | --- | --- |
| Trong token (claim `scope`) | Không gọi DB | Token to, quyền **cũ tới khi hết hạn** |
| Tra DB/cache mỗi request | Thu hồi gần tức thì | Thêm một lần tra |
| Kết hợp | Token 5–15 phút, quyền nhạy cảm tra lại | Phức tạp hơn |

::::deep[Giới hạn của permission và hệ quả của quyền nằm trong token]
- Bản Spring kia lấy permission từ database qua `AuthorizationManager` tự viết, kết hợp `@PreAuthorize`.
- Giới hạn: resource càng nhỏ thì permission càng khó quản lý; không diễn đạt trực tiếp quyền **từng field** (xem chuyến bay nhưng không xem giá vốn).
- Permission trong token: mọi service đọc được ngay; header vượt 8 KB là chạm giới hạn mặc định của nhiều proxy và Tomcat.
- Token chỉ mang danh tính: tra DB hoặc cache TTL ngắn (xoá khi đổi binding), token nhỏ, thêm một lần tra trên đường nóng.
- Kết hợp: access token mang quyền thô; quyền nhạy cảm (chuyển tiền, xoá dữ liệu) tra lại lúc gọi; thu hồi khẩn cấp bằng danh sách chặn theo `sub` hoặc `jti`.

:::pitfall[Đổi quyền trong DB không làm thay đổi token đã phát]{level=mid}
Gỡ role trong DB không ảnh hưởng token user đang cầm: token vẫn hợp lệ với quyền cũ tới `exp`. Kịch bản kinh điển: nhân viên nghỉ việc vẫn gọi được API admin thêm vài giờ vì access token để hạn 24 giờ.

Cách chữa: access token ngắn, lúc đổi refresh token kiểm lại quyền hiện tại, nghiệp vụ nhạy cảm kiểm quyền từ nguồn sự thật.
:::
::::

## 3. Vượt ra ngoài role và permission

**Ý chính:** permission nói "loại việc gì", không nói "trên đối tượng nào"; sở hữu và tenant kiểm riêng.

`bookings:read` không nói **booking nào**: `GET /bookings/{id}` chỉ kiểm permission là lỗi IDOR (Insecure Direct Object Reference), đổi id trên URL là đọc dữ liệu người khác.

```java
@GetMapping("/bookings/{id}")
@PreAuthorize("hasAuthority('bookings:read')")
BookingDto get(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
    return bookings.findByIdAndOwnerId(id, Long.parseLong(jwt.getSubject()))  // sở hữu nằm trong câu truy vấn
            .map(BookingDto::from)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
}
```

:::pitfall[Kiểm permission mà không kiểm quyền sở hữu là lỗ hổng IDOR]{level=senior}
Mọi endpoint nhận id từ client phải kiểm quan hệ user–đối tượng: điều kiện trong truy vấn (`WHERE id = ? AND owner_id = ?`, hoặc `@TenantId` của Hibernate 6), trả 404. Test: user A gọi id của user B, mong đợi 404.
:::

| Mô hình | Hợp khi |
| --- | --- |
| Role + permission | Mặc định, cộng điều kiện sở hữu/tenant trong truy vấn |
| **ABAC** (OPA, Cedar) | Quy tắc theo thuộc tính: chi nhánh, giờ làm việc |
| **ReBAC** (OpenFGA, SpiceDB) | Quy tắc theo quan hệ: chia sẻ thư mục |

::::deep[Multi-tenant, ABAC, ReBAC và quyền từng field]
- `hasAuthority('bookings:read')` trả lời "có được đọc booking không", không trả lời "có được đọc booking số 42 không". Quan hệ cần kiểm: chủ sở hữu, cùng tenant. Trả 404 để không lộ sự tồn tại.
- So sánh: **RBAC thuần** đơn giản, đủ cho hệ thống nội bộ ít vai trò, nhưng đổi quyền cần deploy, role dễ bùng nổ. **Role + permission**: code ổn định, đổi quyền lúc runtime; mặc định cho đa số backend, nhưng không tự diễn đạt quyền sở hữu hay ngữ cảnh. **ABAC**: chính sách khó đọc, khó test, khó trả lời "ai có quyền gì". **ReBAC**: hợp với chia sẻ và phân cấp; phải đồng bộ quan hệ sang hệ thống quyền, thêm độ trễ. Chỉ lên ABAC/ReBAC khi quy tắc thật sự đòi hỏi.

**Multi-tenant.** Với SaaS, mọi quyền có phạm vi tenant: `role_binding` thêm `tenant_id`, token mang tenant đang làm việc, mọi truy vấn lọc theo tenant. Row-Level Security của PostgreSQL (DB tự lọc dòng theo chính sách) là lớp phòng thủ thứ hai.

**ABAC và ReBAC.**

- **ABAC** (Attribute-Based — theo thuộc tính): "chi nhánh Hà Nội chỉ sửa chuyến khởi hành từ HAN, trong giờ làm việc". Thường tách ra policy engine như Open Policy Agent hay AWS Cedar.
- **ReBAC** (Relationship-Based — theo quan hệ): chia sẻ thư mục cha thì xem được file con. Theo mô hình Google Zanzibar; bản mã nguồn mở là OpenFGA, SpiceDB.
- **Quyền từng field** thường làm ở tầng trả dữ liệu: DTO theo quyền, che field khi thiếu quyền. Đừng dựa vào frontend ẩn cột.
::::

## 4. Case study: Single Sign-On cho hai web app

**Ý chính:** SSO (đăng nhập một lần, dùng nhiều app) bằng cookie domain cha tin mọi subdomain và không qua được domain khác; cách chuẩn là IdP trung tâm + OpenID Connect.

### 4.1. Bài toán và một thiết kế bằng cookie

Hai web app `sub1.domain.com` và `sub2.domain.com` chung database danh tính. Yêu cầu: (1) U1 đăng nhập ở sub1 thì vào sub2 cũng đã đăng nhập; (2) trên cùng trình duyệt, U1 ở sub1 và U2 ở sub2 cùng lúc. Thiết kế hay gặp: App 1 kiêm máy chủ xác thực, đặt token vào cookie host-only và cookie `Domain=domain.com`; App 2 nhận cookie domain cha rồi hỏi App 1.

::::deep[Từng bước thiết kế cookie, tên cookie và yêu cầu "hai user cùng lúc"]
U1 đăng nhập ở sub1, App 1 đặt token vào cookie host-only của `sub1.domain.com` và cookie `Domain=domain.com`:

| Cookie cho | Sau khi U1 đăng nhập | Sau khi U2 đăng nhập ở sub2 |
| --- | --- | --- |
| domain.com | token1_u1 | token2_u2 (bị ghi đè) |
| sub1.domain.com | token1_u1 | token1_u1 |
| sub2.domain.com | (chưa có) | token2_u2 |

U1 mở sub2: trình duyệt gửi cookie của `domain.com`, App 2 hỏi App 1 "token này hợp lệ không", được xác nhận thì trả tài nguyên. Khi U2 đăng nhập ở sub2, mỗi app **ưu tiên cookie host-only của mình, không có mới dùng cookie domain cha**, nên hai user cùng tồn tại.

Hai cookie cùng tên thì trình duyệt gửi cả hai mà không đảm bảo thứ tự. Vì thế phải đặt **tên khác nhau** (`sid_sub1`, `sid_shared`) thì quy tắc "ưu tiên của mình" mới làm được.

Yêu cầu (2) cũng lạ: SSO là một người đăng nhập một lần. Nhu cầu thật thường là "chuyển tài khoản" hoặc "admin đóng vai user" (impersonation có audit log). Cả hai nên được thiết kế tường minh, không dựa vào thứ tự cookie.

Cookie host-only chỉ gửi về đúng host đó (không có `Domain`); cookie `Domain=domain.com` gửi tới mọi subdomain. Mỗi app ưu tiên cookie host-only của mình.
::::

### 4.2. Đúng ở đâu, sai ở đâu

| Vấn đề | Hệ quả |
| --- | --- |
| Mọi subdomain đều được tin | Đọc và ghi đè được token |
| Chỉ một domain cha | Thêm app ở `otherbrand.com` là làm lại |
| App phụ thuộc nhau | App 2 cần App 1 lúc chạy, chung bảng mật khẩu |

:::pitfall[Cookie trên domain cha biến mọi subdomain thành một phần của biên bảo mật]{level=senior}
Đặt token với `Domain=example.com` thì một subdomain bị chiếm (subdomain takeover) là đủ để đánh cắp phiên hoặc ép phiên (cookie tossing). Tốt hơn: IdP trung tâm với cookie host-only `__Host-` cho từng app.
:::

::::deep[Subdomain nào nguy hiểm, và nếu buộc phải chia sẻ cookie]
- Cơ chế cookie trong thiết kế trên là đúng; ba vấn đề kia chỉ lộ ra ngoài lớp học. App 2 và App 1 cùng đọc chung bảng mật khẩu.
- Mọi subdomain (blog, landing page do agency làm, CNAME trỏ tới dịch vụ đã huỷ) đều nhận và ghi đè được token.
- Buộc phải chia sẻ: chỉ cho host kiểm soát chặt, cookie `Secure; HttpOnly; SameSite=Lax`, kiểm kê DNS thường xuyên.
::::

### 4.3. Cách làm chuẩn: IdP trung tâm + OpenID Connect

**Identity Provider** (IdP: Keycloak, Auth0, Okta, Entra ID, Cognito) là nơi duy nhất giữ mật khẩu, MFA và **phiên toàn cục**; mỗi app là client có phiên và cookie host-only riêng.

```mermaid
sequenceDiagram
    participant B as Trình duyệt
    participant A1 as App 1
    participant A2 as App 2
    participant IdP as IdP
    B->>A1: Mở app 1, chưa có phiên
    A1-->>B: Redirect tới IdP kèm state và code_challenge
    B->>IdP: Nhập mật khẩu và MFA
    IdP-->>B: Đặt phiên toàn cục, redirect về App 1 kèm code
    B->>A1: Callback với code
    A1->>IdP: Đổi code lấy ID token và access token kèm code_verifier
    B->>A2: Mở app 2, chưa có phiên
    A2-->>B: Redirect tới IdP
    IdP-->>B: Đã có phiên toàn cục, redirect về App 2 kèm code
```

Lần hai không cần mật khẩu vì trình duyệt đã có phiên ở IdP: đó là SSO, qua mọi domain. **Đăng xuất** là phần khó: xoá phiên ở một app không xoá phiên IdP.

Hai app nội bộ ít người dùng thì cookie tạm được; từ ba app hoặc có người dùng bên ngoài thì đi IdP.

::::deep[Cookie hay IdP, ba kiểu đăng xuất của OIDC, và SAML 2.0]
- App không đọc DB danh tính. IdP là dịch vụ chuyên lo đăng nhập.
- **Cookie domain cha + một app kiêm auth server**: nhanh, không thêm thành phần; chỉ trong một domain cha, mọi subdomain nằm trong biên tin cậy, app phụ thuộc lẫn nhau, logout và MFA tự làm.
- **IdP + OIDC**: qua mọi domain, mật khẩu ở một chỗ, MFA và social login cấu hình tập trung, logout có chuẩn. Cái giá là vận hành IdP (cần HA) hoặc trả tiền dịch vụ, và phải hiểu đúng flow.

- **RP-initiated logout**: app redirect tới `end_session_endpoint` của IdP để huỷ phiên toàn cục.
- **Back-channel logout**: IdP gọi server-to-server tới từng app với `logout_token` có chữ ký. Đáng tin nhất.
- **Front-channel logout**: IdP mở iframe tới từng app. Ngày càng kém tin cậy vì trình duyệt chặn cookie bên thứ ba.

Doanh nghiệp lớn vẫn dùng **SAML 2.0**: cùng ý tưởng IdP, nhưng trao đổi XML assertion có chữ ký, nặng và dễ sai (XML signature wrapping). Hệ thống mới nên dùng OIDC; Keycloak làm cầu nối được cả hai.
::::

## 5. OAuth 2.0 và OpenID Connect

**Ý chính:** OAuth 2.0 là **uỷ quyền** (access token để gọi API với scope giới hạn); OpenID Connect là **xác thực** trên OAuth, thêm ID token cho biết user là ai.

Giống chìa khoá phụ cho người giữ xe: mở được xe, nhưng không chứng minh người cầm là chủ.

| | Access token | ID token |
| --- | --- | --- |
| Dành cho | Resource server (API) | Client (app) |
| Trả lời | Được làm gì (scope) | Là ai |
| Định dạng | JWT hoặc chuỗi opaque | Luôn là JWT |

:::pitfall[Dùng access token của OAuth2 làm bằng chứng đăng nhập]{level=senior}
Kẻ tấn công đem access token cấp cho app của họ sang app của bạn. Đăng nhập thì kiểm ID token: chữ ký, `iss`, `aud` là client id của mình, `exp`, `nonce`.
:::

| Grant type | Dùng cho |
| --- | --- |
| **Authorization code + PKCE** | Mọi app có người dùng |
| **Client credentials** | Service gọi service |
| **Refresh token** | Làm mới; public client thì xoay vòng |
| **Device code** | TV, CLI |
| **Implicit**, **password** | Đã bị khuyến cáo bỏ (RFC 9700) |

PKCE: client gửi `code_challenge = SHA256(code_verifier)`, đổi code thì gửi verifier, nên chặn được code cũng vô dụng.

::::deep[ID token, OAuth 2.1 và cấu hình Spring Boot 3]
- OIDC thêm scope `openid`, **ID token** (luôn là JWT, mang `sub`, `iss`, `aud`, `nonce`), endpoint userinfo và discovery. Access token chỉ chứng minh "ai đó cho một client quyền gọi API". "Đăng nhập bằng OAuth" kiểu nhận access token rồi gọi API profile đã gây nhiều lỗi chiếm tài khoản. Ngược lại, API không nhận ID token thay access token.
- Grant type là cách client xin token. `state` chống CSRF ở callback.

:::til[OAuth 2.1 gộp các best practice: PKCE cho mọi client, bỏ implicit và password]{level=mid}
OAuth 2.1 (draft của IETF) không thêm khái niệm mới mà gom khuyến nghị thành chuẩn:

- PKCE bắt buộc cho mọi client, kể cả confidential client.
- Bỏ implicit và password grant.
- Redirect URI so khớp chính xác.
- Refresh token của public client phải xoay vòng hoặc ràng buộc người gửi.
- Không đặt bearer token trên query string.
:::

**Spring Boot 3**: web app dùng `.oauth2Login(...)`, API là resource server, service gọi service dùng `client_credentials`.

**Web app đăng nhập qua IdP**: khai báo `spring.security.oauth2.client.registration.<id>` và `provider.<id>.issuer-uri`, bật `.oauth2Login(...)`, dùng `OidcClientInitiatedLogoutSuccessHandler` để đăng xuất cả ở IdP.

**API nhận token**: `spring.security.oauth2.resourceserver.jwt.issuer-uri`. Spring tự lấy JWKS, kiểm chữ ký, `iss`, `exp` (thêm validator cho `aud`):

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http
            .authorizeHttpRequests(a -> a
                    .requestMatchers(HttpMethod.POST, "/flights").hasAuthority("SCOPE_flights:create")
                    .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))   // scope -> SCOPE_*
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .build();
}
```

**Service gọi service**: đăng ký grant `client_credentials`, để `OAuth2AuthorizedClientManager` lấy, cache và làm mới token. Từ Spring Security 6.4, gắn vào `RestClient` bằng `OAuth2ClientHttpRequestInterceptor`. Đừng tự cache token trong biến static.
::::

## Bài tập

### Bài tập: JWT + phân quyền theo permission

**Đề**: xác thực bằng JWT, phân quyền theo role + permission. User và permission cố định trong code (map username → danh sách permission). API đăng nhập trả JWT chứa username, user id và scope. Mỗi API khai báo permission cần có; request tới thì kiểm token rồi kiểm permission.

**Ý tưởng lời giải** (JDK 21 thuần): chốt cứng HS256 (không tin `alg` trong header), so chữ ký bằng `MessageDigest.isEqual`, route không khai báo thì 404 (mặc định từ chối). **401** là không biết anh là ai, **403** là biết nhưng không có quyền.

::::deep[Lời giải JDK 21: code, kết quả chạy và cải thiện của senior]
HS256 bằng `javax.crypto.Mac`, server bằng `com.sun.net.httpserver`, bảng route khai báo permission.

```java
record User(long id, String password, List<String> permissions) {}
record Route(String method, String path, String permission) {}
record Principal(long userId, String username, Set<String> scopes) {}

static final Map<String, User> USERS = Map.of(
        "alice", new User(1, "alice-pw", List.of("flights:create", "flights:list")),
        "bob",   new User(2, "bob-pw",   List.of("flights:list")));
static final List<Route> ROUTES = List.of(
        new Route("GET", "/flights", "flights:list"), new Route("POST", "/flights", "flights:create"));

// issue(): payload {iss, sub, username, user_id, scope: "a b", iat, exp = iat + 600},
// token = b64url(header) + "." + b64url(payload) + "." + b64url(hmac(...))
static Optional<Principal> verify(String token, long now) {
    String[] parts = token.split("\\.");
    if (parts.length != 3 || !decode(parts[0]).contains("\"alg\":\"HS256\"")) return Optional.empty();
    if (!MessageDigest.isEqual(hmac(parts[0] + "." + parts[1]), B64D.decode(parts[2]))) return Optional.empty();
    Map<String, String> claims = parseClaims(decode(parts[1]));
    if (!ISSUER.equals(claims.get("iss")) || now >= Long.parseLong(claims.get("exp"))) return Optional.empty();
    return Optional.of(new Principal(Long.parseLong(claims.get("user_id")), claims.get("username"),
            Set.of(claims.get("scope").split(" "))));
}

static void api(HttpExchange ex) throws IOException {
    var route = ROUTES.stream().filter(r -> r.method().equals(ex.getRequestMethod())
            && r.path().equals(ex.getRequestURI().getPath())).findFirst();
    if (route.isEmpty()) { send(ex, 404, "not_found"); return; }
    String auth = ex.getRequestHeaders().getFirst("Authorization");
    if (auth == null) { send(ex, 401, "missing_token"); return; }
    var p = auth.startsWith("Bearer ")
            ? verify(auth.substring(7), Instant.now().getEpochSecond()) : Optional.<Principal>empty();
    if (p.isEmpty()) { send(ex, 401, "invalid_token"); return; }          // kèm WWW-Authenticate: Bearer
    if (!p.get().scopes().contains(route.get().permission())) { send(ex, 403, "insufficient_scope"); return; }
    send(ex, 200, "ok " + p.get().username());
}
```

Chạy `java AuthzServer.java` (JDK 21); `main` gọi lần lượt các tình huống bằng `HttpClient` ("forged scope" là bob tự thêm `flights:create` vào payload và giữ chữ ký cũ):

```text
POST /login   alice             -> 200 {"access_token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3...
POST /login   sai pw            -> 401 invalid_credentials
GET  /flights no token          -> 401 missing_token
GET  /flights bob               -> 200 ok bob
POST /flights bob               -> 403 insufficient_scope
POST /flights alice             -> 200 ok alice
POST /flights bob forged scope  -> 401 invalid_token
GET  /flights expired           -> 401 invalid_token
GET  /nope    alice             -> 404 not_found
```

Payload chỉ là Base64url nên bob đọc và sửa được, nhưng chữ ký cũ không còn khớp.

Senior sẽ cải thiện:

- Secret ≥256 bit từ secret manager kèm `kid` để xoay khoá, hoặc RS256/ES256 để service khác chỉ cần public key.
- Mật khẩu băm bằng Argon2id hoặc bcrypt ([phần 2](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)).
- Thư viện JWT đã kiểm chứng (Nimbus) thay vì tự parse; kiểm thêm `aud`, `nbf`, lệch giờ.
- Permission đọc từ DB theo schema mục 2; và kiểm quyền sở hữu.
::::

::::deep[Lời giải cùng bài trong Spring Security 6]
Viết theo tài liệu, chưa chạy. Login ký token bằng `JwtEncoder` (`NimbusJwtEncoder` với `ImmutableSecret`), phần kiểm là resource server ở mục 5:

```java
var claims = JwtClaimsSet.builder()
        .issuer(ISSUER).subject(String.valueOf(user.id()))
        .issuedAt(now).expiresAt(now.plus(Duration.ofMinutes(10)))
        .claim("username", user.username()).claim("user_id", user.id())
        .claim("scope", String.join(" ", user.permissions())).build();
String token = jwtEncoder.encode(JwtEncoderParameters.from(
        JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();

@PreAuthorize("hasAuthority('SCOPE_flights:create')")
@PostMapping("/flights")
FlightDto create(@RequestBody @Valid CreateFlight cmd) { ... }
```

`JwtGrantedAuthoritiesConverter` mặc định tách claim `scope` thành authority `SCOPE_...`. Muốn đọc claim khác hay đổi tiền tố thì cấu hình nó trong một `JwtAuthenticationConverter`.
::::

### Bài 2: SSO khi có app ở domain khác

Thêm app thứ ba ở `partner-portal.com`. Vì sao thiết kế cookie domain cha hỏng, thay bằng gì?

::::deep[Lời giải bài 2]
Cookie của `domain.com` không bao giờ được gửi tới `partner-portal.com`.

Thay bằng: dựng Keycloak ở `sso.domain.com`, ba client (redirect URI so khớp chính xác), authorization code + PKCE, phiên riêng từng app trong cookie host-only `__Host-SESSION`. API là resource server kiểm `iss` và `aud`, bật back-channel logout. Dữ liệu user về IdP; app chỉ lưu `sub` làm khoá liên kết.
::::

## Ghi nhớ

- [ ] Vì sao kiểm permission ổn định hơn kiểm role.
- [ ] Vì sao `hasAuthority('bookings:read')` chưa đủ; sửa IDOR trong truy vấn.
- [ ] Permission trong JWT hay tra mỗi request; thu hồi quyền nhanh.
- [ ] Ba điểm yếu của SSO bằng cookie domain cha; flow IdP + OIDC + PKCE.
- [ ] Access token khác ID token: ai dùng, trả lời câu gì.
- [ ] 401: không biết anh là ai; 403: biết nhưng không có quyền.

Đọc thêm cho thời AI: [Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm), khi input không tin cậy đi vào một LLM có tool.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| authorization | /ˌɔː.θɚ.əˈzeɪ.ʃən/ | phân quyền | "Authorization runs after authentication and decides what you may do." |
| role-based access control | /roʊl beɪst ˈæk.ses kənˈtroʊl/ | phân quyền theo vai trò | "Pure role-based access control leads to role explosion." |
| permission | /pɚˈmɪʃ.ən/ | quyền (resource + action) | "Our code checks permissions, never role names." |
| object-level authorization | /ˈɑːb.dʒekt ˈlev.əl/ | kiểm quyền trên từng đối tượng | "Object-level authorization is what stops IDOR." |
| insecure direct object reference | /ˌɪn.sɪˈkjʊr dɚˈekt/ | truy cập đối tượng qua id không kiểm quyền | "Changing the id in the URL exposed other users' bookings." |
| single sign-on | /ˈsɪŋ.ɡəl saɪn ɑːn/ | đăng nhập một lần | "Single sign-on means one global session at the identity provider." |
| identity provider | /aɪˈden.t̬ə.t̬i prəˈvaɪ.dɚ/ | nhà cung cấp danh tính | "The identity provider is the only place that sees passwords." |
| cookie tossing | /ˈkʊk.i ˈtɑː.sɪŋ/ | ghi đè cookie từ subdomain khác | "A compromised subdomain can do cookie tossing." |
| ID token | /aɪ diː ˈtoʊ.kən/ | token danh tính của OIDC | "The client validates the ID token's audience and nonce." |
| back-channel logout | /bæk ˈtʃæn.əl ˈlɑːɡ.aʊt/ | đăng xuất qua kênh server-server | "Back-channel logout ends sessions in every app." |

