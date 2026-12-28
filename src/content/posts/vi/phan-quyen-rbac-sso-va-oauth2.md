---
title: "Phân quyền, SSO và OAuth2: từ RBAC tới OpenID Connect"
description: "Khách đổi một số trên URL và đọc được vé của người khác, dù API có kiểm quyền. Từ đó đi qua kiểm chủ sở hữu, role và permission, quyền cũ còn nằm trong token, rồi SSO và OpenID Connect khi công ty có thêm app."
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
Có quyền đọc booking chưa có nghĩa là được đọc mọi booking, nên điều kiện chủ sở hữu phải nằm ngay trong câu truy vấn. Code hỏi permission, còn role nào có permission nào thì để trong database cho dễ đổi. Khi có nhiều app, giao phần đăng nhập cho một identity provider nói OpenID Connect, đừng chia cookie ở domain cha.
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

API đặt vé có kiểm quyền đàng hoàng: `hasAuthority('bookings:read')` rồi mới `findById(id)`. Một khách đang xem vé của mình ở `/bookings/1042`, tò mò đổi thành `/bookings/1043`, và thấy vé của người khác. Tối đó có script chạy hết dãy số. Sáng ra, 38.000 booking đã lộ.

## Được đọc vé, nhưng vé của ai

`bookings:read` nói người này được đọc vé. Nó không nói gì về chủ của vé 1043. Lỗi này tên là IDOR (insecure direct object reference), thuộc nhóm Broken Access Control, nhóm đứng đầu OWASP Top 10. Nó khó thấy vì nhìn vào code thì rõ ràng có dòng kiểm quyền.

```mermaid
flowchart LR
  A["Anh là ai: token"] --> P["Được làm gì: permission"]
  P --> O["Trên đối tượng nào: owner, tenant"]
  O --> D["Dữ liệu"]
```

Ô thứ ba là chỗ API kia bỏ sót. Mình đặt nó ngay trong câu truy vấn, ở method phía dưới:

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

Vé của người khác thì trả 404, giống hệt vé không tồn tại. Trả 403 là gián tiếp xác nhận vé 1043 có thật. Hệ thống cho nhiều công ty thuê chung thì lọc thêm `tenant_id`, và nên để Hibernate làm hộ bằng `@TenantId`, vì quên ở một câu truy vấn là lộ dữ liệu của cả một công ty.

Đổi id sang UUID làm khó người dò, nhưng id vẫn lọt ra qua link chia sẻ và log. Coi nó là lớp phụ thôi.

## Thêm quyền mà không phải deploy

Dự án nào cũng hay bắt đầu bằng `hasRole('OPERATOR')` viết thẳng trong code. Rồi có thêm nhân viên hỗ trợ, gần giống OPERATOR nhưng được huỷ vé. Thế là thêm một role, sửa annotation, deploy. Vài năm sau có `OPERATOR_HN`, `OPERATOR_READONLY` và không ai dám xoá cái nào.

Cho code hỏi permission, kiểu `flights:create`, còn role chỉ là một nhóm permission nằm trong database. Cho SUPPORT huỷ vé giờ là một câu `INSERT`. App nội bộ có hai ba vai trò và ít khi đổi thì kiểm role thẳng vẫn ổn. Khi luật bắt đầu dựa vào thuộc tính, như "chi nhánh Hà Nội chỉ sửa chuyến bay từ Hà Nội", mới cần nghĩ tới một bộ luật riêng như OPA hay Cedar.

Nhớ thêm chuyện tiền tố. `hasRole('ADMIN')` tìm chuỗi `ROLE_ADMIN`, `hasAuthority('ADMIN')` tìm đúng `ADMIN`, còn claim `scope` trong token thì Spring đổi thành `SCOPE_...` như code ở trên.

## Quyền đã gỡ, token vẫn còn

Để permission trong JWT thì API khỏi hỏi database. Đổi lại, token đã phát thì giữ quyền cũ tới lúc hết hạn. Mình để access token sống 5 tới 15 phút, và với việc nhạy cảm như hoàn tiền thì tra lại quyền ngay lúc đó. Bài 2 là chuyện xảy ra khi token sống 24 giờ.

## Có thêm app thứ hai

Công ty làm thêm trang quản trị và muốn đăng nhập một lần dùng cho cả hai (single sign-on, SSO). Cách nhanh nhất là đặt cookie `Domain=domain.com` để mọi subdomain cùng đọc. Nó chạy được, và nó tin luôn mọi subdomain, kể cả trang quảng cáo thuê ngoài làm hay một tên miền còn trỏ tới dịch vụ đã huỷ. Chỗ yếu nhất bị chiếm là phiên của mọi người đi theo. Thêm một app ở domain khác thì phải làm lại từ đầu.

Mình chọn để riêng một nơi lo đăng nhập, gọi là identity provider (IdP), như Keycloak hay Entra ID. Nó giữ mật khẩu, MFA và phiên chung, mỗi app có cookie của mình. Đổi lại bạn có thêm một hệ thống phải trông, nên chỉ có đúng một app thì khoan.

App nói chuyện với IdP bằng OpenID Connect, dựng trên OAuth2. Hai cái tên hay bị lẫn vì mỗi cái đưa ra một loại token. OAuth2 cấp access token, cho API biết app được làm gì thay bạn. OpenID Connect thêm ID token, cho app biết bạn là ai. Làm đăng nhập thì kiểm ID token (`iss`, `aud`, `exp`, `nonce`). Nếu lấy access token làm bằng chứng đăng nhập, một token cấp cho app khác cũng mở được cửa app của bạn.

Luồng nên dùng cho app có người đăng nhập là authorization code kèm PKCE. Lúc bắt đầu, app gửi trước bản băm của một chuỗi ngẫu nhiên, lúc đổi code lấy token thì đưa chuỗi gốc ra. Ai chặn được code giữa đường cũng không có chuỗi đó. Bài hướng dẫn nào còn dùng implicit hay password grant thì đã cũ, Spring Security 7 đã gỡ hẳn password grant.

## Bài tập

### Bài 1: Duyệt endpoint "chỉ ADMIN hoặc chủ vé được huỷ"

Dự án có một converter đọc claim `roles` thành quyền không tiền tố (`ADMIN`). Tìm lỗi, nghĩ test, rồi sửa.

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
Khách nào có `bookings:cancel` cũng huỷ được vé của bất kỳ ai, vì `findById(id)` không lọc theo chủ. Đổi thành `findByIdAndOwnerId(id, userId(jwt))`, không thấy thì trả 404.

Admin thật thì lại luôn nhận 403: `hasRole('ADMIN')` tìm `ROLE_ADMIN` trong khi converter sinh ra `ADMIN`. Dùng `hasAuthority('ADMIN')`, hoặc cho converter thêm `ROLE_`.

Admin huỷ vé của người khác nên là một nhánh riêng, kiểm quyền admin trước và ghi audit log.

Bốn test: A huỷ vé của B nhận 404, admin huỷ vé bất kỳ nhận 204, khách thiếu scope nhận 403, không có token nhận 401.
::::

### Bài 2: Người đã nghỉ việc vẫn tạo được chuyến bay

Một nhân viên vận hành nghỉ việc lúc 9:00, admin gỡ role trong database lúc 9:05. Audit log cho thấy tài khoản đó vẫn gọi `POST /flights` thành công lúc 11:40. Access token sống 24 giờ, mang claim `scope`, API chỉ kiểm chữ ký và `exp`. Vì sao, 15 phút đầu bạn làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Token phát trước 9:05 vẫn ghi `flights:create` và còn hạn tới hôm sau. API không hỏi lại ai, nên không biết role đã bị gỡ.

Trong 15 phút đầu, đưa `sub` của tài khoản vào danh sách chặn mà API kiểm. Chưa có danh sách đó thì xoay khoá ký, chấp nhận mọi người phải đăng nhập lại. Huỷ refresh token và phiên ở IdP, rồi rà audit log từ 9:00.

Sửa gốc: access token 5 tới 15 phút, mỗi lần refresh thì đọc lại quyền hiện tại, việc nhạy cảm tra quyền ngay lúc làm. Quy trình nghỉ việc cũng cần một bước gọi API thu hồi của IdP, để không phụ thuộc vào trí nhớ của ai.
::::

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
