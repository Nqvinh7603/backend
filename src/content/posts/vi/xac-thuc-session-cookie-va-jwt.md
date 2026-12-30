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
### Authentication và authorization: lỗi 401 và 403
Authentication xác định người gọi là ai, authorization quyết định người đó được làm gì. Mỗi việc có một mã lỗi riêng.

| Mã | Nghĩa |
| --- | --- |
| 401 | Chưa xác thực, cần đăng nhập lại |
| 403 | Biết bạn là ai nhưng không có quyền |

### Đăng nhập bằng session cookie
Server giữ dữ liệu session, trình duyệt chỉ giữ một id ngẫu nhiên trong cookie. Server xoá session thì người dùng bị đăng xuất ngay. Phải đổi id khi đăng nhập để chống **session fixation**.

- `HttpOnly`: JavaScript không đọc được
- `Secure`: chỉ gửi qua HTTPS
- `SameSite`: giảm CSRF
- `__Host-`: subdomain không ghi đè được

### Lưu token ở đâu trên trình duyệt
Chỗ nào JavaScript đọc được thì mã độc XSS cũng đọc được. Web nên có một backend riêng (**BFF**) giữ token, trình duyệt chỉ có cookie `HttpOnly`.

| Chỗ lưu | JS đọc được | Tự gửi theo request |
| --- | --- | --- |
| Cookie `HttpOnly` | Không | Có |
| `sessionStorage` | Có | Không |
| `localStorage` | Có | Không |

### Kiểm tra JWT: thuật toán, chữ ký, iss, aud, exp
**JWT** mang sẵn thông tin và chữ ký, nên server kiểm được mà không cần tra database. Payload không được mã hoá nên ai cũng đọc được.

```mermaid
flowchart TD
  T["header.payload.signature"] --> A{"Thuật toán do server cố định?"}
  A -->|"Không"| X["Từ chối: alg none, nhầm thuật toán"]
  A -->|"Có"| S["Kiểm chữ ký"]
  S --> C["Kiểm iss, aud, exp"]
  C --> OK["Tin claim"]
```

### Thu hồi JWT và xoay vòng refresh token
Muốn thu hồi JWT trước hạn, server phải lưu thêm trạng thái. Access token nên sống 5–15 phút, kèm **refresh token** chỉ dùng một lần.

| Cách thu hồi | Độ trễ |
| --- | --- |
| TTL ngắn | Tối đa bằng TTL |
| Denylist theo `jti` | Tức thì, tra Redis |
| Token version `ver` | Tức thì cho cả user |

### Khi nào chọn session, khi nào chọn JWT
Session trong Redis đơn giản và thu hồi được ngay. JWT hợp với nhiều service, nhiều loại client, nhưng dễ cấu hình sai.

- Web một khối, vài service: session + Redis
- Nhiều service, mobile, có auth server: JWT ngắn hạn
- Đăng xuất mọi thiết bị: token version
- Tra session trong Redis thêm dưới 1 ms mỗi request

### Ghi nhớ
- Basic auth gửi mật khẩu trong mọi request, chỉ dùng nội bộ qua TLS.
- Với API key, server chỉ lưu hash.
- Session cần cả idle timeout và absolute timeout.
- Từ Spring Security 6, endpoint đăng nhập tự viết phải tự lưu SecurityContext vào session.
- Với passkey, server chỉ lưu public key. Spring Security bật bằng `http.webAuthn(...)`.
### Điểm phỏng vấn
- Session có khó scale không? → Không, các máy dùng chung session trong Redis.
- Algorithm confusion là gì? → Kẻ tấn công đổi thuật toán ghi trong token, nên server phải cố định nó.
- Thu hồi JWT trước hạn thế nào? → Dùng denylist `jti`, token version hoặc `sid`.
### Lỗi thường gặp
- Lưu token trong `localStorage`, một lỗi XSS là đủ để lộ token.
- Chỉ kiểm chữ ký, bỏ qua `aud`, `iss`, `exp`.
- Xoay vòng refresh token mà không có khoảng ân hạn, người dùng thật bị đăng xuất.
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

Một web đặt vé dạng SPA nhận JWT hạn 30 ngày sau khi đăng nhập và cất vào `localStorage`. Rồi một gói npm bị chèn mã lạ, token của 12.000 người dùng bị gửi ra ngoài. Team nhắn mọi người đăng xuất rồi đăng nhập lại, nhưng kẻ trộm vẫn vào được. Token còn hạn 29 ngày và server không lưu gì để huỷ được từng token.

## Session và JWT khác nhau ở khả năng thu hồi

**Session xoá ở server là hết tác dụng ngay. JWT đã phát ra thì có hiệu lực tới lúc hết hạn, vì server không lưu gì.**

```mermaid
flowchart LR
  L["Đăng nhập: mật khẩu hoặc passkey"] --> S["Session id trong cookie HttpOnly"]
  L --> J["Access JWT ngắn hạn + refresh token"]
  S --> R["Server tra store: thu hồi tức thì"]
  J --> V["Server kiểm chữ ký: thu hồi theo TTL"]
```

| | Session | JWT |
| --- | --- | --- |
| Trình duyệt giữ | Một id ngẫu nhiên trong cookie | Token có sẵn thông tin và chữ ký |
| Server làm gì mỗi request | Tra hồ sơ theo id | Kiểm chữ ký và hạn, không tra database |
| Đăng xuất | Xoá hồ sơ, hết tác dụng ngay | Chỉ xoá được bản trên máy người dùng |

Chữ ký chỉ giúp phát hiện token bị sửa. Nội dung JWT là Base64url, ai cầm cũng đọc được, nên đừng để số điện thoại hay email trong đó.

## Dùng session cookie với Redis cho một app web

**Chỉ có một app web thì chọn session. Lưu trong Redis là chạy được trên nhiều máy, mỗi request thêm chưa tới 1 ms.**

| Thuộc tính cookie | Tác dụng |
| --- | --- |
| `HttpOnly` | JavaScript không đọc được id |
| `Secure` | Chỉ gửi qua HTTPS |
| `SameSite=Lax` | Không gửi kèm khi trang khác POST tới trang của bạn |
| Tên bắt đầu bằng `__Host-` | Subdomain không ghi đè được |

Trong Spring Boot, chỉnh ở `server.servlet.session.cookie.*`, còn Spring Session lo việc lưu vào Redis.

Phải đổi session id khi đăng nhập, nếu không kẻ xấu gài sẵn một id vào máy nạn nhân rồi dùng chung (session fixation). `formLogin` tự đổi. Endpoint tự viết thì bạn phải đổi, và gọi `securityContextRepository.saveContext(...)`, vì từ bản 6 Spring không tự lưu.

## Dùng JWT và refresh token cho nhiều service và mobile

**Nhiều service hoặc có app mobile thì dùng JWT sống 5 tới 15 phút, kèm refresh token lưu trong database để huỷ được.**

JWT hết hạn thì client gửi refresh token để xin cái mới, cách làm có ở [bài refresh token xoay vòng](https://steelreed.com/posts/refresh-token-xoay-vong-va-phan-quyen-spring/).

| Cần chặn ngay, không chờ hết hạn | Cách làm |
| --- | --- |
| Một token | Ghi `jti` vào danh sách chặn trong Redis |
| Mọi thiết bị của một người | Tăng số phiên bản token của user |

Cả hai cách làm request nào cũng thêm một lần tra, gần như quay về session. Vì thế một app web chọn JWT gần như không được lợi gì.

## Kiểm tra thuật toán và aud của JWT trong Spring Security

**Chữ ký đúng vẫn chưa đủ: server phải tự định thuật toán và kiểm token có được phát cho mình không.**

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

| Dòng cấu hình | Thiếu nó thì sao |
| --- | --- |
| `jws-algorithms` | Token tự khai thuật toán, kẻ xấu ghi `alg: none`, hoặc đổi RS256 thành HS256 rồi ký bằng public key của bạn |
| `audiences` | Token phát cho `notification-api` dùng được ở `booking-api`, nên một service làm lộ là ảnh hưởng các service khác |

## SPA lưu token ở đâu: localStorage hay BFF

**Chỗ nào JavaScript đọc được thì mã độc trên trang cũng đọc được, nên để một backend nhỏ giữ token thay trình duyệt.**

Backend đó gọi là BFF (backend for frontend). Trình duyệt chỉ có cookie `HttpOnly`. Mã độc vẫn gọi được API lúc trang đang mở, nhưng không lấy được token để dùng tiếp trong 29 ngày sau.

| Kiểu khác | Khi nào dùng |
| --- | --- |
| Basic auth | Chỉ nội bộ qua TLS, vì gửi mật khẩu theo từng request |
| API key | Máy gọi máy, server chỉ lưu hash của key |
| Passkey | Thay mật khẩu cho người dùng cuối. Khoá gắn với tên miền nên trang giả không lừa được, nhưng phải có cách vào lại khi mất máy |

## Bài tập

### Bài 1: `JwtDecoder` thiếu bước kiểm tra claim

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

### Bài 2: Refresh token dùng một lần làm user bị đăng xuất

Refresh token của bạn chỉ dùng được một lần, dùng lại là thu hồi hết. Sau khi bật tính năng đó, số ticket "tự nhiên bị đăng xuất" từ 5 lên 300 mỗi ngày, 80% từ Android dùng 4G. Log có `reuse detected` cách lần refresh thành công trước 1 tới 3 giây, cùng thiết bị, cùng IP. Đây là tấn công hay lỗi thiết kế?

::::deep[Lời giải Bài 2]
Lỗi thiết kế. App mất mạng đúng lúc nhận response: server đã đánh dấu `r1` là dùng rồi và cấp `r2`, còn app không nhận được `r2` nên gửi lại `r1`. Server tưởng bị trộm, thu hồi cả chuỗi. Hai tab của một SPA cùng refresh một lúc cũng gây ra lỗi này.

Trong 15 phút đầu, chuyển phần phát hiện dùng lại sang chỉ ghi log, bằng feature flag. Sau đó thêm khoảng ân hạn vài chục giây, trong khoảng đó gửi lại `r1` thì trả đúng `r2` đã cấp. Phía client chỉ cho một lượt refresh chạy mỗi lúc.

Bước đánh dấu nên là `UPDATE ... WHERE token_hash = ? AND used_at IS NULL` rồi xem đổi được mấy dòng, để hai request song song không cùng được cấp token mới.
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
