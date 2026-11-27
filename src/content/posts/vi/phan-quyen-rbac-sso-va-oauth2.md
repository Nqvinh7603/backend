---
title: "Phân quyền, SSO và OAuth2: từ RBAC tới OpenID Connect"
description: "Vì sao kiểm role chưa đủ và đổi id trên URL là đọc được dữ liệu người khác: role + permission, kiểm quyền sở hữu, ABAC/ReBAC, SSO bằng cookie domain cha so với IdP + OpenID Connect, OAuth2 khác OIDC, OAuth 2.1 và Spring Security 7; cách duyệt code phân quyền do AI viết."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-advanced
tags: [rbac, permission-based-access, sso, oauth2, openid-connect]
---

> Cụm bài **Bảo mật backend**: [1. Encoding, hash, mã hoá và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so) · [2. Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10) · [4. Xác thực: session, cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt) · **5. Phân quyền, SSO và OAuth2**

:::summary
```mermaid
flowchart LR
  A["Anh là ai: token"] --> P["Được làm gì: permission"]
  P --> O["Trên đối tượng nào: owner, tenant"]
  O --> D["Dữ liệu"]
```

- Phân quyền hỏi ba câu: anh là ai, được làm loại việc gì, trên đối tượng nào. Thiếu câu thứ ba là IDOR.
- Mặc định: code kiểm permission (`flights:create`), role là dữ liệu đổi lúc runtime; sở hữu và tenant nằm trong câu truy vấn.
- Permission trong JWT thì quyền cũ tới khi hết hạn; access token 5–15 phút, quyền nhạy cảm tra lại.
- SSO bằng cookie domain cha tin mọi subdomain; cách chuẩn là IdP trung tâm + OpenID Connect.
- OAuth2 uỷ quyền (access token), OIDC xác thực (ID token); mọi client dùng authorization code + PKCE.

**Đọc tiếp nếu:** API của bạn nhận id từ client, bạn sắp thêm SSO, hoặc sắp duyệt code Spring Security do AI viết.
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
- Authorization code + PKCE cho mọi client có người dùng.
- Client credentials cho service gọi service.
- Implicit và password grant đã bị bỏ (RFC 9700, OAuth 2.1; Spring Security 7 gỡ password grant).
### Điểm phỏng vấn
- Vì sao kiểm permission thay role? → Permission ổn định, role là dữ liệu đổi runtime.
- OAuth2 khác OIDC? → OAuth2 uỷ quyền, OIDC xác thực bằng ID token.
- Vì sao cần PKCE? → Code bị chặn vô dụng khi thiếu verifier.
### Lỗi thường gặp
- Kiểm permission mà quên kiểm sở hữu: IDOR, đọc được booking người khác.
- Dùng access token làm bằng chứng đăng nhập: bị chiếm tài khoản.
- Đặt token trên cookie domain cha: subdomain bị chiếm là mất phiên.
::::

## 1. Vấn đề thật

API đặt vé kiểm `hasAuthority('bookings:read')` rồi trả `findById(id)`. Một khách đổi `/bookings/1042` thành `/bookings/1043`, chạy script hết dãy số: 38.000 booking lộ trong một đêm. Test vẫn xanh, vì test nào cũng gọi bằng đúng chủ booking.

## 2. Vì sao kiểm quyền vẫn lộ dữ liệu

**Ý chính:** "được làm gì" và "trên đối tượng nào" là hai câu hỏi khác nhau; permission chỉ trả lời câu thứ nhất.

OWASP Top 10 bản 2021 và 2025 đều xếp **Broken Access Control** số 1 (bản 2025 gộp cả SSRF vào). Express, Django, Go hay Spring đều hỏng như nhau khi truy vấn thiếu điều kiện sở hữu.

```mermaid
flowchart LR
  R[Request] --> N{"Xác thực: token hợp lệ?"}
  N -->|không| E401[401]
  N -->|có| P{"Có permission?"}
  P -->|không| E403[403]
  P -->|có| O{"Đối tượng thuộc user hoặc tenant?"}
  O -->|không| E404[404]
  O -->|có| OK[200]
```

| Câu hỏi | Ai trả lời | Thiếu thì thành |
| --- | --- | --- |
| Anh là ai | Xác thực: session, JWT, IdP | Ai cũng gọi được API |
| Được làm loại việc gì | Permission (`bookings:read`) | User thường gọi API admin |
| Trên đối tượng nào | Điều kiện `owner_id`, `tenant_id` trong truy vấn | **IDOR**: đổi id là đọc dữ liệu người khác |
| Quyền còn hiệu lực không | Token ngắn hạn, tra lại khi nhạy cảm | Người nghỉ việc vẫn gọi API thêm vài giờ |

## 3. Mô hình tư duy

**Ý chính:** chọn mô hình đơn giản nhất đủ diễn đạt quy tắc; với mọi id từ client, luôn hỏi "của ai".

| Mô hình | Dùng khi | Không dùng khi |
| --- | --- | --- |
| RBAC thuần (kiểm role) | Hệ thống nội bộ, 2–3 vai trò, ít đổi | Role bắt đầu chồng lấn hay đổi quyền theo yêu cầu |
| Role + permission | Mặc định cho đa số backend | Quy tắc phụ thuộc thuộc tính hay quan hệ |
| **ABAC** (OPA, Cedar) | Quy tắc theo thuộc tính: chi nhánh, giờ làm việc | Cần trả lời nhanh "ai có quyền gì" |
| **ReBAC** (OpenFGA, SpiceDB) | Chia sẻ, phân cấp: thư mục cha cho xem file con | Quan hệ đơn giản, một cột `owner_id` là đủ |
| Cookie domain cha cho SSO | Hai app nội bộ, chung một domain | Có app ở domain khác hoặc người dùng bên ngoài |
| IdP + OpenID Connect | Từ ba app, có MFA, social login, đối tác | Một app duy nhất, chưa cần SSO |

Hai quy tắc: mặc định từ chối route không khai báo quyền; sở hữu và tenant nằm **trong câu truy vấn**, trả 404 để không lộ đối tượng có tồn tại.

## 4. Trong Java

**Ý chính:** Spring Security 7 (đi cùng Spring Boot 4) kiểm token và permission ở filter, còn quyền sở hữu vẫn là việc của câu truy vấn.

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http
        .authorizeHttpRequests(a -> a
            .requestMatchers(HttpMethod.POST, "/flights").hasAuthority("SCOPE_flights:create")
            .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults())) // scope -> SCOPE_*
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .build();
}

@GetMapping("/bookings/{id}")
@PreAuthorize("hasAuthority('SCOPE_bookings:read')")   // cần @EnableMethodSecurity
BookingDto get(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
    return bookings.findByIdAndOwnerId(id, Long.parseLong(jwt.getSubject())) // sở hữu trong truy vấn
        .map(BookingDto::from)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
}
```

Ngôn ngữ khác: Node.js có `express-oauth2-jwt-bearer`; Go có `coreos/go-oidc`; C# có `AddJwtBearer` và policy. Ở đâu thì điều kiện sở hữu cũng nằm trong truy vấn.

::::deep[Case study RBAC thuần: schema, `hasRole` và tiền tố `ROLE_`]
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

Token mang claim `"roles": ["ADMIN"]`; Spring Security (6 và 7) cần `@EnableMethodSecurity`:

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

:::pitfall[`hasRole('ADMIN')` kiểm authority `ROLE_ADMIN`, không phải `ADMIN`]{level=mid}
`hasRole('ADMIN')` tự thêm tiền tố và tìm authority `ROLE_ADMIN`; `hasAuthority('ADMIN')` tìm đúng chuỗi. Converter đọc claim `roles` thành `ADMIN` không tiền tố thì mọi `hasRole` trả 403 dù token đúng.

Resource server mặc định biến mỗi scope thành `SCOPE_<scope>`, nên kiểm scope phải viết `hasAuthority('SCOPE_flights:create')`. Chọn một quy ước, cấu hình `JwtGrantedAuthoritiesConverter` cho khớp, test cả được phép lẫn bị từ chối.
:::

Bùng nổ role nghĩa là tới hàng trăm role không ai dám xoá. Khi role đi qua JWT vào Spring Security, tiền tố `ROLE_` là chỗ hay sai.
::::

::::deep[Case study role + permission: schema, quyền trong token và thu hồi]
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

- Bản Spring kia lấy permission từ database qua `AuthorizationManager` tự viết, kết hợp `@PreAuthorize`. Từ Spring Security 7, phương thức cần cài là `AuthorizationManager#authorize` (`check` đã bị gỡ).
- Giới hạn: resource càng nhỏ thì permission càng khó quản lý; không diễn đạt trực tiếp quyền **từng field** (xem chuyến bay nhưng không xem giá vốn).
- Permission trong token: mọi service đọc được ngay; header vượt 8 KB là chạm giới hạn mặc định của nhiều proxy và Tomcat.
- Token chỉ mang danh tính: tra DB hoặc cache TTL ngắn (xoá khi đổi binding), token nhỏ, thêm một lần tra trên đường nóng.
- Kết hợp: access token mang quyền thô; quyền nhạy cảm (chuyển tiền, xoá dữ liệu) tra lại lúc gọi; thu hồi khẩn cấp bằng danh sách chặn theo `sub` hoặc `jti`.

:::pitfall[Đổi quyền trong DB không làm thay đổi token đã phát]{level=mid}
Gỡ role trong DB không ảnh hưởng token user đang cầm: token vẫn hợp lệ với quyền cũ tới `exp`. Kịch bản kinh điển: nhân viên nghỉ việc vẫn gọi được API admin thêm vài giờ vì access token để hạn 24 giờ.

Cách chữa: access token ngắn, lúc đổi refresh token kiểm lại quyền hiện tại, nghiệp vụ nhạy cảm kiểm quyền từ nguồn sự thật.
:::
::::

::::deep[Quyền sở hữu, multi-tenant, ABAC, ReBAC và quyền từng field]
:::pitfall[Kiểm permission mà không kiểm quyền sở hữu là lỗ hổng IDOR]{level=senior}
Mọi endpoint nhận id từ client phải kiểm quan hệ user–đối tượng: điều kiện trong truy vấn (`WHERE id = ? AND owner_id = ?`, hoặc `@TenantId` của Hibernate 6 trở lên), trả 404. Test: user A gọi id của user B, mong đợi 404.
:::

- IDOR là Insecure Direct Object Reference. `hasAuthority('bookings:read')` trả lời "có được đọc booking không", không trả lời "có được đọc booking số 42 không". Quan hệ cần kiểm: chủ sở hữu, cùng tenant. Trả 404 để không lộ sự tồn tại.
- So sánh: **RBAC thuần** đơn giản, đủ cho hệ thống nội bộ ít vai trò, nhưng đổi quyền cần deploy, role dễ bùng nổ. **Role + permission**: code ổn định, đổi quyền lúc runtime; mặc định cho đa số backend, nhưng không tự diễn đạt quyền sở hữu hay ngữ cảnh. **ABAC**: chính sách khó đọc, khó test, khó trả lời "ai có quyền gì". **ReBAC**: hợp với chia sẻ và phân cấp; phải đồng bộ quan hệ sang hệ thống quyền, thêm độ trễ. Chỉ lên ABAC/ReBAC khi quy tắc thật sự đòi hỏi.

**Multi-tenant.** Với SaaS, mọi quyền có phạm vi tenant: `role_binding` thêm `tenant_id`, token mang tenant đang làm việc, mọi truy vấn lọc theo tenant. Row-Level Security của PostgreSQL (DB tự lọc dòng theo chính sách) là lớp phòng thủ thứ hai.

**ABAC và ReBAC.**

- **ABAC** (Attribute-Based, theo thuộc tính): "chi nhánh Hà Nội chỉ sửa chuyến khởi hành từ HAN, trong giờ làm việc". Thường tách ra policy engine như Open Policy Agent hay AWS Cedar.
- **ReBAC** (Relationship-Based, theo quan hệ): chia sẻ thư mục cha thì xem được file con. Theo mô hình Google Zanzibar; bản mã nguồn mở là OpenFGA, SpiceDB.
- **Quyền từng field** thường làm ở tầng trả dữ liệu: DTO theo quyền, che field khi thiếu quyền. Đừng dựa vào frontend ẩn cột.
::::

::::deep[Case study SSO bằng cookie domain cha: từng bước và chỗ sai]
Hai web app `sub1.domain.com` và `sub2.domain.com` chung database danh tính. Yêu cầu: (1) U1 đăng nhập ở sub1 thì vào sub2 cũng đã đăng nhập; (2) trên cùng trình duyệt, U1 ở sub1 và U2 ở sub2 cùng lúc. Thiết kế hay gặp: App 1 kiêm máy chủ xác thực, đặt token vào cookie host-only và cookie `Domain=domain.com`; App 2 nhận cookie domain cha rồi hỏi App 1.

| Cookie cho | Sau khi U1 đăng nhập | Sau khi U2 đăng nhập ở sub2 |
| --- | --- | --- |
| domain.com | token1_u1 | token2_u2 (bị ghi đè) |
| sub1.domain.com | token1_u1 | token1_u1 |
| sub2.domain.com | (chưa có) | token2_u2 |

U1 mở sub2: trình duyệt gửi cookie của `domain.com`, App 2 hỏi App 1 "token này hợp lệ không", được xác nhận thì trả tài nguyên. Khi U2 đăng nhập ở sub2, mỗi app **ưu tiên cookie host-only của mình, không có mới dùng cookie domain cha**, nên hai user cùng tồn tại.

Cookie host-only chỉ gửi về đúng host đó (không có `Domain`); cookie `Domain=domain.com` gửi tới mọi subdomain. Hai cookie cùng tên thì trình duyệt gửi cả hai mà không đảm bảo thứ tự. Vì thế phải đặt **tên khác nhau** (`sid_sub1`, `sid_shared`) thì quy tắc "ưu tiên của mình" mới làm được.

Yêu cầu (2) cũng lạ: SSO là một người đăng nhập một lần. Nhu cầu thật thường là "chuyển tài khoản" hoặc "admin đóng vai user" (impersonation có audit log). Cả hai nên được thiết kế tường minh, không dựa vào thứ tự cookie.

| Vấn đề | Hệ quả |
| --- | --- |
| Mọi subdomain đều được tin | Đọc và ghi đè được token |
| Chỉ một domain cha | Thêm app ở `otherbrand.com` là làm lại |
| App phụ thuộc nhau | App 2 cần App 1 lúc chạy, chung bảng mật khẩu |

:::pitfall[Cookie trên domain cha biến mọi subdomain thành một phần của biên bảo mật]{level=senior}
Đặt token với `Domain=example.com` thì một subdomain bị chiếm (subdomain takeover) là đủ để đánh cắp phiên hoặc ép phiên (cookie tossing). Tốt hơn: IdP trung tâm với cookie host-only `__Host-` cho từng app.
:::

- Cơ chế cookie trong thiết kế trên là đúng; ba vấn đề kia chỉ lộ ra khi hệ thống lớn lên. App 2 và App 1 cùng đọc chung bảng mật khẩu.
- Mọi subdomain (blog, landing page do agency làm, CNAME trỏ tới dịch vụ đã huỷ) đều nhận và ghi đè được token.
- Buộc phải chia sẻ: chỉ cho host kiểm soát chặt, cookie `Secure; HttpOnly; SameSite=Lax`, kiểm kê DNS thường xuyên.
::::

::::deep[Cách làm chuẩn: IdP trung tâm + OpenID Connect, đăng xuất và SAML]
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

Lần hai không cần mật khẩu vì trình duyệt đã có phiên ở IdP: đó là SSO, qua mọi domain. **Đăng xuất** là phần khó: xoá phiên ở một app không xoá phiên IdP. Hai app nội bộ ít người dùng thì cookie tạm được; từ ba app hoặc có người dùng bên ngoài thì đi IdP.

- App không đọc DB danh tính. IdP là dịch vụ chuyên lo đăng nhập.
- **Cookie domain cha + một app kiêm auth server**: nhanh, không thêm thành phần; chỉ trong một domain cha, mọi subdomain nằm trong biên tin cậy, app phụ thuộc lẫn nhau, logout và MFA tự làm.
- **IdP + OIDC**: qua mọi domain, mật khẩu ở một chỗ, MFA và social login cấu hình tập trung, logout có chuẩn. Cái giá là vận hành IdP (cần HA) hoặc trả tiền dịch vụ, và phải hiểu đúng flow. Từ Spring Security 7, Spring Authorization Server là một phần của Spring Security, nên tự dựng IdP bằng Spring cũng là một lựa chọn.

- **RP-initiated logout**: app redirect tới `end_session_endpoint` của IdP để huỷ phiên toàn cục.
- **Back-channel logout**: IdP gọi server-to-server tới từng app với `logout_token` có chữ ký. Đáng tin nhất.
- **Front-channel logout**: IdP mở iframe tới từng app. Ngày càng kém tin cậy vì trình duyệt chặn cookie bên thứ ba.

Doanh nghiệp lớn vẫn dùng **SAML 2.0**: cùng ý tưởng IdP, nhưng trao đổi XML assertion có chữ ký, nặng và dễ sai (XML signature wrapping). Hệ thống mới nên dùng OIDC; Keycloak làm cầu nối được cả hai. Spring Security 7 chỉ còn hỗ trợ OpenSAML 5.
::::

::::deep[OAuth 2.0 và OpenID Connect: hai loại token, grant type, PKCE, OAuth 2.1]
OAuth 2.0 là **uỷ quyền** (access token để gọi API với scope giới hạn); OpenID Connect là **xác thực** trên OAuth, thêm ID token cho biết user là ai. Giống chìa khoá phụ cho người giữ xe: mở được xe, nhưng không chứng minh người cầm là chủ.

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
| **Authorization code + PKCE** | Mọi client có người dùng, kể cả confidential client |
| **Client credentials** | Service gọi service |
| **Refresh token** | Làm mới; public client thì xoay vòng hoặc ràng buộc người gửi |
| **Device code** | TV, CLI |
| **Implicit**, **password** | Đã bị bỏ: RFC 9700 (1/2025) cấm password grant, khuyến cáo không dùng implicit; OAuth 2.1 gỡ cả hai |

PKCE: client gửi `code_challenge = SHA256(code_verifier)`, đổi code thì gửi verifier, nên chặn được code cũng vô dụng. Grant type là cách client xin token; `state` chống CSRF ở callback.

- OIDC thêm scope `openid`, **ID token** (luôn là JWT, mang `sub`, `iss`, `aud`, `nonce`), endpoint userinfo và discovery. Access token chỉ chứng minh "ai đó cho một client quyền gọi API". "Đăng nhập bằng OAuth" kiểu nhận access token rồi gọi API profile đã gây nhiều lỗi chiếm tài khoản. Ngược lại, API không nhận ID token thay access token.

:::til[OAuth 2.1 gộp các best practice: PKCE cho mọi client, bỏ implicit và password]{level=mid}
OAuth 2.1 vẫn là draft của IETF (bản -17, 10/2026), chưa thành RFC. Nó không thêm khái niệm mới mà gom khuyến nghị của RFC 9700 (OAuth 2.0 Security Best Current Practice, 1/2025) thành chuẩn:

- PKCE bắt buộc cho mọi client, kể cả confidential client.
- Bỏ implicit và password grant.
- Redirect URI so khớp chính xác.
- Refresh token của public client phải xoay vòng hoặc ràng buộc người gửi.
- Không đặt bearer token trên query string.
:::
::::

::::deep[Spring Boot 4 và Spring Security 7: cấu hình và những gì đã đổi]
Spring Security 7.0 ra cùng Spring Boot 4.0 (11/2025). Những thay đổi chạm tới bài này:

| Thay đổi | Hệ quả |
| --- | --- |
| Gỡ `and()` trong DSL của `HttpSecurity` | Chỉ còn kiểu lambda: `.csrf(c -> ...)`, `.oauth2ResourceServer(o -> ...)` |
| Gỡ `authorizeRequests` | Dùng `authorizeHttpRequests` |
| Gỡ `AntPathRequestMatcher`, `MvcRequestMatcher` | Dùng `PathPatternRequestMatcher` (hoặc `requestMatchers("/path")`) |
| Gỡ password grant ở OAuth2 client | Chuyển sang authorization code + PKCE hoặc client credentials |
| Spring Authorization Server nhập vào Spring Security, PKCE bật mặc định | Tự dựng IdP không cần dự án riêng |
| Thêm hỗ trợ MFA | Yêu cầu thêm yếu tố cho một số URL ngay trong cấu hình |

**Web app đăng nhập qua IdP**: khai báo `spring.security.oauth2.client.registration.<id>` và `provider.<id>.issuer-uri`, bật `.oauth2Login(...)`, dùng `OidcClientInitiatedLogoutSuccessHandler` để đăng xuất cả ở IdP. Public client dùng PKCE tự động; confidential client bật bằng `OAuth2AuthorizationRequestCustomizers.withPkce()`.

**API nhận token**: `spring.security.oauth2.resourceserver.jwt.issuer-uri`. Spring tự lấy JWKS, kiểm chữ ký, `iss`, `exp`; kiểm `aud` bằng `spring.security.oauth2.resourceserver.jwt.audiences` hoặc một validator riêng. Bộ lọc ở mục 4 là cấu hình đầy đủ.

**Service gọi service**: đăng ký grant `client_credentials`, để `OAuth2AuthorizedClientManager` lấy, cache và làm mới token. Từ Spring Security 6.4, gắn vào `RestClient` bằng `OAuth2ClientHttpRequestInterceptor`; Spring Security 7 thêm hỗ trợ OAuth2 cho HTTP Service Client (`@ClientRegistrationId` đặt được ở mức interface). Đừng tự cache token trong biến static.

Login tự ký token bằng `JwtEncoder` (`NimbusJwtEncoder` với `ImmutableSecret`; Spring Security 7 có thêm builder cho `NimbusJwtEncoder`), phần kiểm là resource server ở trên. Viết theo tài liệu, chưa chạy:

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

::::deep[Demo JDK 21+ thuần: JWT + phân quyền theo permission, kết quả chạy]
Đề: xác thực bằng JWT, phân quyền theo role + permission. User và permission cố định trong code (map username → danh sách permission). API đăng nhập trả JWT chứa username, user id và scope. Mỗi API khai báo permission cần có; request tới thì kiểm token rồi kiểm permission.

Ý tưởng: chốt cứng HS256 (không tin `alg` trong header), so chữ ký bằng `MessageDigest.isEqual`, route không khai báo thì 404 (mặc định từ chối). HS256 bằng `javax.crypto.Mac`, server bằng `com.sun.net.httpserver`, bảng route khai báo permission.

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
- Permission đọc từ DB theo schema ở trên; và kiểm quyền sở hữu.
::::

## 5. Làm việc với AI

**Ý chính:** cấu hình AI viết chạy được và test "đúng người thì 200" luôn xanh; bạn phải tự kiểm ca bị từ chối, quyền sở hữu và API đã bị gỡ ở Spring Security 7.

**Giao cho AI:** sinh ma trận test (route × role × chủ/không chủ), viết `JwtAuthenticationConverter` theo quy ước đã chốt, chuyển cấu hình `and()`, `authorizeRequests` sang kiểu lambda.

**Tự kiểm trong code AI viết:**

- [ ] Truy vấn theo id từ client có `owner_id` hoặc `tenant_id`: `grep -n "findById("`.
- [ ] Có test "user A gọi id của user B → 404", không chỉ test đúng chủ.
- [ ] `hasRole` và `hasAuthority` khớp tiền tố mà converter sinh ra (`ROLE_`, `SCOPE_`).
- [ ] Route không khai báo bị từ chối: chuỗi cấu hình kết thúc bằng `.anyRequest().authenticated()` hoặc `denyAll()`.
- [ ] Đăng nhập kiểm ID token (`iss`, `aud`, `exp`, `nonce`), API kiểm `aud` của access token.
- [ ] Không có implicit, password grant, `and()`, `authorizeRequests`, `AntPathRequestMatcher` (đã gỡ ở Spring Security 7).
- [ ] Access token sống 5–15 phút; quyền nhạy cảm tra lại từ nguồn sự thật.

**Prompt mẫu:**

```text
Dưới đây là SecurityFilterChain và ba controller của một API đặt vé, Spring Boot 4, Spring Security 7.
1. Lập bảng: mỗi route, permission cần, và điều kiện sở hữu hoặc tenant đang được kiểm ở đâu.
2. Đánh dấu route nào nhận id từ client mà truy vấn không lọc theo chủ sở hữu.
3. Kiểm tiền tố authority: converter sinh ra gì, @PreAuthorize đang tìm gì.
4. Viết test MockMvc cho ca bị từ chối: thiếu token 401, thiếu quyền 403, không phải chủ 404.
Chưa sửa code cho tới khi tôi đồng ý với bảng trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt endpoint AI viết, chọn giữa hai thiết kế SSO, đọc một sự cố thu hồi quyền.

### Bài 1: Duyệt endpoint huỷ vé AI viết

AI mô tả endpoint dưới đây là "chỉ ADMIN hoặc chủ vé được huỷ". Converter của dự án đọc claim `roles` thành authority không tiền tố (`ADMIN`). Tìm lỗi, nêu test chứng minh, sửa.

```java
@DeleteMapping("/bookings/{id}")
@PreAuthorize("hasRole('ADMIN') or hasAuthority('SCOPE_bookings:cancel')")
void cancel(@PathVariable long id) {
    Booking b = bookings.findById(id).orElseThrow(NotFound::new);
    b.cancel();
    bookings.save(b);
}
```

::::deep[Lời giải Bài 1]
- **IDOR**: mọi khách có `bookings:cancel` huỷ được vé của bất kỳ ai, vì `findById(id)` không lọc theo chủ. Sửa: `findByIdAndOwnerId(id, userId(jwt))`, trả 404.
- **Tiền tố**: `hasRole('ADMIN')` tìm `ROLE_ADMIN`, nhưng converter sinh `ADMIN`, nên admin thật luôn bị 403. Sửa: `hasAuthority('ADMIN')` hoặc cấu hình converter thêm tiền tố `ROLE_`.
- Admin huỷ vé người khác thì nhánh riêng: kiểm quyền admin trước, ghi audit log, rồi mới dùng `findById`.
- Test: khách A huỷ vé của khách B → mong đợi 404; admin huỷ vé bất kỳ → 204; khách không có scope → 403; không token → 401.
::::

### Bài 2: Chọn giữa hai thiết kế SSO khi có app ở domain khác

`sub1.domain.com` và `sub2.domain.com` đang SSO bằng cookie domain cha; sắp thêm app ở `partner-portal.com`. AI đưa hai phương án. A: App 1 thêm endpoint cho app mới gọi sang hỏi token. B: dựng IdP (Keycloak), chuyển cả ba app sang OIDC. Chọn gì, vì sao, điều kiện nào làm lựa chọn đổi?

::::deep[Lời giải Bài 2]
Cookie của `domain.com` không bao giờ được gửi tới `partner-portal.com`, nên A buộc phải truyền token qua URL hoặc tự chế giao thức chuyển phiên: dễ lộ token và vẫn tin mọi subdomain.

Chọn B: dựng Keycloak ở `sso.domain.com`, ba client (redirect URI so khớp chính xác), authorization code + PKCE, phiên riêng từng app trong cookie host-only `__Host-SESSION`. API là resource server kiểm `iss` và `aud`, bật back-channel logout. Dữ liệu user về IdP; app chỉ lưu `sub` làm khoá liên kết.

Lựa chọn đổi khi: app thứ ba chỉ là tạm thời và nằm được dưới `domain.com` (khi đó cookie còn chấp nhận được), hoặc đội không vận hành nổi một IdP HA (thì dùng IdP managed thay vì tự dựng).
::::

### Bài 3: Đọc một sự cố thu hồi quyền

Nhân viên vận hành nghỉ việc lúc 9:00, admin gỡ role trong DB lúc 9:05. Audit log: tài khoản đó vẫn gọi `POST /flights` thành công lúc 11:40. Access token sống 24 giờ, mang claim `scope`, API chỉ kiểm chữ ký và `exp`. Chẩn đoán, việc làm trong 15 phút, sửa gốc?

::::deep[Lời giải Bài 3]
- **Nguyên nhân**: token phát trước 9:05 vẫn mang `flights:create` và còn hạn tới hôm sau; API không tra lại quyền nên đổi DB không có tác dụng.
- **15 phút tới**: thêm `sub` của tài khoản vào danh sách chặn mà resource server kiểm (hoặc xoay khoá ký nếu không có danh sách chặn, chấp nhận mọi người phải đăng nhập lại); vô hiệu refresh token và phiên ở IdP; rà audit log từ 9:00 để biết đã sửa gì.
- **Sửa gốc**: access token 5–15 phút; lúc đổi refresh token thì kiểm lại quyền hiện tại; nghiệp vụ nhạy cảm (tạo chuyến, chuyển tiền) tra quyền từ nguồn sự thật; quy trình nghỉ việc gọi API thu hồi của IdP chứ không chỉ sửa bảng role.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao kiểm permission ổn định hơn kiểm role.
- [ ] Giải thích được vì sao `hasAuthority('bookings:read')` chưa đủ, và sửa IDOR trong truy vấn.
- [ ] Chọn được permission trong JWT hay tra mỗi request; thu hồi quyền nhanh.
- [ ] Nêu được ba điểm yếu của SSO bằng cookie domain cha; vẽ được flow IdP + OIDC + PKCE.
- [ ] Phân biệt access token và ID token: ai dùng, trả lời câu gì.
- [ ] Kể được những gì Spring Security 7 đã gỡ và trạng thái của OAuth 2.1.
- [ ] Duyệt code phân quyền AI viết theo checklist ở mục 5, đòi test cho ca bị từ chối.

## Tham khảo

- [Spring Security 7.0: What's New](https://docs.spring.io/spring-security/reference/7.0/whats-new.html)
- [Spring Security: Configuration Migrations (7.0)](https://docs.spring.io/spring-security/reference/migration-7/configuration.html)
- [RFC 9700: OAuth 2.0 Security Best Current Practice](https://datatracker.ietf.org/doc/rfc9700/)
- [draft-ietf-oauth-v2-1: The OAuth 2.1 Authorization Framework](https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/)
- [OWASP Top 10:2025, A01 Broken Access Control](https://owasp.org/Top10/2025/)

Đọc thêm cho thời AI: [Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm), khi input không tin cậy đi vào một LLM có tool.
- [Spring Boot: Common Application Properties](https://docs.spring.io/spring-boot/appendix/application-properties/index.html): `spring.security.oauth2.resourceserver.jwt.audiences`

Đọc thêm cho thời AI: [RAG với PostgreSQL và pgvector](/posts/rag-postgresql-pgvector), lọc tài liệu theo quyền của người dùng ngay trong SQL trước khi đưa vào prompt.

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
| revocation | /ˌrev.əˈkeɪ.ʃən/ | thu hồi quyền hoặc token | "Short-lived access tokens keep the revocation window small." |
