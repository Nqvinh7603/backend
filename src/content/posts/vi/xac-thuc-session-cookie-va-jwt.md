---
title: "Xác thực: Basic, API key, session cookie và JWT"
description: "Basic auth, API key, session cookie với đủ cờ bảo mật, lưu token ở đâu trên trình duyệt, cấu tạo và bẫy của JWT, refresh token xoay vòng, thu hồi token, passkey (WebAuthn) và Spring Security 7 trên Spring Boot 4."
date: 2026-11-18
area: security
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [authentication, session-cookie, jwt, refresh-token, spring-security]
---

> Cụm bài **Bảo mật backend**: [1. Encoding, hash, mã hoá và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so) · [2. Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10) · **4. Xác thực: session, cookie và JWT** · [5. Phân quyền, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
```mermaid
flowchart LR
  L["Đăng nhập: mật khẩu hoặc passkey"] --> S["Session id trong cookie HttpOnly"]
  L --> J["Access JWT ngắn hạn + refresh token"]
  S --> R["Server tra store: thu hồi tức thì"]
  J --> V["Server kiểm chữ ký: thu hồi theo TTL"]
```

- **401** = chưa xác thực (đăng nhập lại có ích); **403** = biết bạn là ai nhưng không có quyền.
- **Session cookie**: id ngẫu nhiên, thu hồi tức thì; đặt `HttpOnly`, `Secure`, `SameSite`, `__Host-`.
- **JWT** được ký, không mã hoá; server cố định thuật toán, kiểm `iss`, `aud`, `exp`.
- Thu hồi JWT trước hạn cần thêm trạng thái: access 5–15 phút + **refresh xoay vòng**.
- Token trong `localStorage`, một lỗi XSS là mất. Web dùng BFF; **passkey** thay mật khẩu và chống phishing.

**Đọc tiếp nếu:** bạn đang chọn session hay JWT.
:::

::::sheet
### Authentication và authorization
Authentication chứng minh "tôi là X"; authorization quyết định X được làm gì. Hai việc, **hai mã lỗi**.

| Mã | Nghĩa |
| --- | --- |
| 401 | Chưa xác thực, đăng nhập lại có ích |
| 403 | Biết bạn là ai nhưng không có quyền |

### Session cookie
Server giữ dữ liệu session, trình duyệt chỉ giữ **id ngẫu nhiên** trong cookie. Xoá session ở server là đăng xuất ngay; đổi id khi đăng nhập để chống session fixation.

- `HttpOnly`: JavaScript không đọc được
- `Secure`: chỉ gửi qua HTTPS
- `SameSite`: giảm CSRF
- `__Host-`: subdomain không ghi đè được

### Lưu credential trên trình duyệt
Chỗ nào JavaScript đọc được thì **XSS** cũng đọc được. Web nên dùng **BFF**: token giữ ở server, trình duyệt chỉ có cookie `HttpOnly`.

| Chỗ lưu | JS đọc được | Tự gửi theo request |
| --- | --- | --- |
| Cookie `HttpOnly` | Không | Có |
| `sessionStorage` | Có | Không |
| `localStorage` | Có | Không |

### JWT: ký chứ không mã hoá
**JWT** là token tự mô tả có chữ ký: server kiểm chữ ký và hạn mà không tra store. Payload chỉ là Base64url, ai cũng đọc được.

```mermaid
flowchart TD
  T["header.payload.signature"] --> A{"Thuật toán do server cố định?"}
  A -->|"Không"| X["Từ chối: alg none, nhầm thuật toán"]
  A -->|"Có"| S["Kiểm chữ ký"]
  S --> C["Kiểm iss, aud, exp"]
  C --> OK["Tin claim"]
```

### Thu hồi và refresh token
JWT không thu hồi được trước hạn nếu không thêm trạng thái. Access 5–15 phút, **refresh token xoay vòng** có phát hiện dùng lại.

| Cách thu hồi | Độ trễ |
| --- | --- |
| TTL ngắn | Tối đa bằng TTL |
| Denylist theo `jti` | Tức thì, tra Redis |
| Token version `ver` | Tức thì cho cả user |

### Session hay JWT
Session + Redis đơn giản, thu hồi ngay; **JWT** hợp nhiều service, nhiều loại client nhưng nhiều bẫy cấu hình.

- Web một khối, vài service: session + Redis
- Nhiều service, mobile, có auth server: JWT ngắn hạn
- Đăng xuất mọi thiết bị: token version
- Session + Redis thêm dưới 1 ms mỗi request

### Ghi nhớ
- Basic auth gửi mật khẩu mọi request, chỉ dùng nội bộ qua TLS.
- API key: server chỉ lưu hash.
- Session cần cả idle và absolute timeout.
- Từ Spring Security 6 (vẫn đúng ở 7), không tự lưu SecurityContext vào session.
- Passkey: server chỉ lưu public key; Spring Security 7 bật bằng `http.webAuthn(...)`.
### Điểm phỏng vấn
- Session có thật khó scale? → Không, Spring Session + Redis dùng chung.
- Algorithm confusion là gì? → Token tự chọn thuật toán; server phải cố định.
- Thu hồi JWT trước hạn thế nào? → Denylist `jti`, token version hoặc `sid`.
### Lỗi thường gặp
- Lưu token trong `localStorage`: một lỗi XSS là mất tài khoản.
- Chỉ kiểm chữ ký, bỏ qua `aud`, `iss`, `exp`.
- Xoay vòng refresh token không có khoảng ân hạn, người dùng thật bị đăng xuất.
::::

::::lab
**Nhiệm vụ:** `auth-service` phát JWT 5 phút, `gateway` (Spring Cloud Gateway) kiểm chữ ký, `exp` rồi chuyển `sub` xuống `wallet-service`; chỉ chủ tài khoản đọc được số dư (Phase 4).

**Tự viết:** ký token, resource server, filter `X-User-Id`, kiểm chủ · **Được nhờ agent:** pom, route, user mẫu, script curl.

1. Viết `POST /login`: kiểm mật khẩu, ký JWT HS256 có `sub`, `exp`, `jti`.
2. Cấu hình `gateway`: `/auth/**` mở, còn lại bắt buộc Bearer JWT, decoder dùng chung secret.
3. Viết `GlobalFilter` xoá `X-User-Id` của client, đặt lại bằng `sub` đã kiểm.
4. Khi `wallet-service` chỉ tin `{id}`, token Bình gọi `/accounts/1/balance` thấy số dư An (IDOR).
5. Sửa: so `account.owner` với `X-User-Id` (khác `403`, thiếu `401`), curl lại.
6. Đổi `sub` trong payload token Bình thành `An`, giữ chữ ký, gọi lại.

### Kết quả phải thấy
```text
owner-check=false, Binh token -> {"accountId":1,"balance":1000.00} 200
An   token -> 200 {"accountId":1,"balance":1000.00}
Binh token -> 403
Binh token + X-User-Id: An -> 403
no token   -> 401
tampered   -> HTTP/1.1 401 Unauthorized WWW-Authenticate: Bearer error="invalid_token", error_description="Failed to validate the token"
```

### Thử phá
Đặt TTL 60 giây, gọi `POST /auth/logout` (`204`) rồi dùng lại token: sau logout `200`, exp+30s vẫn `200`, exp+65s mới `401`, vì decoder mặc định cho lệch đồng hồ 60 giây.

### Agent hỏi lại bạn
- Muốn logout có hiệu lực ngay thì thêm gì, mỗi request trả giá gì?
- Vì sao `wallet-service` tin được `X-User-Id`, hạ tầng phải đảm bảo gì?
- Service thứ ba cần kiểm token: chia secret HS256 hay đổi cách ký?
::::

## 1. Vấn đề

SPA lưu JWT hạn 30 ngày trong `localStorage`. Một gói npm bị chèn mã gửi token của **12.000 người dùng** ra ngoài. Bấm "đăng xuất" không có tác dụng: token còn hạn 29 ngày và server không có cách nào thu hồi.

## 2. Ý chính

Mọi credential sau đăng nhập đều là **bearer**: ai cầm cũng dùng được. Hai câu quyết định: JavaScript có đọc được nó không, và server có giữ trạng thái để thu hồi không. Session id là số phiếu gửi xe; JWT là thẻ tên có dấu mộc, bảo vệ chỉ kiểm con dấu.

| Kiểu | Server giữ gì | Thu hồi | Hay hỏng ở đâu |
| --- | --- | --- | --- |
| Session cookie | toàn bộ phiên | tức thì | thiếu cờ cookie, không đổi id khi đăng nhập |
| JWT | chỉ khoá ký | cần thêm trạng thái | không kiểm `aud`, để token chọn thuật toán, lưu ở `localStorage` |
| Passkey | public key | xoá credential | lối khôi phục khi mất thiết bị |

### 2.1 Chọn cách nào?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Session + Redis | web một khối, vài service cùng tin một store | nhiều team, nhiều service không chung store |
| Access JWT ngắn + refresh xoay vòng | nhiều service, mobile, đã có auth server | chỉ một app web: thêm bẫy mà không được gì |
| BFF + cookie `HttpOnly` | SPA cần gọi API có token | |
| Passkey (WebAuthn) | thay mật khẩu cho người dùng cuối | máy gọi máy |

### 2.2 Bẫy của JWT và refresh token

- **`alg: none`, algorithm confusion**: để token tự chọn thuật toán thì kẻ tấn công đổi RS256 thành HS256 rồi ký bằng public key. Server **cố định** thuật toán.
- **Chỉ kiểm chữ ký**: chữ ký đúng chỉ chứng minh ai cấp, không chứng minh token dành cho **bạn**. Kiểm `aud`.
- **Refresh xoay vòng**: token đã dùng xuất hiện lại thì thu hồi cả **family**; cần ân hạn vài chục giây cho người mất mạng giữa chừng.

## 3. Trong Spring Security 7 (Spring Boot 4)

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(c -> c.disable())          // chỉ an toàn vì credential là header Bearer, không phải cookie
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(a -> a.anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));
    return http.build();
}
// application.properties
// spring.security.oauth2.resourceserver.jwt.issuer-uri=https://auth.example.dev
// spring.security.oauth2.resourceserver.jwt.audiences=booking-api
// spring.security.oauth2.resourceserver.jwt.jws-algorithms=ES256
// token aud=notification-api -> 401; alg none -> 401; hết hạn 2 phút -> 401
```

Session cho web: `server.servlet.session.cookie.name=__Host-SID`, `http-only=true`, `secure=true`, `same-site=lax`, Spring Session với Redis. Login tự viết phải gọi `securityContextRepository.saveContext(...)`. Passkey: `http.webAuthn(...)`.

::::deep[Lưu credential ở đâu trên trình duyệt]
| | Cookie `HttpOnly` | sessionStorage | localStorage |
| --- | --- | --- | --- |
| Tự gửi theo request | có | không | không |
| JavaScript đọc được | không | có | có |
| Rủi ro chính | CSRF (chặn bằng `SameSite`, token CSRF) | XSS | XSS, sống mãi |

Chỗ nào JavaScript đọc được thì XSS cũng đọc được. SPA nên đi qua **BFF** (backend for frontend): BFF giữ token, trình duyệt chỉ có cookie `__Host-` `HttpOnly`. Đăng nhập phải đổi session id để chặn session fixation.
::::

## 4. Làm việc với AI

**Giao cho AI:** `SecurityFilterChain`, test MockMvc cho 401/403/token bị sửa, chuyển cấu hình cũ có `.and()` sang lambda DSL.

**Tự kiểm trong code AI viết:**

- [ ] Thuật toán cố định ở server, không đọc `alg` từ token.
- [ ] Có kiểm `aud`, không chỉ chữ ký và `exp`.
- [ ] Không có token trong `localStorage`; session cookie đủ `HttpOnly`, `Secure`, `SameSite`.
- [ ] Refresh token lưu hash, xoay vòng, có test reuse detection và ân hạn.

## 5. Bài tập

### Bài 1: `JwtDecoder` AI viết

AI mô tả "an toàn: đã cố định ES256, kiểm chữ ký và hạn". Cùng auth server còn cấp token cho `notification-api`.

```java
@Bean
JwtDecoder jwtDecoder() {
    return NimbusJwtDecoder
        .withJwkSetUri("https://auth.example.dev/.well-known/jwks.json")
        .jwsAlgorithm(SignatureAlgorithm.ES256)
        .build();
}
```

Tìm lỗi, nêu test chứng minh, sửa.

::::deep[Lời giải Bài 1]
Không kiểm `iss` lẫn `aud`: token cấp cho `notification-api` có chữ ký đúng, còn hạn, nên `booking-api` chấp nhận.

Test: ký token có `aud = notification-api` bằng khoá test trong JWKS giả, gọi `/api/flights`, phải nhận `401`; code trên trả `200`.

Sửa: `decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(JwtValidators.createDefaultWithIssuer(issuer), new JwtClaimValidator<List<String>>("aud", aud -> aud.contains("booking-api"))))`, hoặc chỉ dùng property `issuer-uri` + `audiences`.
::::

### Bài 2: Bị đăng xuất hàng loạt

Sau khi bật reuse detection cho refresh token, ticket "tự nhiên bị đăng xuất" từ 5 lên 300 mỗi ngày, 80% từ Android dùng 4G. Log có `reuse detected` cách lần refresh thành công trước 1–3 giây, cùng thiết bị, cùng IP. Tấn công hay lỗi thiết kế?

::::deep[Lời giải Bài 2]
Lỗi thiết kế: app mất mạng lúc nhận response, server đã đánh dấu `r1` đã dùng và cấp `r2`, client không nhận được nên gửi lại `r1`, cả family bị thu hồi. Hai tab SPA cùng refresh một lúc cũng vậy.

15 phút: chuyển reuse detection sang chỉ ghi log bằng feature flag. Sửa gốc: ân hạn vài chục giây trả lại đúng `r2`; client chỉ chạy một luồng refresh mỗi lúc. Đánh dấu đã dùng bằng `UPDATE ... WHERE token_hash = ? AND used_at IS NULL` và kiểm số dòng.
::::

## Tóm tắt

- 401 là chưa xác thực, 403 là thiếu quyền.
- Session cookie đủ bốn cờ, đổi id khi đăng nhập.
- JWT: cố định thuật toán, kiểm `iss`, `aud`, `exp`.
- Access ngắn hạn + refresh xoay vòng có ân hạn.
- Không token trong `localStorage`; SPA dùng BFF.

Đọc thêm: [Spring Security cho REST API](/posts/spring-security-rest-jwt-resource-server).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| authentication | /ɔːˌθen.tɪˈkeɪ.ʃən/ | xác thực | "Authentication answers who is calling." |
| authorization | /ˌɔː.θər.əˈzeɪ.ʃən/ | phân quyền | "Authorization decides what that caller may do." |
| bearer token | /ˈber.ər ˈtoʊ.kən/ | token ai cầm cũng dùng được | "A bearer token works for whoever holds it, so keep it short-lived." |
| session fixation | /ˈseʃ.ən fɪkˈseɪ.ʃən/ | gài sẵn session id | "We rotate the session ID on login to prevent session fixation." |
| claim | /kleɪm/ | trường thông tin trong token | "We always validate the audience claim." |
| reuse detection | /ˌriːˈjuːs dɪˈtek.ʃən/ | phát hiện dùng lại | "On reuse detection we revoke the whole token family." |
| revocation | /ˌrev.əˈkeɪ.ʃən/ | thu hồi | "JWTs trade instant revocation for stateless verification." |
| backend for frontend | /ˈbæk.end fɔːr ˈfrʌnt.end/ | backend riêng cho frontend | "With a backend-for-frontend, tokens never reach the browser." |
| passkey | /ˈpæs.kiː/ | khoá đăng nhập thay mật khẩu | "Passkeys are phishing-resistant because they're bound to the origin." |
| relying party | /rɪˈlaɪ.ɪŋ ˈpɑːr.ti/ | site nhận và kiểm passkey | "The relying party stores only the public key." |
