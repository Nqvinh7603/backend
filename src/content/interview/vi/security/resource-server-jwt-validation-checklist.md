---
title: "Resource server phải kiểm gì khi verify JWT, và khi nào tự phát HS256 là đủ, khi nào cần IdP?"
level: senior
access: pro
order: 180
tags: [jwt, resource-server, spring-security, idp]
posts: [spring-security-rest-jwt-resource-server, xac-thuc-session-cookie-va-jwt]
related: [spring-security-filter-chain-jwt-filter, jwt-revocation-logout-all-devices, oauth2-vs-oidc-authorization-code-pkce]
---

## Trả lời ngắn

Tối thiểu: chữ ký với thuật toán và khoá cố định phía server (không tin `alg` trong header), `exp`/`nbf` với clock skew nhỏ (≤ 60 giây), `iss` đúng issuer, `aud` chứa đúng API của mình, và độ dài khoá đủ. HS256 tự phát đủ cho một API phục vụ frontend của chính mình; nhiều service, SSO, MFA hay bên thứ ba thì dùng IdP với khoá bất đối xứng công bố qua JWKS.

## Giải thích sâu

### Checklist production

- **Thuật toán cố định**: chặn `alg: none` và algorithm confusion — kẻ tấn công đổi RS256 sang HS256 rồi ký bằng chính public key (ai cũng có) làm HMAC secret; thư viện "verify theo header" sẽ chấp nhận.
- **Khoá**: chỉ lấy từ JWKS của issuer tin cậy, chọn theo `kid`, cache và refresh khi gặp `kid` lạ; HS256 cần secret ≥ 256 bit.
- **Claims**: `exp`, `nbf`, `iss`, `aud`; tuỳ trường hợp `typ` (`at+jwt`) để không nhận ID token làm access token.
- **Test tự động** cho từng loại token hỏng: hết hạn, sai `aud`, sai chữ ký, `alg: none`.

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

### Claim nào thành authority?

Mặc định `JwtGrantedAuthoritiesConverter` đọc `scope`/`scp`, tách theo dấu cách, thêm tiền tố `SCOPE_` → `hasAuthority('SCOPE_orders.read')`. Muốn `hasRole` với claim `roles`: đặt `setAuthoritiesClaimName("roles")`, `setAuthorityPrefix("ROLE_")`. Đừng nhét role vào `scope` — scope là quyền user uỷ cho client.

Khi phát token, đừng đổ nguyên `getAuthorities()` vào claim: từ Spring Security 7 danh sách này còn chứa authority yếu tố MFA như `FACTOR_PASSWORD`, làm claim sai nghĩa và phình token. Chọn lọc đúng hợp đồng token và có test khẳng định nội dung claim.

### HS256 tự phát hay IdP?

Với HS256, mọi bên verify cũng ký được: lộ secret ở một service là lộ cả hệ. IdP (Keycloak, Auth0, Cognito) giữ private key, xoay khoá theo `kid` không cần deploy, có sẵn MFA, SSO — đổi lại thêm một hệ thống phải vận hành.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "IdP sập thì resource server sao?" → verify offline bằng JWKS đã cache, vẫn chạy; chỉ đăng nhập mới bị ảnh hưởng.
- Ý ghi điểm: nêu `aud` — rất nhiều hệ bỏ qua, khiến token phát cho service A dùng được ở service B.
- Nhắc trường hợp opaque token: dùng `opaqueToken()` + introspection, cache kết quả vài chục giây.
- **Hiểu lầm thường gặp:** "Decode được và chưa hết hạn là token hợp lệ" — decode không phải verify.
