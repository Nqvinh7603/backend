---
title: "Xác thực: Basic, API key, session cookie và JWT"
description: "Token của 12.000 người bị lấy mất, và nút đăng xuất không giúp được gì. Từ đó đi qua session cookie và JWT: cái nào thu hồi được ngay, JWT phải kiểm những gì, cất ở đâu trên trình duyệt, và khi nào chọn cách nào."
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
App web một khối hay vài service thì giữ session trong Redis, trình duyệt chỉ cầm một id trong cookie `HttpOnly`, xoá session là đăng xuất ngay. Có mobile hoặc nhiều service thì dùng JWT sống 5 tới 15 phút kèm refresh token. JWT nào cũng phải kiểm thuật toán, `iss`, `aud` và `exp`, và đừng cất nó trong `localStorage`.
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

Một team làm web đặt vé dạng SPA. Đăng nhập xong, server trả về một JWT hạn 30 ngày, web cất vào `localStorage`. Rồi một gói npm bị chèn mã lạ, và token của 12.000 người dùng bị gửi ra ngoài. Team nhắn mọi người đăng xuất rồi đăng nhập lại. Kẻ trộm vẫn vào được như thường, vì token còn hạn 29 ngày và server không có cách nào huỷ nó.

## Đăng xuất rồi mà token vẫn chạy

Sau khi đăng nhập, trình duyệt phải cầm một thứ để lần sau server nhận ra bạn, và ai cầm được thứ đó thì server coi là bạn. Có hai kiểu, khác nhau ở chỗ server có nhớ gì về bạn hay không.

```mermaid
flowchart LR
  L["Đăng nhập: mật khẩu hoặc passkey"] --> S["Session id trong cookie HttpOnly"]
  L --> J["Access JWT ngắn hạn + refresh token"]
  S --> R["Server tra store: thu hồi tức thì"]
  J --> V["Server kiểm chữ ký: thu hồi theo TTL"]
```

Với session, server giữ hồ sơ của phiên đăng nhập, trình duyệt chỉ giữ một id ngẫu nhiên trong cookie. Giống gửi xe: bạn cầm số phiếu, xe nằm trong bãi. Bấm đăng xuất là server xoá hồ sơ, id kia vô dụng ngay lúc đó.

JWT mang luôn thông tin trong token, kèm chữ ký của server. Nó giống tấm thẻ tên có đóng dấu, bảo vệ nhìn dấu và ngày hết hạn là cho qua, khỏi gọi hỏi ai. Cũng vì vậy mà thẻ đã phát ra thì không đòi lại được trước ngày ghi trên đó. Nút đăng xuất của team kia chỉ xoá bản trên máy người dùng.

Con dấu ấy chỉ chống sửa. Nội dung JWT là Base64url, ai cầm cũng đọc được, nên đừng để số điện thoại hay email trong đó.

## Một app web thì mình chọn session

Nhiều người né session vì nghe nói khó chạy nhiều máy. Cất nó trong Redis bằng Spring Session thì máy nào cũng đọc được, mỗi request thêm chưa tới 1 ms.

Phần dễ sai là cookie. `HttpOnly` để JavaScript không đọc được id, `Secure` để chỉ gửi qua HTTPS, `SameSite=Lax` để trang khác không mượn được cookie khi gửi POST. Đặt tên bắt đầu bằng `__Host-` thì subdomain không ghi đè được. Trong Spring Boot, mấy thứ này nằm ở `server.servlet.session.cookie.*`.

Đăng nhập xong thì phải đổi session id. Không đổi thì kẻ xấu gài sẵn một id vào máy nạn nhân, chờ họ đăng nhập rồi dùng chung, gọi là session fixation. `formLogin` của Spring Security tự đổi giúp. Tự viết endpoint đăng nhập thì bạn phải lo việc đó, và gọi thêm `securityContextRepository.saveContext(...)`, vì từ bản 6 Spring không tự lưu nữa.

## Nhiều service, thêm app mobile

Mười service của nhiều team khó mà dùng chung một kho session, app mobile lại gọi thẳng API. Lúc đó JWT đỡ việc, với điều kiện nó sống ngắn, 5 tới 15 phút. Hết hạn, client đưa refresh token ra xin cái mới, và refresh token nằm trong database nên huỷ được. Cách làm có ở [bài refresh token xoay vòng](https://steelreed.com/posts/refresh-token-xoay-vong-va-phan-quyen-spring/).

Có lúc cần đuổi một người ngay, không chờ nổi 15 phút. Khi ấy server lại phải nhớ: ghi `jti` của token vào danh sách chặn trong Redis, hoặc tăng số phiên bản token của user để mọi thiết bị rớt cùng lúc. Request nào cũng thêm một lần tra, gần như quay về session. Vì thế chỉ có một app web mà chọn JWT thì nhận đủ bẫy mà không được lợi gì.

## Chữ ký đúng, nhưng token của API khác

Kiểm JWT trong Spring Security 7 chỉ cần chừng này:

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

Dòng `jws-algorithms` có mặt vì token tự khai thuật toán của nó trong header. Server tin theo thì người ta ghi `alg: none`, hoặc đổi RS256 thành HS256 rồi ký bằng chính public key của bạn. Thuật toán phải do server định trước.

Dòng `audiences` hay bị quên hơn. Chữ ký đúng chỉ cho biết auth server đã phát token này, còn phát cho ai thì nằm ở claim `aud`. Token dành cho `notification-api` mà `booking-api` cũng nhận thì một service yếu bị lộ là kéo theo cả đám.

## Vậy SPA cất token ở đâu

Chỗ nào JavaScript của bạn đọc được thì mã độc chạy trên trang cũng đọc được, nên `localStorage` và `sessionStorage` đều không ổn. Mình đặt một backend mỏng đứng giữa (backend for frontend, BFF). Nó giữ token, trình duyệt chỉ có cookie `HttpOnly`. Mã độc vẫn gọi được API trong lúc trang đang mở, nhưng không mang token về nhà dùng 29 ngày được.

Hai kiểu cũ hơn vẫn có chỗ của nó. Basic auth gửi mật khẩu theo từng request, chỉ nên dùng nội bộ qua TLS. API key hợp với máy gọi máy, server chỉ lưu hash của key. Với người dùng cuối thì passkey đáng thay mật khẩu, vì khoá gắn với đúng tên miền nên trang giả không lừa được, miễn là bạn đã nghĩ cách cho họ vào lại khi mất máy.

## Bài tập

### Bài 1: `JwtDecoder` AI viết

AI đưa đoạn này kèm câu "an toàn: đã cố định ES256, kiểm chữ ký và hạn". Cùng auth server đó còn cấp token cho `notification-api`.

```java
@Bean
JwtDecoder jwtDecoder() {
    return NimbusJwtDecoder
        .withJwkSetUri("https://auth.example.dev/.well-known/jwks.json")
        .jwsAlgorithm(SignatureAlgorithm.ES256)
        .build();
}
```

Tìm lỗi, nghĩ ra một test chứng minh, rồi sửa.

::::deep[Lời giải Bài 1]
Nó không kiểm `iss` lẫn `aud`. Token cấp cho `notification-api` có chữ ký đúng, còn hạn, nên `booking-api` nhận luôn.

Test: ký một token có `aud = notification-api` bằng khoá test trong JWKS giả, gọi `/api/flights`. Phải nhận `401`, còn code trên trả `200`.

Cách gọn nhất là bỏ bean này, dùng property `issuer-uri` và `audiences`. Muốn giữ bean thì gắn thêm `decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(JwtValidators.createDefaultWithIssuer(issuer), new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains("booking-api"))))`. Đừng bỏ `aud != null`, vì token không có claim này sẽ làm lambda ném `NullPointerException`.
::::

### Bài 2: Bị đăng xuất hàng loạt

Refresh token của bạn chỉ dùng được một lần, dùng lại là thu hồi hết. Sau khi bật tính năng đó, số ticket "tự nhiên bị đăng xuất" từ 5 lên 300 mỗi ngày, 80% từ Android dùng 4G. Log có `reuse detected` cách lần refresh thành công trước 1 tới 3 giây, cùng thiết bị, cùng IP. Đây là tấn công hay lỗi thiết kế?

::::deep[Lời giải Bài 2]
Lỗi thiết kế. App mất mạng đúng lúc nhận response: server đã đánh dấu `r1` là dùng rồi và cấp `r2`, còn app không nhận được `r2` nên gửi lại `r1`. Server tưởng bị trộm, thu hồi cả chuỗi. Hai tab của một SPA cùng refresh một lúc cũng ra cảnh này.

Trong 15 phút đầu, chuyển phần phát hiện dùng lại sang chỉ ghi log, bằng feature flag. Sau đó thêm khoảng ân hạn vài chục giây, trong khoảng đó gửi lại `r1` thì trả đúng `r2` đã cấp. Phía client chỉ cho một lượt refresh chạy mỗi lúc.

Bước đánh dấu nên là `UPDATE ... WHERE token_hash = ? AND used_at IS NULL` rồi xem đổi được mấy dòng, để hai request song song không cùng thắng.
::::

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
