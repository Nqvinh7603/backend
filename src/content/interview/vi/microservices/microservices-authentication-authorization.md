---
status: hidden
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
  wrong:
    - "Mạng nội bộ không phải ranh giới tin cậy: một service bị chiếm có thể gọi thẳng `invoice` mà không qua gateway."
    - "Không kiểm chữ ký thì ai cũng tự viết được token với `userId` tuỳ ý. Verify bằng public key tốn rất ít CPU."
    - "JWT có chữ ký, service verify tại chỗ bằng public key lấy từ JWKS và cache lại, không cần hỏi IdP mỗi request."
---

## Trả lời ngắn

Một **IdP** (máy chủ đăng nhập) phát **JWT ngắn hạn**, gateway chặn sớm, nhưng **mỗi service vẫn tự verify JWT** và tự kiểm quyền trên dữ liệu của mình.

```mermaid
sequenceDiagram
  Client->>IdP: Đăng nhập OIDC
  IdP-->>Client: Access token JWT ngắn hạn
  Client->>Gateway: Request kèm JWT
  Gateway->>Service: Token hợp lệ, chuyển tiếp
  Service->>Service: Verify JWT, kiểm quyền dữ liệu
```

**3 ý phải nói:**

1. Không tin mạng nội bộ.
2. Service tự verify JWT qua JWKS.
3. Quyền trên đối tượng kiểm ở service.

## 1. Ai làm việc gì?

Giống toà nhà văn phòng: bảo vệ ở cổng kiểm thẻ, nhưng mỗi phòng vẫn tự kiểm thẻ trước khi cho mở tủ hồ sơ.

| Thành phần | Trách nhiệm |
|---|---|
| IdP (Keycloak, Auth0) | đăng nhập, MFA, phát token, công bố khoá công khai (JWKS) |
| Gateway | chặn request không có token hợp lệ, rate limit |
| Từng service | verify lại token, kiểm quyền trên đối tượng |

## 2. Vì sao service không tin luôn gateway?

- Kẻ tấn công chiếm được một pod có thể **gọi thẳng service**, bỏ qua gateway.
- Header `X-User-Id` do gateway gắn thì ai trong mạng cũng giả được.
- Verify bằng khoá công khai đã cache, không cần gọi IdP.

```yaml
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://id.shop.vn/realms/shop
  audiences: orders-api        # token phát cho service khác bị từ chối
```

## 3. Service gọi service mang token nào?

- **Chuyển tiếp token người dùng**: đơn giản, nhưng `aud` phải chứa cả service đích.
- **Token exchange**: đổi lấy token mới chỉ dành cho service đích, phạm vi hẹp hơn.
- **Client credentials**: job nền không có người dùng, service dùng danh tính của chính nó.

## Câu hỏi nối tiếp

- **Hoá đơn số 42 có phải của user này?** Query kèm chủ sở hữu (`WHERE id = ? AND customer_id = ?`) để chống IDOR.
- **Nhét hết quyền vào token?** Token phình to, quyền đổi phải chờ hết hạn; chỉ để role, scope thô.
- **Bẫy:** "Gateway kiểm token rồi, service bên trong khỏi kiểm." Một pod bị chiếm là cả hệ thống mở cửa.
