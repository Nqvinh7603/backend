---
title: "Refresh token xoay vòng và phân quyền theo permission trong Spring Security"
description: "Kẻ trộm cầm refresh token của An và dùng được suốt 30 ngày mà không ai biết. Cách cất, xoay và thu hồi refresh token trong Spring Boot 4, rồi chuyện phân quyền: vì sao HR có quyền xoá user mà vẫn nhận 403."
date: 2026-11-18
area: security
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [refresh-token, token-rotation, spring-security, authorization-manager, preauthorize, rbac]
---

> Cụm bài **Spring Security cho REST API**: [1. JWT với resource server](/posts/spring-security-rest-jwt-resource-server) · **2. Refresh token và phân quyền**

:::summary
Refresh token nên là một chuỗi ngẫu nhiên, database chỉ giữ hash của nó, và mỗi lần dùng thì đổi cái mới. Cái đã đổi rồi mà còn quay lại nghĩa là có người chép trộm, khi đó thu hồi cả chuỗi. Phần quyền thì để luật hay đổi trong database theo method và đường dẫn, còn luật gắn với nghiệp vụ để ở `@PreAuthorize` hoặc service.
:::

::::sheet
### Lưu refresh token trong database
Refresh token phải thu hồi được, nên nó là chuỗi ngẫu nhiên 256 bit lưu trong database, không dùng JWT. Bảng chỉ lưu hash SHA-256 và `familyId`.

| Cột | Để làm gì |
| --- | --- |
| `tokenHash` | Lộ database cũng không lộ token |
| `familyId` | Gom các token cùng một lần đăng nhập |
| `revokedAt`, `expiresAt` | Thời điểm thu hồi và hết hạn |

### Xoay vòng refresh token và phát hiện dùng lại
Mỗi lần refresh, server thu hồi token cũ và phát token mới cùng **family**. Token đã thu hồi mà xuất hiện lại là dấu hiệu bị sao chép, nên thu hồi cả family.

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant A as Kẻ trộm
  participant API
  U->>API: refresh với R1
  API-->>U: R2, R1 bị thu hồi
  A->>API: refresh với R1 đánh cắp
  API-->>A: 401, thu hồi cả family
```

### Khoá dòng, noRollbackFor và Clock khi xoay token
Thiếu một trong hai chi tiết đầu, code vẫn chạy nhưng xử lý sai.

- `PESSIMISTIC_WRITE` khoá dòng để hai tab không cùng refresh được
- `noRollbackFor` giữ lại việc thu hồi family khi trả 401
- Inject `Clock` để test đổi thời gian mà không cần `sleep`

### Cookie HttpOnly cho refresh token và logout
Refresh token đi trong cookie có `Path` hẹp, access token trả trong body. Logout thu hồi family của thiết bị và xoá cookie bằng `Max-Age=0`.

```text
Set-Cookie: refresh_token=...; HttpOnly; Secure;
  SameSite=Strict; Path=/api/v1/auth
```

### Role, authority và permission trong Spring Security
Spring Security chỉ kiểm tra chuỗi **`GrantedAuthority`**. Role là authority có tiền tố `ROLE_`. Permission trong lab là method và đường dẫn lưu trong database, do `AuthorizationManager` tự viết kiểm tra.

```mermaid
flowchart TD
  T["Role trong token"] --> M["AuthorizationManager"]
  M -->|"một câu JOIN"| P["permission_role"]
  P --> R{"Khớp method + path?"}
  R -->|"có"| C["@PreAuthorize, rồi service"]
  R -->|"không"| F["403"]
```

### Phân quyền theo URL và theo @PreAuthorize
Lớp URL kiểm tra role có được gọi endpoint không. **`@PreAuthorize`** và service giữ luật mà URL không diễn đạt được, như không được tự xoá mình.

| Ai gọi `DELETE /users/{id}` | Kết quả |
| --- | --- |
| HR có permission, không phải ADMIN | 403 |
| ADMIN | 204 |
| ADMIN xoá chính mình | 400 |

### Ghi nhớ
- Refresh token là chuỗi ngẫu nhiên, lưu dạng hash và đổi mỗi lần dùng.
- Token đã thu hồi bị dùng lại thì thu hồi cả family.
- `hasRole('ADMIN')` kiểm tra authority `ROLE_ADMIN`.
- Test tích hợp cần có đủ 200, 403 và 401.
### Điểm phỏng vấn
- Vì sao dùng SHA-256 thay vì BCrypt? → Token ngẫu nhiên 256 bit không đoán được, và cần tra nhanh.
- Cài xoay vòng dễ sai ở đâu? → Thiếu khoá dòng, hoặc rollback làm mất việc thu hồi.
- Tải cao thì tra permission thế nào? → Cache permission theo role.
### Lỗi thường gặp
- `@ExceptionHandler(Exception.class)` biến 403 của `@PreAuthorize` thành 500.
- Đọc role sau khi transaction đã đóng nên gặp `LazyInitializationException`.
- Mạng yếu làm client gửi lại token cũ, và người dùng thật bị đăng xuất.
::::

Chín giờ sáng, app của An đem refresh token R1 đổi lấy access token mới. Chín rưỡi, một người khác cũng đem R1 ra đổi, vì đã chép được nó qua một lỗi XSS. Nếu R1 là JWT hạn 30 ngày mà server không ghi lại, người đó dùng được cả tháng, dù An có đăng xuất. Nếu server nhớ mỗi token và chỉ cho đổi một lần:

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant A as Kẻ trộm
  participant API
  U->>API: refresh với R1
  API-->>U: R2 (R1 bị thu hồi)
  A->>API: refresh với R1 đã đánh cắp
  API-->>A: 401, thu hồi cả family
  U->>API: refresh với R2
  API-->>U: 401, phải đăng nhập lại
```

R1 đã đổi mà còn xuất hiện tức là có hai người cùng cầm nó. Server không biết ai là An nên huỷ cả chuỗi, An phải đăng nhập lại một lần.

## Lưu hash của refresh token trong database

**Refresh token chỉ cần là chuỗi ngẫu nhiên 256 bit, và database chỉ lưu SHA-256 của nó.**

| Lựa chọn | Lý do |
| --- | --- |
| Chuỗi ngẫu nhiên thay vì JWT | JWT dễ khiến người viết sau chỉ kiểm chữ ký rồi bỏ bước tra database |
| Lưu hash | Lộ database cũng không lộ token |
| SHA-256 thay vì BCrypt | 256 bit ngẫu nhiên không ai đoán nổi, nên dùng hàm nhanh để còn tra bằng index |
| `family_id` cho mỗi lần đăng nhập, mọi token đổi ra sau mang cùng mã | Đăng xuất trên điện thoại không làm máy tính bị đăng xuất theo |

## Xoay refresh token trong một transaction

**Đổi token phải khoá dòng, và việc thu hồi cả family phải được commit dù request trả 401.**

```java
@Transactional(noRollbackFor = InvalidRefreshTokenException.class)   // thu hồi family vẫn commit khi trả 401
public Rotated rotate(String rawToken) {
    Instant now = clock.instant();
    RefreshToken current = tokens.findByTokenHash(sha256(rawToken))   // @Lock(PESSIMISTIC_WRITE): FOR UPDATE
            .orElseThrow(() -> new InvalidRefreshTokenException("unknown refresh token"));
    if (current.isRevoked()) {                                        // dùng lại token cũ: bị đánh cắp
        tokens.revokeFamily(current.getFamilyId(), now);
        throw new InvalidRefreshTokenException("refresh token reuse detected");
    }
    if (!current.getExpiresAt().isAfter(now)) throw new InvalidRefreshTokenException("expired");
    current.revoke(now);
    User user = current.getUser();
    String next = issueInFamily(user, current.getFamilyId());
    var roles = user.getRoles().stream().map(Role::getName).sorted().toList();  // đọc TRONG transaction
    return new Rotated(user.getEmail(), roles, next);                // record thuần, không trả entity
}
```

- `noRollbackFor` và khoá dòng hay bị thiếu nhất. Thiếu chúng, code vẫn chạy và thử tay vẫn thấy ổn, xem Bài 1.
- Role được đọc trong transaction rồi bỏ vào record. Trả thẳng entity `User` thì chỗ ký token gặp `LazyInitializationException`, và đừng chữa bằng open-in-view hay `EAGER`.
- Đặt một job mỗi đêm `DELETE` các token hết hạn.

Khoá dòng có mặt trái: hai tab cùng đổi R1, tab thứ hai chờ xong thì thấy R1 đã bị thu hồi, và An bị đăng xuất oan. Frontend chỉ nên cho một request refresh chạy mỗi lúc. Mạng yếu cũng gây chuyện tương tự, xem bài 2.

## Gửi refresh token qua cookie HttpOnly và xử lý đăng xuất

**Gửi refresh token trong cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` để JavaScript không đọc được.**

| Tình huống | Cách làm |
| --- | --- |
| Request thường | Nhờ `Path`, cookie chỉ đi tới các endpoint dưới `/api/v1/auth`, như refresh và logout |
| Frontend ở hẳn một tên miền khác | `Strict` làm cookie không đi, đổi sang `None` và thêm CSRF token |
| Đăng xuất | Thu hồi cả family, trả cookie với `Max-Age=0` |

Access token đã phát vẫn sống nốt 15 phút của nó. Phần lớn hệ thống chấp nhận được, cần cắt ngay thì thêm danh sách chặn theo `jti`.

## @PreAuthorize trả 403 dù role đã có permission

**Quyền theo URL và `@PreAuthorize` là hai lớp kiểm tra riêng. Request phải qua cả hai.**

Trong lab, role HR được `DELETE /api/v1/users/{id}` theo bảng trong database, mà vẫn nhận 403 vì method bên trong có `@PreAuthorize("hasRole('ADMIN')")`. `hasRole('ADMIN')` đi tìm chuỗi quyền `ROLE_ADMIN`.

| Lớp | Kiểm tra | Để luật nào ở đây |
| --- | --- | --- |
| `AuthorizationManager` tra bảng | Role có được gọi endpoint này không | Luật hay đổi, sửa không phải deploy |
| `@PreAuthorize` hoặc service | Điều URL không diễn đạt được, như admin không được tự xoá mình | Luật nghiệp vụ |

- Tải cao thì cache quyền theo role, xoá cache khi có người sửa. Đừng nhét cả danh sách quyền vào JWT, vì quyền đã gỡ vẫn còn hiệu lực tới lúc token hết hạn.
- App có `@ExceptionHandler(Exception.class)` thì viết thêm handler cho `AccessDeniedException`, nếu không, 403 của `@PreAuthorize` biến thành 500.

## Bài tập

### Bài 1: Tìm lỗi trong hàm rotate phát hiện token dùng lại

AI viết `rotate` với `@Transactional` trơn, `findByTokenHash` không khoá, kèm câu "token cũ dùng lại thì thu hồi cả family". Bạn thử tay: dùng lại token cũ nhận 401 đúng như lời, nhưng sau đó token mới **vẫn** dùng được. Mở hai tab cho refresh cùng lúc thì cả hai đều nhận token mới. Vì sao, và viết test nào để bắt được?

::::deep[Lời giải Bài 1]
`InvalidRefreshTokenException` là `RuntimeException`, nên `@Transactional` rollback, và câu `UPDATE` thu hồi family mất theo. Người gọi nhận 401 nhưng trong database chưa có gì bị thu hồi. Thêm `noRollbackFor = InvalidRefreshTokenException.class`.

Hai tab cùng thắng vì không ai khoá dòng, cả hai đều đọc thấy token chưa thu hồi. Thêm `@Lock(PESSIMISTIC_WRITE)`, request tới sau phải chờ và thấy token đã bị thu hồi.

Test thứ nhất: refresh R1 được R2, refresh R1 lần nữa nhận 401, rồi refresh R2 cũng phải nhận 401. Test thứ hai: hai thread cùng refresh R1 qua `CountDownLatch` trên database thật, đúng một thread thành công.
::::

### Bài 2: Người dùng mobile bị đăng xuất khi mạng yếu

Sau khi bật xoay vòng, mỗi ngày có 3% người dùng mobile bị đăng xuất, nhiều nhất ở vùng sóng yếu. Log có `Refresh token reuse detected` cho chính những người đó, hai request cách nhau 1 tới 2 giây từ cùng một IP. Chuyện gì đang xảy ra, và bạn đề xuất gì?

::::deep[Lời giải Bài 2]
Client gửi refresh, server xoay xong nhưng response mất giữa đường. Client thử lại với token cũ, server coi là dùng lại và thu hồi cả family. Cùng IP, cách nhau 1 tới 2 giây thì khó là kẻ trộm.

Thêm một khoảng ân hạn vài giây: token vừa bị xoay mà quay lại trong khoảng đó thì trả đúng token kế tiếp (lưu ở cột `replaced_by`), chưa thu hồi family. Phía client chỉ cho một request refresh chạy mỗi lúc.

Đổi lại, kẻ trộm dùng token trong vài giây ấy cũng lọt. Hệ thống tài chính có thể chọn giữ chặt và chấp nhận thỉnh thoảng người dùng phải đăng nhập lại.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| refresh token rotation | /rɪˈfreʃ ˈtoʊ.kən roʊˈteɪ.ʃən/ | xoay vòng refresh token | "With rotation, every refresh token can be used exactly once." |
| reuse detection | /riːˈjuːs dɪˈtek.ʃən/ | phát hiện dùng lại | "Reuse detection revokes the whole family when an old token comes back." |
| token family | /ˈtoʊ.kən ˈfæm.əl.i/ | chuỗi token của một phiên | "Each login starts a new token family, one per device." |
| opaque token | /oʊˈpeɪk ˈtoʊ.kən/ | token không mang nội dung | "The refresh token is opaque, so only the server can interpret it." |
| revoke | /rɪˈvoʊk/ | thu hồi | "Logout revokes the family and clears the cookie." |
| row lock | /roʊ lɑːk/ | khoá dòng | "A row lock serializes two parallel refreshes with the same token." |
| method security | /ˈmeθ.əd sɪˈkjʊr.ə.ti/ | phân quyền trên method | "Method security covers rules the URL can't express." |
| owning side | /ˈoʊ.nɪŋ saɪd/ | phía sở hữu quan hệ | "Only the owning side of a many-to-many writes the join table." |
| lazy loading | /ˈleɪ.zi ˈloʊ.dɪŋ/ | nạp trễ | "Lazy loading outside the transaction throws LazyInitializationException." |
| cache eviction | /kæʃ ɪˈvɪk.ʃən/ | xoá cache | "We evict the permission cache whenever a role changes." |
