---
title: "Resource server phải kiểm gì khi verify JWT, và khi nào tự phát HS256 là đủ, khi nào cần IdP?"
level: senior
access: pro
order: 440
subtopic: spring-security-oauth
tags: [jwt, resource-server, spring-security, idp]
posts: [spring-security-rest-jwt-resource-server, xac-thuc-session-cookie-va-jwt]
related: [spring-security-filter-chain-jwt-filter, jwt-revocation-logout-all-devices, oauth2-vs-oidc-authorization-code-pkce]
---

## Trả lời ngắn

Tối thiểu phải kiểm: **chữ ký với thuật toán và khoá cố định phía server** (không tin `alg` trong header), **`exp`/`nbf`** với clock skew nhỏ (≤ 60 giây), **`iss`** đúng issuer, **`aud`** chứa đúng API của mình, và khoá đủ dài. **HS256 tự phát** đủ cho một API phục vụ frontend của chính mình; **nhiều service, SSO, MFA hay bên thứ ba** thì dùng **IdP** với khoá bất đối xứng công bố qua JWKS.

## 1. Checklist production gồm gì?

- **Thuật toán cố định**: chặn `alg: none` và **algorithm confusion**: kẻ tấn công đổi RS256 sang HS256 rồi ký bằng chính public key (ai cũng có) làm HMAC secret; thư viện "verify theo header" sẽ chấp nhận.
- **Khoá**: chỉ lấy từ JWKS của issuer tin cậy, chọn theo `kid`, cache và refresh khi gặp `kid` lạ; HS256 cần secret ≥ 256 bit.
- **Claims**: `exp`, `nbf`, `iss`, `aud`; tuỳ trường hợp `typ` (`at+jwt`) để không nhận ID token làm access token.
- **Test tự động** cho từng loại token hỏng: hết hạn, sai `aud`, sai chữ ký, `alg: none`.

## 2. Cấu hình trong Spring Security?

```java
@Bean
JwtDecoder jwtDecoder() {
    NimbusJwtDecoder d = NimbusJwtDecoder.withIssuerLocation(issuer)
        .jwsAlgorithm(SignatureAlgorithm.RS256).build();
    d.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
        JwtValidators.createDefaultWithIssuer(issuer),
        new JwtClaimValidator<List<String>>("aud", a -> a != null && a.contains("orders-api"))));
    return d;
}
```

## 3. Claim nào thành authority?

- Mặc định `JwtGrantedAuthoritiesConverter` đọc `scope`/`scp`, tách theo dấu cách, thêm `SCOPE_` → `hasAuthority('SCOPE_orders.read')`.
- Muốn `hasRole` với claim `roles`: `setAuthoritiesClaimName("roles")`, `setAuthorityPrefix("ROLE_")`.
- **Đừng nhét role vào `scope`**: scope là quyền user uỷ cho client.
- **Khi phát token**, đừng đổ nguyên `getAuthorities()` vào claim: từ Spring Security 7 danh sách này còn chứa authority yếu tố MFA như `FACTOR_PASSWORD`. Chọn lọc đúng hợp đồng token, có test khẳng định nội dung claim.

## 4. HS256 tự phát hay IdP?

| Tiêu chí | HS256 tự phát | IdP + JWKS |
|---|---|---|
| Ai ký được | Mọi bên verify | Chỉ IdP giữ private key |
| Lộ secret ở một service | Lộ cả hệ | Không ảnh hưởng |
| Xoay khoá | Deploy lại | Theo `kid`, không deploy |
| MFA, SSO | Tự làm | Có sẵn (Keycloak, Auth0, Cognito) |
| Chi phí | Thấp | Thêm một hệ phải vận hành |

## Tóm tắt

- Thuật toán và khoá cố định phía server; không tin `alg` header.
- Kiểm `exp`, `nbf`, `iss`, `aud`.
- Scope ≠ role; chọn lọc claim khi phát token.
- Một API + frontend riêng: HS256 đủ; nhiều service/SSO: IdP.

## Câu hỏi nối tiếp

- **IdP sập thì resource server sao?** Verify offline bằng JWKS đã cache, vẫn chạy; chỉ đăng nhập bị ảnh hưởng.
- **Claim hay bị bỏ qua nhất?** `aud`: thiếu nó thì token phát cho service A dùng được ở service B.
- **Opaque token thì sao?** `opaqueToken()` + introspection, cache kết quả vài chục giây.
- **Bẫy:** "Decode được và chưa hết hạn là token hợp lệ." Decode không phải verify.
