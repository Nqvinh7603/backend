---
title: "Thiết kế authentication và authorization cho hệ thống microservices thế nào?"
level: senior
access: pro
order: 270
subtopic: communication
tags: [microservices, oauth2, jwt, authorization, zero-trust]
posts: [spring-security-rest-jwt-resource-server, microservices-ranh-gioi-service]
related: [api-gateway-spring-cloud-gateway, resource-server-jwt-validation-checklist, mtls-service-to-service-authentication, idor-object-level-authorization]
quiz:
  question: "Gateway đã verify JWT. Service `invoice` trong mạng nội bộ nhận request kèm JWT đó, hỏi hoá đơn số 42. Service nên làm gì?"
  options:
    - "Tin luôn, vì request trong mạng nội bộ đã đi qua gateway"
    - "Chỉ đọc `userId` trong token, bỏ kiểm chữ ký để đỡ tốn CPU"
    - "Tự verify chữ ký qua JWKS, `iss`, `aud` và kiểm quyền trên hoá đơn 42"
    - "Gọi IdP cho mỗi request vì service không tự verify JWT được"
  answer: 2
  why: "Không tin mạng nội bộ: mỗi service tự verify JWT bằng khoá công khai từ JWKS, không cần gọi IdP. Quyền trên một hoá đơn cụ thể chỉ service sở hữu dữ liệu đó mới kiểm được."
---

## Trả lời ngắn

**Xác thực tập trung, phân quyền phân tán**: một **IdP** đăng nhập theo **OIDC** và phát **JWT ngắn hạn**, gateway chặn sớm, nhưng **mỗi service vẫn tự verify JWT**. Quyền **theo dữ liệu** chỉ **service sở hữu dữ liệu** mới kiểm được.

```mermaid
sequenceDiagram
  Client->>IdP: Đăng nhập OIDC
  IdP-->>Client: Access token JWT ngắn hạn
  Client->>Gateway: Request kèm JWT
  Gateway->>Service: Token hợp lệ, chuyển tiếp
  Service->>Service: Verify JWT, kiểm quyền dữ liệu
```

**3 ý phải nói:**

1. **IdP** (Keycloak, Auth0, Cognito) đăng nhập theo **OIDC**, phát **JWT ngắn hạn**; gateway chặn sớm request không có token hợp lệ.
2. **Mỗi service tự verify JWT** (chữ ký qua JWKS, `iss`, `aud`) vì không tin mạng nội bộ; quyền **trên đối tượng** kiểm ở service sở hữu dữ liệu.
3. Service gọi service bằng **danh tính của chính nó**: client credentials, **token exchange** hoặc **mTLS**.

## 1. Ai làm việc gì?

| Thành phần | Trách nhiệm |
|---|---|
| IdP | Đăng nhập, MFA, phát và xoay khoá ký token, công bố JWKS |
| Gateway | Kiểm token có hợp lệ không, rate limit, chặn route không công khai |
| Từng service | Verify lại token, kiểm scope và **quyền trên đối tượng** |
| Service mesh / mTLS | Xác thực **service với service**, mã hoá traffic nội bộ |

## 2. Vì sao service không tin luôn gateway?

- Kẻ tấn công đã vào được mạng nội bộ (pod bị chiếm) có thể **gọi thẳng service**, bỏ qua gateway.
- Header kiểu `X-User-Id` do gateway gắn thì **ai trong mạng cũng giả được**.
- Verify JWT bằng public key đã cache **không tốn I/O**, gần như miễn phí.

```yaml
# application.yaml của từng service
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://id.shop.vn/realms/shop
  audiences: orders-api        # token phát cho service khác bị từ chối
```

## 3. Service A gọi service B mang token nào?

- **Chuyển tiếp token người dùng**: đơn giản, B biết ai đang thao tác; nhưng token phải có `aud` chứa cả B, và token sống càng lâu càng nguy hiểm khi lộ.
- **Token exchange** (RFC 8693): A đổi token người dùng lấy token mới **dành riêng cho B**, phạm vi hẹp hơn.
- **Client credentials**: job nền, sự kiện không có người dùng; A dùng danh tính của mình.
- **mTLS** xác thực chính service ở tầng kết nối và mã hoá traffic, thường do service mesh cấp cert; nó bổ sung chứ không thay token người dùng. So sánh mTLS, API key và JWT ở câu [Service gọi service xác thực nhau thế nào](/interview/security/mtls-service-to-service-authentication/).

## 4. Phân quyền chi tiết đặt ở đâu?

- Scope/role: `@PreAuthorize("hasAuthority('SCOPE_orders.read')")` ngay ở service.
- Quyền trên đối tượng: query kèm chủ sở hữu (`WHERE id = ? AND customer_id = ?`), chống **IDOR**.
- Luật phức tạp dùng chung nhiều service: policy engine (OPA, OpenFGA) đặt cạnh service, **đừng** gọi một "auth-service" tự viết trên mọi request.

## Câu hỏi nối tiếp

- **Thu hồi quyền ngay lập tức?** Access token ngắn (5–15 phút) cộng denylist `jti` cho trường hợp khẩn cấp; xem câu thu hồi JWT.
- **Nhét hết permission vào token?** Token phình to, quyền đổi phải chờ hết hạn; chỉ để role/scope thô, chi tiết tra tại service.
- **Bẫy:** "Gateway kiểm token rồi, service bên trong khỏi kiểm." Đó là mô hình "vỏ cứng ruột mềm": một pod bị chiếm là cả hệ thống mở cửa.

::::deep[Gọi service khác bằng client credentials trong Spring Boot 4]
```java
@Bean
RestClient inventoryClient(RestClient.Builder builder, OAuth2AuthorizedClientManager manager) {
    var oauth = new OAuth2ClientHttpRequestInterceptor(manager);   // tự lấy và làm mới token
    return builder.baseUrl("http://inventory").requestInterceptor(oauth).build();
}

// application.yaml
// spring.security.oauth2.client.registration.inventory:
//   provider: shop-idp
//   client-id: orders-service
//   client-secret: ${INVENTORY_CLIENT_SECRET}
//   authorization-grant-type: client_credentials
//   scope: inventory.reserve
```

Mỗi request chỉ định registration bằng `.attributes(clientRegistrationId("inventory"))`. Token được cache tới gần hết hạn, nên IdP không bị gọi trên mọi request. Bên B kiểm `aud`/scope `inventory.reserve` như mọi client khác.
::::
