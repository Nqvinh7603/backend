---
status: hidden
title: "Thiết kế authentication và authorization cho hệ thống microservices thế nào?"
level: senior
access: pro
order: 290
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

IdP (máy chủ đăng nhập) phát JWT ngắn hạn, gateway chặn sớm request không hợp lệ. Mỗi service vẫn tự verify JWT và kiểm quyền trên dữ liệu của mình.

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

## 1. Luồng JWT từ IdP qua gateway tới service

Người dùng đăng nhập ở IdP như Keycloak hay Auth0, làm MFA ở đó và cầm về một JWT ngắn hạn. IdP công bố khoá công khai ở địa chỉ JWKS để service kiểm chữ ký.

Gateway loại token sai hoặc hết hạn, kèm rate limit. Service `invoice` verify lại, rồi kiểm điều gateway không biết: hoá đơn 42 có của người này không.

## 2. Vì sao mỗi service phải tự verify JWT

Kẻ tấn công đã ở trong mạng thì khỏi cần qua gateway. Nếu `invoice` tin header `X-User-Id`, hắn chỉ việc tự ghi. Còn JWT thì hắn không ký được.

```yaml
spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://id.shop.vn/realms/shop
  audiences: orders-api        # token phát cho service khác bị từ chối
```

Cấu hình này khiến service kiểm chữ ký, hạn dùng, `iss` và `aud`. Khoá công khai được cache, khỏi gọi IdP mỗi request. Mỗi service khai `audiences` riêng.

## 3. Truyền token giữa các service

Khi `orders` cần gọi `invoice`, đơn giản nhất là chuyển tiếp token của người dùng, với điều kiện `aud` có cả `invoice`. Token đó dùng được nhiều nơi nên lộ ra thì hại rộng.

Chặt hơn là token exchange: `orders` đổi lấy token mới chỉ dành cho `invoice`, quyền hẹp hơn. Job nền không có người dùng thì dùng client credentials, mang danh tính của service.

## Câu hỏi nối tiếp

- **Kiểm chủ của hoá đơn 42 thế nào?** Đưa chủ sở hữu vào query, `WHERE id = ? AND customer_id = ?`. Quên chỗ này là lỗi IDOR.
- **Nhét hết quyền vào token được không?** Token sẽ phình to, đổi quyền phải đợi hết hạn. Chỉ để role và scope thô.
- **Bẫy:** Gateway kiểm rồi nên service bỏ qua, thế là một pod bị chiếm đọc được dữ liệu mọi khách.
