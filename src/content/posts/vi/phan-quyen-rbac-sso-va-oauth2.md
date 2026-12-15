---
title: "Phân quyền, SSO và OAuth2: từ RBAC tới OpenID Connect"
description: "Vì sao kiểm role chưa đủ và đổi id trên URL là đọc được dữ liệu người khác: role + permission, kiểm quyền sở hữu, ABAC/ReBAC, SSO bằng cookie domain cha so với IdP + OpenID Connect, OAuth2 khác OIDC, OAuth 2.1 và Spring Security 7; cách duyệt code phân quyền do AI viết."
date: 2026-11-18
area: security
level: senior
access: pro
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

**Đọc tiếp nếu:** API của bạn nhận id từ client, hoặc bạn sắp thêm SSO.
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
Cookie domain cha chỉ chạy trong một domain và tin mọi subdomain. Cách chuẩn: **IdP trung tâm** giữ session toàn cục, app nói chuyện bằng **OpenID Connect**.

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
- Đặt token trên cookie domain cha: subdomain bị chiếm là mất session.
::::

## 1. Vấn đề

API đặt vé kiểm `hasAuthority('bookings:read')` rồi trả `findById(id)`. Một khách đổi `/bookings/1042` thành `/bookings/1043`, chạy script hết dãy số: 38.000 booking lộ trong một đêm.

## 2. Ý chính

"Được làm gì" và "trên đối tượng nào" là hai câu hỏi khác nhau; permission chỉ trả lời câu đầu. **Broken Access Control** đứng số 1 OWASP Top 10.

| Câu hỏi | Ai trả lời | Thiếu thì thành |
| --- | --- | --- |
| Anh là ai | xác thực: session, JWT, IdP | ai cũng gọi được API |
| Được làm loại việc gì | permission (`bookings:read`) | user thường gọi API admin |
| Trên đối tượng nào | `owner_id`, `tenant_id` trong truy vấn | **IDOR**: đổi id là đọc dữ liệu người khác |

### 2.1 Chọn mô hình nào?

Chọn mô hình đơn giản nhất đủ dùng. Với mọi id từ client, hỏi "của ai" và trả **404** để không lộ đối tượng có tồn tại.

| Mô hình | Dùng khi | Không dùng khi |
| --- | --- | --- |
| RBAC thuần (kiểm role) | nội bộ, 2–3 vai trò, ít đổi | role chồng lấn, đổi quyền phải deploy |
| **Role + permission** | mặc định cho đa số backend | quy tắc theo thuộc tính hay quan hệ |
| Cookie domain cha cho SSO | hai app nội bộ cùng domain | có app ở domain khác, người dùng ngoài |
| **IdP + OpenID Connect** | từ ba app, MFA, social login, đối tác | một app duy nhất |

### 2.2 OAuth2 và OIDC khác gì?

**OAuth 2.0** là uỷ quyền: **access token** cho API biết client được làm gì (scope). **OpenID Connect** là xác thực: **ID token** cho app biết user là ai. Đăng nhập thì kiểm ID token, không dùng access token làm bằng chứng. Client có người dùng dùng **authorization code + PKCE**; implicit và password grant đã bị bỏ.

## 3. Trong Java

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

`hasRole('ADMIN')` tìm authority `ROLE_ADMIN`, không phải `ADMIN`. Spring Security 7 (Boot 4) chỉ còn DSL kiểu lambda.

::::deep[Permission trong token, multi-tenant và SSO bằng cookie]
| Permission ở đâu | Được | Mất |
| --- | --- | --- |
| Trong token (claim `scope`) | không gọi DB | quyền **cũ tới khi hết hạn**; header quá 8 KB chạm giới hạn proxy |
| Tra DB/cache mỗi request | thu hồi gần tức thì | thêm một lần tra |
| Kết hợp | token 5–15 phút, quyền nhạy cảm tra lại | phức tạp hơn |

- **Role + permission**: code viết `hasAuthority('flights:create')` và không đổi nữa; cho SUPPORT quyền huỷ vé chỉ là một `INSERT INTO permission_binding`.
- **Multi-tenant**: `role_binding` có `tenant_id`, token mang tenant đang làm việc, mọi truy vấn lọc theo tenant (Hibernate `@TenantId`). Row-Level Security của PostgreSQL là lớp phòng thủ thêm.
- **SSO bằng cookie `Domain=domain.com`**: mọi subdomain (blog, landing page do agency làm, CNAME trỏ dịch vụ đã huỷ) đọc và ghi đè được token; subdomain bị chiếm là đủ để cướp session. Thêm app ở domain khác là làm lại.
- **IdP** (Keycloak, Auth0, Entra ID) giữ mật khẩu, MFA và session toàn cục; mỗi app có cookie host-only `__Host-` riêng. Đăng xuất: back-channel logout (IdP gọi server-to-server tới từng app) là đáng tin nhất.
- **ABAC** (OPA, Cedar) cho quy tắc theo thuộc tính ("chi nhánh HN chỉ sửa chuyến từ HAN"); **ReBAC** (OpenFGA, SpiceDB) cho chia sẻ và phân cấp ("được chia sẻ thư mục thì xem được file bên trong").
- **ID token** luôn là JWT; kiểm `iss`, `aud` (client id của mình), `exp`, `nonce`. PKCE: client gửi `SHA256(code_verifier)`, đổi code thì gửi verifier, nên chặn được code cũng vô dụng. OAuth 2.1 vẫn là draft, gom best practice của RFC 9700.
::::

## 4. Làm việc với AI

**Giao cho AI:** cấu hình resource server, converter authority, test phân quyền đủ bốn ca.

**Tự kiểm:**

- [ ] Mọi endpoint nhận id từ client có điều kiện sở hữu hoặc tenant trong truy vấn, trả 404.
- [ ] `hasRole` và `hasAuthority` khớp quy ước tiền tố của converter.
- [ ] Access token ngắn hạn; API kiểm `iss` và `aud`, không chỉ chữ ký.

## 5. Bài tập

### Bài 1: Duyệt endpoint "chỉ ADMIN hoặc chủ vé được huỷ"

Converter của dự án đọc claim `roles` thành authority không tiền tố (`ADMIN`). Tìm lỗi, nêu test, sửa.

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
- **Tiền tố**: `hasRole('ADMIN')` tìm `ROLE_ADMIN`, converter sinh `ADMIN`, nên admin thật luôn bị 403. Sửa: `hasAuthority('ADMIN')` hoặc cấu hình converter thêm `ROLE_`.
- Admin huỷ vé người khác là nhánh riêng: kiểm quyền admin trước, ghi audit log.
- Test: A huỷ vé của B → 404; admin huỷ vé bất kỳ → 204; khách thiếu scope → 403; không token → 401.
::::

### Bài 2: Đọc sự cố thu hồi quyền

Nhân viên vận hành nghỉ việc lúc 9:00, admin gỡ role trong DB lúc 9:05. Audit log: tài khoản đó vẫn gọi `POST /flights` thành công lúc 11:40. Access token sống 24 giờ, mang claim `scope`, API chỉ kiểm chữ ký và `exp`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Nguyên nhân:** token phát trước 9:05 vẫn mang `flights:create`, còn hạn tới hôm sau; API không tra lại quyền.
- **15 phút:** thêm `sub` vào danh sách chặn mà resource server kiểm (không có thì xoay khoá ký, chấp nhận mọi người đăng nhập lại); vô hiệu refresh token và session ở IdP; rà audit log từ 9:00.
- **Sửa gốc:** access token 5–15 phút; lúc đổi refresh token kiểm lại quyền hiện tại; nghiệp vụ nhạy cảm tra quyền từ nguồn sự thật; quy trình nghỉ việc gọi API thu hồi của IdP.
::::

## Tóm tắt

- Ba câu: là ai, được làm gì, trên đối tượng nào; thiếu câu ba là IDOR.
- Code kiểm permission; role là dữ liệu; sở hữu nằm trong truy vấn, trả 404.
- Permission trong token cũ tới khi hết hạn: token ngắn, việc nhạy cảm tra lại.
- SSO chuẩn là IdP + OIDC, không phải cookie domain cha.
- OAuth2 uỷ quyền, OIDC xác thực; authorization code + PKCE cho mọi client.

Đọc thêm: [Refresh token xoay vòng và phân quyền trong Spring](/posts/refresh-token-xoay-vong-va-phan-quyen-spring).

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
