---
title: "Xác thực: Basic, API key, session cookie và JWT"
description: "Basic auth, API key, session cookie với đủ cờ bảo mật, lưu token ở đâu trên trình duyệt, cấu tạo và bẫy của JWT, refresh token xoay vòng, thu hồi token và Spring Security 6."
date: 2026-11-18
area: security
level: senior
kind: concept
series: backend-advanced
tags: [authentication, session-cookie, jwt, refresh-token, spring-security]
---

> Cụm bài **Bảo mật backend**: [1. Encoding, hash, mã hoá và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so) · [2. Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10) · **4. Xác thực: session, cookie và JWT** · [5. Phân quyền, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2)

Mọi request tới API phải trả lời hai câu: "ai đang gọi?" và "người đó có được làm việc này không?". Bài này lo câu thứ nhất: Basic auth, API key, session cookie và JWT, cùng những bẫy phỏng vấn senior hay hỏi: lưu token ở đâu, thu hồi JWT thế nào, refresh token xoay vòng ra sao. Câu thứ hai (RBAC, permission, SSO, OAuth2) nằm ở [phần 5](/posts/phan-quyen-rbac-sso-va-oauth2). Nên đọc [phần 1](/posts/ma-hoa-hash-va-chu-ky-so) trước để nắm encoding, HMAC và chữ ký số.

Code Java trong bài đã chạy với JDK 21; cấu hình Spring Security 6 chưa chạy trong ứng dụng thật.

## 1. Danh tính, xác thực và phân quyền

- **Danh tính (identity)**: thuộc tính xác định duy nhất một chủ thể: user id, email, client id của một service.
- **Xác thực (authentication)**: chứng minh "tôi là X" bằng mật khẩu, OTP, chứng chỉ, hay token do bên đáng tin cấp.
- **Phân quyền (authorization)**: quyết định X được làm gì với tài nguyên nào.

Ở sân bay, đưa căn cước ở cửa an ninh là xác thực; đưa thẻ lên tàu ở cửa ra máy bay là phân quyền. Căn cước hợp lệ không cho bạn lên mọi chuyến bay.

:::pitfall[Trả 403 khi chưa xác thực và 401 khi thiếu quyền]{level=junior}
`401 Unauthorized` thực ra nghĩa là **chưa xác thực** (thiếu hoặc sai credential) và phải kèm header `WWW-Authenticate`. `403 Forbidden` nghĩa là server biết bạn là ai nhưng bạn **không có quyền**. Trả lẫn hai mã làm client xử lý sai: gặp 401 thì refresh token hoặc đăng nhập lại; gặp 403 thì đăng nhập lại cũng vô ích. Với tài nguyên mà lộ sự tồn tại cũng là rò rỉ (đơn hàng của người khác), trả 404 thay cho 403 là chấp nhận được.
:::

## 2. Basic auth và API key

### 2.1. Basic auth

Client gửi `Authorization: Basic base64(username:password)` ở **mọi** request. Thiếu header thì server trả 401 kèm `WWW-Authenticate: Basic realm="api"` và trình duyệt hiện hộp thoại đăng nhập.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: GET /reports
    S-->>C: 401 + WWW-Authenticate Basic
    C->>S: GET /reports + Authorization Basic dXNlcjpwYXNz
    S->>S: Giải Base64, kiểm mật khẩu bằng bcrypt
    S-->>C: 200 + dữ liệu
```

Base64 là encoding, không phải mã hoá. Hạn chế thật sự: mật khẩu gốc đi trên mọi request; server chạy hàm băm mật khẩu cố ý chậm ở mọi request; không có đăng xuất. Basic auth vẫn hợp cho công cụ nội bộ hay service gọi service **qua TLS**; không dùng cho người dùng cuối.

### 2.2. API key

Với tích hợp máy với máy, API key là chuỗi ngẫu nhiên dài gửi trong `Authorization: Bearer ...` hoặc `X-API-Key`. Nó là **bearer secret**: ai cầm là thành chủ. Thiết kế tốt:

- Sinh bằng `SecureRandom`, tối thiểu 128 bit, có tiền tố đọc được (`sk_live_`, `sk_test_`) để công cụ quét secret nhận ra.
- **Chỉ lưu hash** (SHA-256 là đủ vì key đã có entropy cao, không cần hàm chậm như mật khẩu, xem [phần 2](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)), kèm vài ký tự đầu để tra cứu và hiển thị.
- Gắn scope, chủ sở hữu, hạn dùng; cho hai key cùng hiệu lực một thời gian để xoay vòng.
- Cần chống sửa nội dung hay phát lại thì key không đủ; ký HMAC trên nội dung kèm timestamp như cổng thanh toán ([phần 1](/posts/ma-hoa-hash-va-chu-ky-so)).

:::tradeoff[API key hay OAuth2 client credentials cho tích hợp máy với máy]{level=mid}
- **API key**: một header là xong, không cần auth server; nhưng key sống lâu, lộ là dùng được tới khi bị thu hồi, và mỗi service tự tra bảng key.
- **OAuth2 client credentials**: client đổi `client_id` + secret lấy access token ngắn hạn; service chỉ kiểm chữ ký token, secret gốc ít khi đi trên mạng. Đổi lại phải vận hành auth server và đối tác viết thêm bước lấy token.
- API công khai cho nhiều đối tác nhỏ: API key. Đã có auth server, cần token ngắn hạn và audit tập trung: client credentials.
:::

## 3. Session cookie

### 3.1. Luồng và cờ của cookie

Sau khi đăng nhập, server tạo **session** (user id, thời điểm tạo...) ở phía server và gửi **session id** trong cookie. Trình duyệt tự gửi cookie ở các request sau, server tra session theo id.

```mermaid
sequenceDiagram
    participant B as Trình duyệt
    participant S as Server
    participant R as Session store
    B->>S: POST /login
    S->>R: Tạo session cho user 42
    S-->>B: Set-Cookie SID=random, HttpOnly, Secure, SameSite=Lax
    B->>S: GET /orders + Cookie SID
    S->>R: Tra session theo SID
    S-->>B: 200 + đơn hàng
```

Session id chỉ là con trỏ ngẫu nhiên; xoá session ở store là đăng xuất có hiệu lực ngay, điểm mạnh lớn nhất so với JWT.

| Thuộc tính | Tác dụng |
| --- | --- |
| `HttpOnly` | JavaScript không đọc được cookie |
| `Secure` | Chỉ gửi qua HTTPS |
| `SameSite=Lax` / `Strict` | Không gửi cookie khi request bắt nguồn từ site khác (giảm CSRF) |
| Tiền tố `__Host-` | Trình duyệt chỉ nhận nếu có `Secure`, `Path=/`, không `Domain`: subdomain không ghi đè được |

Slide nói session cookie "dễ bị XSS và CSRF". Chính xác hơn: với `HttpOnly`, XSS **không đọc được** session id; CSRF thì `SameSite` chặn phần lớn, CSRF token chặn phần còn lại ([phần 3](/posts/tan-cong-web-va-owasp-top-10)).

:::pitfall[Không đổi session id sau khi đăng nhập là mở cửa cho session fixation]{level=mid}
Kẻ tấn công lấy một session id hợp lệ chưa đăng nhập rồi gài vào trình duyệt nạn nhân (link có `;jsessionid=`, hay subdomain ghi cookie lên domain cha). Nạn nhân đăng nhập, server gắn user vào **chính id đó**, và kẻ tấn công đang cầm id ấy thành người đã đăng nhập. Chặn: cấp session id mới khi đăng nhập hoặc đổi mức quyền (Spring Security mặc định `changeSessionId()`), tắt session id trên URL, dùng tiền tố `__Host-`.
:::

Cần cả **idle timeout** (15–30 phút không hoạt động) và **absolute timeout** (8–12 giờ dù vẫn hoạt động); chỉ có idle thì phiên bị trộm mà kẻ gian giữ "nóng" sẽ sống mãi. Đổi mật khẩu thì huỷ mọi phiên.

### 3.2. Session có khó scale không?

Slide nói session "stateful nên khó scale". Chỉ đúng khi session nằm trong RAM từng instance; Spring Session với Redis cho mọi instance dùng chung, mỗi request thêm một lần đọc dưới 1 ms.

:::tradeoff[Session lưu trong Redis hay JWT stateless]{level=senior}
- **Session + Redis**: thu hồi tức thì, cookie nhỏ, không đưa dữ liệu ra client, dễ làm "đăng xuất mọi thiết bị". Cái giá: mọi request phụ thuộc Redis, và chỉ hợp khi các service cùng tin một store.
- **JWT**: service tự kiểm chữ ký, không gọi ra ngoài, hợp với nhiều service của nhiều team và với mobile. Cái giá: không thu hồi được trước hạn nếu không thêm trạng thái, token to, nhiều bẫy cấu hình.
- Web một khối hoặc vài service: session + Redis đơn giản và an toàn hơn. Nhiều service, nhiều loại client, có auth server: access JWT ngắn hạn + refresh token có trạng thái.
:::

## 4. Lưu credential ở đâu trên trình duyệt

| | Cookie | sessionStorage | localStorage |
| --- | --- | --- | --- |
| Dung lượng | ~4 KB mỗi cookie | ~5 MB | ~5–10 MB |
| Sống tới khi | Server đặt `Expires`/`Max-Age` | Đóng tab | Bị xoá chủ động |
| Tự gửi theo request | Có | Không | Không |
| JavaScript đọc được | Không, nếu `HttpOnly` | Có | Có |

:::pitfall[Token trong localStorage biến mọi lỗi XSS thành chiếm tài khoản]{level=senior}
Slide gợi ý lưu token trong local storage, nhưng mọi script chạy trên origin của bạn (một lỗi XSS nhỏ, một thư viện npm bị chèn mã) đều đọc được localStorage và gửi token đi, rồi kẻ gian dùng token từ máy họ tới khi hết hạn. Với cookie `HttpOnly`, XSS chỉ gửi được request **trong lúc trang đang mở**, không mang credential đi được. Ứng dụng web nên để token ở server (mô hình BFF) và chỉ đưa cho trình duyệt cookie `HttpOnly; Secure; SameSite`; nếu buộc giữ token ở client thì access token trong bộ nhớ JavaScript, refresh token trong cookie `HttpOnly` giới hạn `Path` tới endpoint refresh.
:::

**BFF (Backend for Frontend)** là backend mỏng đứng trước SPA: giữ token phía server, cấp cho trình duyệt session cookie thường, gắn access token khi chuyển tiếp tới API. Đây là khuyến nghị hiện tại của IETF cho ứng dụng trình duyệt. App mobile lưu token trong Keychain/Keystore.

## 5. Token-based auth và JWT

### 5.1. Cấu tạo

Server cấp **token tự mô tả, có chữ ký**; client gửi lại trong `Authorization: Bearer ...`; server kiểm chữ ký và hạn, không tra store. Không dựa vào cookie nên tiện cho cả mobile và web.

JWT gồm ba phần Base64url: `header.payload.signature`.

- **Header**: `{"alg":"ES256","typ":"JWT","kid":"2026-11"}`, thuật toán và khoá đã ký.
- **Payload**: bảy claim đăng ký trong RFC 7519 là `iss` (ai cấp), `sub` (về ai), `aud` (cho service nào), `exp` (hết hạn), `nbf` (chưa dùng được trước), `iat` (cấp lúc), `jti` (id token); cộng claim công khai (`email`, `scope`) và claim riêng (`tenant_id`).
- **Signature**: chữ ký trên `base64url(header) + "." + base64url(payload)`.

Ba chỗ slide cần sửa:

1. **JWT thường được ký, không được mã hoá.** Dạng phổ biến là JWS: payload đọc được bởi bất kỳ ai. Sơ đồ "server giải mã token" là sai, server **kiểm chữ ký**. Muốn che nội dung thì dùng JWE, hoặc đơn giản là không đặt dữ liệu nhạy cảm vào token.
2. **"Recommended: AES" không áp dụng cho chữ ký JWT.** AES là mã hoá đối xứng. Thuật toán ký là HS256 (HMAC-SHA256), RS256/PS256 (RSA), ES256 (ECDSA) và EdDSA.
3. Payload ví dụ có `iat` = 1516239022 (2018) và `exp` = 1311281970 (2011): token **hết hạn trước khi được cấp**, thư viện kiểm đúng sẽ từ chối.

:::tradeoff[HS256 hay RS256/ES256 cho JWT]{level=senior}
- **HS256**: nhanh, đơn giản, nhưng mọi service muốn kiểm token phải giữ **cùng secret**, và ai giữ secret cũng **ký được** token. Mười service giữ secret là mười chỗ có thể làm lộ khả năng giả token admin.
- **RS256/ES256**: chỉ auth server giữ private key; service lấy public key qua endpoint JWKS và chỉ kiểm được. Xoay khoá bằng cách công bố khoá mới với `kid` mới, giữ khoá cũ tới khi token cũ hết hạn.
- HS256 khi một service vừa cấp vừa kiểm; còn lại dùng khoá bất đối xứng, ưu tiên ES256 hoặc EdDSA.
:::

### 5.2. Tự viết ký và kiểm HS256

Bản tối giản bằng `javax.crypto` để thấy JWT không có gì bí ẩn (production dùng thư viện như Nimbus JOSE + JWT). Phía cấp chỉ là `b64(header) + "." + b64(payload)` rồi nối thêm HMAC-SHA256 của chuỗi đó; phần đáng học là phía kiểm:

```java
String verify(String token) {
    String[] parts = token.split("\\.", -1);
    if (parts.length != 3) throw new SecurityException("malformed");
    if (!decode(parts[0]).contains("\"alg\":\"HS256\"")) throw new SecurityException("unexpected alg");
    byte[] expected = hmacSha256(parts[0] + "." + parts[1]);
    if (!MessageDigest.isEqual(expected, B64URL_DEC.decode(parts[2])))   // so sánh thời gian hằng
        throw new SecurityException("bad signature");
    String payload = decode(parts[1]);                                   // chỉ đọc claim SAU khi chữ ký đúng
    if (!issuer.equals(claim(payload, "iss"))) throw new SecurityException("bad iss");
    if (!audience.equals(claim(payload, "aud"))) throw new SecurityException("bad aud");
    if (clock.instant().minus(SKEW).isAfter(Instant.ofEpochSecond(numClaim(payload, "exp"))))
        throw new SecurityException("expired");
    return claim(payload, "sub");
}
```

Chạy với token 15 phút: token đúng trả `user-42`; sửa `sub` giữ chữ ký cũ, `alg: none`, sai `aud`, quá 16 phút đều bị từ chối; quá hạn 20 giây (trong độ lệch 30 giây) vẫn qua.

### 5.3. Các bẫy của JWT

:::pitfall[Để token tự chọn thuật toán dẫn tới alg none và nhầm thuật toán]{level=senior}
**alg none**: kẻ tấn công gửi token `"alg":"none"` với chữ ký rỗng, thư viện cũ chấp nhận. **Algorithm confusion**: service dùng RS256 và public key thì ai cũng có; kẻ tấn công đổi header thành HS256 và ký HMAC bằng chính public key làm secret; thư viện có hàm `verify(token, key)` chung chung sẽ dùng public key làm secret HMAC và chấp nhận. Chặn: server **cố định** thuật toán và loại khoá theo cấu hình, không bao giờ đọc từ token.
:::

:::pitfall[Chỉ kiểm chữ ký mà bỏ qua aud, iss và exp]{level=senior}
Chữ ký đúng chỉ chứng minh token do auth server cấp, không chứng minh nó dành cho **bạn**. Một auth server cấp token cho nhiều service thì token của service ít quan trọng có thể đem gọi service thanh toán nếu service này không kiểm `aud`. Luôn kiểm `iss`, `aud`, `exp`, `nbf` với độ lệch đồng hồ 30–60 giây. Thư viện thường mặc định kiểm `exp` nhưng **không** kiểm `aud`.
:::

Thêm: secret HS256 yếu bị dò offline từ một token bắt được (phải là 256 bit ngẫu nhiên); nhét hàng trăm permission làm token vài KB và có thể vượt giới hạn header của proxy; `kid` chỉ dùng để chọn trong tập khoá đã biết.

:::til[JWT không mã hoá: payload chỉ là Base64url]{level=junior}
Phần lớn JWT là JWS (JSON Web Signature): header và payload chỉ được Base64url, ai cầm token cũng đọc được bằng một lệnh `base64 -d`. Chữ ký bảo đảm **không ai sửa được** nội dung mà không bị phát hiện, chứ không giấu nội dung. Muốn giấu phải dùng JWE (JSON Web Encryption), có năm phần thay vì ba. Câu "JWT được mã hoá nên an toàn" trong phỏng vấn là dấu hiệu chưa hiểu.
:::

## 6. Refresh token và thu hồi

### 6.1. Xoay vòng và phát hiện dùng lại

JWT không thu hồi được trước hạn, nên cho **access token sống ngắn** (5–15 phút) và cấp kèm **refresh token** sống dài. Refresh token là chuỗi ngẫu nhiên **có trạng thái** (lưu dạng hash ở auth server), chỉ gửi tới endpoint refresh, và **xoay vòng**: mỗi lần dùng thì token cũ hết hiệu lực, nhận token mới.

Mọi refresh token sinh ra từ một lần đăng nhập thuộc một **family**. Nếu một token **đã dùng** lại xuất hiện, chắc chắn có hai bên đang cầm nó; server không biết ai thật, nên thu hồi cả family.

```java
synchronized String rotate(String presented) {
    Row row = byHash.get(sha256(presented));                 // chỉ lưu hash, không lưu token gốc
    if (row == null || row.revoked()) throw new SecurityException("invalid refresh token");
    if (row.used()) {                                        // token cũ bị dùng lại: thu hồi cả family
        revokeFamily(row.familyId());
        throw new SecurityException("reuse detected");
    }
    byHash.put(sha256(presented), row.markUsed());
    return mint(row.familyId(), row.userId());               // refresh token mới, cùng family
}
```

Chạy thử: xoay `r1` sang `r2`, gửi lại `r1` bị báo "reuse detected", sau đó `r2` cũng bị từ chối. Trong production, `synchronized` thay bằng `UPDATE refresh_token SET used_at = now() WHERE token_hash = ? AND used_at IS NULL` và kiểm số dòng bị ảnh hưởng.

:::pitfall[Xoay vòng refresh token mà không có khoảng ân hạn làm người dùng thật bị đăng xuất]{level=senior}
App mobile mất mạng đúng lúc nhận response refresh: server đã đánh dấu `r1` đã dùng và cấp `r2`, client không nhận được nên gửi lại `r1`, và reuse detection cứng nhắc thu hồi cả family. Hai tab của SPA cùng refresh một lúc cũng vậy. Cách xử lý: khoảng ân hạn vài chục giây trong đó dùng lại `r1` trả lại đúng `r2` đã cấp, và client chỉ chạy một luồng refresh mỗi lúc.
:::

### 6.2. Các cách thu hồi JWT

| Cách | Cơ chế | Độ trễ thu hồi | Cái giá |
| --- | --- | --- | --- |
| TTL ngắn | Chờ hết hạn, thu hồi refresh token | Tối đa bằng TTL | Không thêm gì |
| Denylist theo `jti` | `jti` bị thu hồi vào Redis, TTL bằng phần đời còn lại | Tức thì | Tra Redis mỗi request |
| Token version | Claim `ver` so với `token_version` của user | Tức thì cho cả user | Tra version (cache được) |
| Gắn phiên vào token | Claim `sid` trỏ tới phiên ở server | Tức thì | Quay về có trạng thái |

Dòng cuối là gợi ý "embed session into token" của slide; thường chỉ kiểm `sid` ở thao tác nhạy cảm, thao tác đọc chấp nhận độ trễ bằng TTL. Gợi ý "mức bảo mật của token" ứng với claim `acr`/`amr` (đã có MFA chưa): API nhạy cảm đòi mức cao hoặc bắt xác thực lại.

## 7. Spring Security 6

Ứng dụng web dùng session (Spring Boot 3):

```properties
server.servlet.session.timeout=30m
server.servlet.session.cookie.name=__Host-SID
server.servlet.session.cookie.http-only=true
server.servlet.session.cookie.secure=true
server.servlet.session.cookie.same-site=lax
```

Thêm `spring-session-data-redis` là session chuyển sang Redis. Fixation protection (`changeSessionId`) bật sẵn.

:::til[Spring Security 6 không tự lưu SecurityContext vào session nữa]{level=senior}
Từ Spring Security 6, `SecurityContextHolderFilter` thay cho `SecurityContextPersistenceFilter` và **không tự lưu** `SecurityContext` vào session ở cuối request. Endpoint đăng nhập tự viết chỉ gọi `SecurityContextHolder.getContext().setAuthentication(auth)` sẽ thấy request kế tiếp chưa đăng nhập. Phải gọi `securityContextRepository.saveContext(context, request, response)`. Đây là lỗi hay gặp khi nâng từ Spring Boot 2 lên 3.
:::

API nhận JWT (resource server):

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(c -> c.disable())          // chỉ an toàn vì credential là header Bearer, không phải cookie
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(a -> a
            .requestMatchers(HttpMethod.GET, "/api/flights/**").hasAuthority("SCOPE_flights:read")
            .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));  // scope -> SCOPE_xxx mặc định
    return http.build();
}

@Bean
JwtDecoder jwtDecoder() {
    NimbusJwtDecoder decoder = NimbusJwtDecoder
        .withJwkSetUri("https://auth.example.dev/.well-known/jwks.json")
        .jwsAlgorithm(SignatureAlgorithm.ES256)                              // cố định thuật toán
        .build();
    decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
        JwtValidators.createDefaultWithIssuer("https://auth.example.dev"),   // iss + exp/nbf, lệch 60s
        new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains("booking-api"))));
    return decoder;
}
```

`NimbusJwtDecoder` tự tải và cache JWKS, chọn khoá theo `kid`, tải lại khi gặp `kid` lạ, nên auth server xoay khoá không cần deploy lại service. Ánh xạ claim sang quyền chi tiết và RBAC nằm ở [phần 5](/posts/phan-quyen-rbac-sso-va-oauth2).

## 8. Case study: web và mobile, access 15 phút, đăng xuất mọi thiết bị

**Bài toán**: ứng dụng đặt vé có SPA và app mobile, ba backend service. Access token tối đa 15 phút; "đăng xuất mọi thiết bị" hoặc đổi mật khẩu phải có hiệu lực trong 1 phút; app mobile không bắt đăng nhập lại trong 30 ngày nếu dùng đều.

**Phương án**: chỉ session thì ba service phải gọi store của auth; chỉ JWT 30 ngày thì không thu hồi được. Chọn **access JWT 15 phút + refresh token xoay vòng + token version**.

**Thiết kế**:

- Auth service cấp access token ES256 15 phút với `sub`, `aud`, `scope`, `ver`; các service kiểm qua JWKS.
- Refresh token xoay vòng như mục 6.1, hạn trượt 30 ngày, hạn tuyệt đối 90 ngày.
- Mobile giữ refresh token trong Keychain/Keystore; web đi qua BFF, trình duyệt chỉ có cookie `__Host-` `HttpOnly`.
- "Đăng xuất mọi thiết bị": thu hồi mọi family của user và tăng `users.token_version`; service cache version 30 giây và từ chối token có `ver` cũ hơn. Độ trễ thu hồi ≤ 30 giây.

**Failure mode**: store version chết thì fail-open cho API đọc, fail-closed cho API chuyển tiền; đồng hồ lệch gây lỗi `exp`/`nbf` ngẫu nhiên, nên đồng bộ NTP.

:::tradeoff[Độ dài TTL của access token]{level=senior}
- **5 phút**: token lộ chỉ dùng được ít phút, gần như không cần trạng thái để thu hồi; nhưng refresh nhiều gấp ba, auth server chịu tải và dễ gặp race khi refresh.
- **1 giờ trở lên**: ít refresh; nhưng gần như bắt buộc có denylist hay token version, tức là quay lại có trạng thái.
- 10–15 phút là điểm cân bằng phổ biến; API cực nhạy cảm bổ sung kiểm `sid` hoặc xác thực lại thay vì rút TTL của cả hệ thống.
:::

## Bài tập

### Bài 1: Viết hàm kiểm JWT HS256

Đề (diễn giải): tự ký và kiểm JWT HS256 không dùng thư viện JWT; từ chối token sửa payload, `alg: none`, sai `aud`, hết hạn; cho phép lệch đồng hồ nhỏ.

Lời giải: mục 5.2. Điểm quyết định: `split("\\.", -1)` để không mất phần chữ ký rỗng; cố định thuật toán; so chữ ký bằng `MessageDigest.isEqual` **trước** khi tin claim nào. Senior sẽ thêm: parse JSON bằng thư viện thật, kiểm `nbf`, giới hạn độ dài token.

### Bài 2: Refresh token xoay vòng có phát hiện dùng lại

Đề (diễn giải): thiết kế bảng và hàm `rotate`: chỉ lưu hash, xoay vòng mỗi lần dùng, dùng lại thì thu hồi cả chuỗi.

Lời giải: hàm ở mục 6.1. Bảng `refresh_token(token_hash PK, family_id, user_id, used_at, revoked_at, expires_at)` với index trên `family_id`. Đánh dấu đã dùng bằng `UPDATE ... WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL`: một dòng bị ảnh hưởng là hợp lệ; không dòng nào thì tra tiếp để phân biệt "không tồn tại" với "dùng lại" (SQL chưa chạy trên DB thật).

## Câu hỏi phỏng vấn

### Junior

:::interview[Authentication khác authorization thế nào?]{level=junior}
Authentication xác minh bạn là ai; authorization quyết định bạn được làm gì. Thiếu hoặc sai credential trả 401 kèm `WWW-Authenticate`; đã xác thực nhưng không đủ quyền trả 403.
:::

:::interview[Basic auth có an toàn không?]{level=junior}
Base64 chỉ là encoding. Qua HTTPS thì không bị đọc trên đường, nhưng mật khẩu gốc đi theo mọi request và không có đăng xuất. Dùng được cho công cụ nội bộ hay service gọi service qua TLS.
:::

:::interview[JWT gồm những phần nào? Payload có bí mật không?]{level=junior}
Header (thuật toán, `kid`), payload (claim `iss`, `sub`, `aud`, `exp`...), signature, đều Base64url. Payload ai cầm token cũng đọc được; chữ ký chỉ chống sửa. Không đặt dữ liệu nhạy cảm vào payload.
:::

### Mid

:::interview[Các cờ nào cần đặt cho cookie phiên và vì sao?]{level=mid}
`HttpOnly` để script không đọc được, `Secure` để chỉ đi qua HTTPS, `SameSite=Lax`/`Strict` để giảm CSRF, tiền tố `__Host-` để subdomain không ghi đè. Thêm idle và absolute timeout, đổi session id khi đăng nhập để chặn session fixation.
:::

:::interview[Session có thật sự khó scale không?]{level=mid}
Chỉ khi session nằm trong RAM từng instance. Spring Session + Redis cho mọi instance dùng chung; cái giá thật là phụ thuộc Redis.
:::

:::interview[Nên lưu token ở đâu trong SPA?]{level=mid}
Không để trong localStorage vì một lỗi XSS là đủ mang token đi. Tốt nhất là BFF: token ở server, trình duyệt chỉ có cookie `HttpOnly`. Không có BFF thì access token trong bộ nhớ, refresh token trong cookie `HttpOnly` giới hạn path tới endpoint refresh.
:::

:::interview[Refresh token xoay vòng và phát hiện dùng lại hoạt động thế nào?]{level=mid}
Mỗi lần refresh, token cũ bị đánh dấu đã dùng và cấp token mới cùng family. Token đã dùng xuất hiện lại nghĩa là có hai bên giữ nó, nên thu hồi cả family. Cần khoảng ân hạn ngắn cho client mất response.
:::

### Senior

:::interview[Làm sao thu hồi một JWT trước khi hết hạn?]{level=senior}
Phải thêm trạng thái: TTL ngắn cộng thu hồi refresh token; denylist `jti` trong Redis; `token_version` theo user; hoặc claim `sid` trỏ tới phiên ở server. Thường TTL ngắn cho đa số API và kiểm trạng thái cho API nhạy cảm.
:::

:::interview[Algorithm confusion trong JWT là gì và chặn thế nào?]{level=senior}
Service dùng RS256 có public key công khai; kẻ tấn công đổi header thành HS256 và ký HMAC bằng public key làm secret; thư viện verify chung chung sẽ chấp nhận. Chặn bằng cách cố định thuật toán và loại khoá ở server (ví dụ `NimbusJwtDecoder.jwsAlgorithm(...)`), không đọc `alg` từ token, từ chối `none`.
:::

:::interview[Khi nào bạn chọn session, khi nào chọn JWT?]{level=senior}
Web một khối hoặc vài service cùng tin một store: session + Redis, thu hồi tức thì, ít bẫy. Nhiều service của nhiều team, nhiều loại client, có auth server: access JWT ngắn hạn ký bất đối xứng, kiểm qua JWKS, kèm refresh token có trạng thái.
:::

:::interview[Thiết kế "đăng xuất mọi thiết bị" trong hệ thống dùng JWT]{level=senior}
Thu hồi mọi refresh token family của user và tăng `token_version`; access token mang claim `ver`, service cache version vài chục giây và từ chối token cũ hơn. Độ trễ thu hồi bằng thời gian cache chứ không bằng TTL.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| authentication | /ɔːˌθen.tɪˈkeɪ.ʃən/ | xác thực | "Authentication answers who is calling." |
| authorization | /ˌɔː.θər.əˈzeɪ.ʃən/ | phân quyền | "Authorization decides what that caller may do." |
| bearer token | /ˈber.ər ˈtoʊ.kən/ | token ai cầm cũng dùng được | "A bearer token works for whoever holds it, so keep it short-lived." |
| session fixation | /ˈseʃ.ən fɪkˈseɪ.ʃən/ | gài sẵn session id | "We rotate the session ID on login to prevent session fixation." |
| claim | /kleɪm/ | trường thông tin trong token | "We always validate the audience claim." |
| audience | /ˈɔː.di.əns/ | service mà token dành cho | "A token issued for another audience must be rejected." |
| reuse detection | /ˌriːˈjuːs dɪˈtek.ʃən/ | phát hiện dùng lại | "On reuse detection we revoke the whole token family." |
| revocation | /ˌrev.əˈkeɪ.ʃən/ | thu hồi | "JWTs trade instant revocation for stateless verification." |
| backend for frontend | /ˈbæk.end fɔːr ˈfrʌnt.end/ | backend riêng cho frontend | "With a backend-for-frontend, tokens never reach the browser." |
| resource server | /ˈriː.sɔːrs ˈsɝː.vər/ | service nhận và kiểm token | "Each service acts as a resource server and validates JWTs locally." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
