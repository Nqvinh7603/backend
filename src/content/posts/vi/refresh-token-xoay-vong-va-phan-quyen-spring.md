---
title: "Refresh token xoay vòng và phân quyền theo permission trong Spring Security"
description: "Spring Boot 4: refresh token opaque lưu hash, xoay vòng có phát hiện dùng lại, cookie HttpOnly, logout, dọn token hết hạn; phân quyền bằng role, authority, permission, AuthorizationManager tự viết và @PreAuthorize."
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

- Refresh token là chuỗi ngẫu nhiên 256 bit, **không phải JWT**, và DB chỉ lưu SHA-256 của nó.
- Mỗi lần refresh: thu hồi token cũ, phát token mới cùng `family`. Token đã thu hồi bị dùng lại → thu hồi **cả family**.
- Khoá dòng (`PESSIMISTIC_WRITE`) để hai request refresh song song không cùng thành công; `noRollbackFor` để việc thu hồi vẫn commit khi trả 401.
- Cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`: JS không đọc được, chỉ gửi tới refresh/logout.
- Role là authority có tiền tố `ROLE_`; permission là (method, path) trong DB, kiểm bằng `AuthorizationManager` tự viết.

**Đọc tiếp nếu:** bạn sắp cài refresh token cho API Spring Boot.
:::

::::sheet
### Refresh token trong database
Refresh token phải **thu hồi được**, nên nó là bản ghi trong DB: chuỗi ngẫu nhiên 256 bit, **không phải JWT**. DB chỉ lưu SHA-256, gắn `familyId` theo lần đăng nhập.

| Cột | Để làm gì |
| --- | --- |
| `tokenHash` | Lộ DB không lộ token |
| `familyId` | Gom token cùng một lần đăng nhập |
| `revokedAt`, `expiresAt` | Thu hồi, hết hạn |

### Xoay vòng và phát hiện dùng lại
Mỗi lần refresh: thu hồi token cũ, phát token mới cùng family. Token **đã thu hồi** xuất hiện lại nghĩa là bị sao chép, nên thu hồi **cả family**.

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

### Ba chi tiết quyết định đúng sai
Code xoay vòng ngắn, nhưng thiếu một trong ba chi tiết này là hỏng âm thầm.

- **`PESSIMISTIC_WRITE`**: hai tab refresh không cùng thành công
- **`noRollbackFor`**: trả 401 mà việc thu hồi vẫn commit
- `Clock` inject: test dời thời gian, không `sleep`

### Cookie và logout
Refresh token đi trong cookie có `Path` hẹp, access token đi trong body. Logout thu hồi family của thiết bị và xoá cookie bằng `Max-Age=0`.

```text
Set-Cookie: refresh_token=...; HttpOnly; Secure;
  SameSite=Strict; Path=/api/v1/auth
```

### Role, authority và permission
Spring chỉ có **`GrantedAuthority`** (một chuỗi). Role là authority có tiền tố `ROLE_`; permission trong lab là (method, path) lưu DB, kiểm bằng `AuthorizationManager` tự viết.

```mermaid
flowchart TD
  T["Role trong token"] --> M["AuthorizationManager"]
  M -->|"một câu JOIN"| P["permission_role"]
  P --> R{"Khớp method + path?"}
  R -->|"có"| C["@PreAuthorize, rồi service"]
  R -->|"không"| F["403"]
```

### Hai lớp kiểm quyền
Quyền URL hỏi "role này gọi endpoint này được không"; **`@PreAuthorize`** và service lo luật URL không diễn đạt được, như "không tự xoá mình".

| Ai gọi `DELETE /users/{id}` | Kết quả |
| --- | --- |
| HR có permission, không ADMIN | 403 |
| ADMIN | 204 |
| ADMIN xoá chính mình | 400 |

### Ghi nhớ
- Refresh token: ngẫu nhiên, lưu hash, xoay mỗi lần dùng.
- Dùng lại token đã thu hồi → thu hồi cả family.
- `hasRole('ADMIN')` kiểm authority `ROLE_ADMIN`.
- Test tích hợp đủ 200, 403 và 401.
### Điểm phỏng vấn
- Vì sao SHA-256 mà không BCrypt? → Token đã ngẫu nhiên 256 bit, cần tra nhanh.
- Dễ sai gì khi cài xoay vòng? → Thiếu khoá dòng, rollback mất việc thu hồi.
- Permission tra DB mỗi request, production đổi gì? → Cache permission theo role.
### Lỗi thường gặp
- `@ExceptionHandler(Exception.class)` biến 403 của `@PreAuthorize` thành 500.
- Đọc role sau khi transaction đóng: `LazyInitializationException`.
- Mạng chập chờn gửi lại token cũ, người dùng thật bị đá ra.
::::

## 1. Vấn đề

Bản đầu lưu refresh token là JWT 30 ngày trong `localStorage`, không lưu DB: đăng xuất chỉ là xoá ở client. Một lần XSS lấy được token, kẻ tấn công làm mới token suốt 30 ngày mà không ai thu hồi được.

## 2. Ý chính

Refresh token như **vé gửi xe có số seri**: mỗi lần lấy xe ra đổi vé mới. Ai cầm vé cũ quay lại nghĩa là vé đã bị sao chép, nên bãi khoá luôn cả chuỗi vé.

| Lựa chọn | Lý do |
| --- | --- |
| **Opaque** (chuỗi ngẫu nhiên 256 bit), không JWT | chỉ server đọc; không có cám dỗ "kiểm chữ ký là đủ, khỏi tra DB" |
| Lưu **SHA-256**, không BCrypt | token đã ngẫu nhiên, không đoán được; tra nhanh bằng index `unique` |
| **`familyId`** theo lần đăng nhập | đăng xuất một thiết bị là thu hồi một family |
| Cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` | JS không đọc được; chỉ gửi tới refresh và logout |

Logout thu hồi family và đặt cookie `Max-Age=0`. Access token đã phát vẫn sống hết 15 phút sau logout; muốn cắt ngay thì cần danh sách chặn theo `jti`.

### 2.1 Phân quyền theo permission

Spring chỉ có `GrantedAuthority` (một chuỗi). **Role** là authority có tiền tố `ROLE_`. **Permission** ở đây là cặp (method, path pattern) trong DB gắn vào role, nên đổi quyền không cần deploy.

| Chỗ đặt quy tắc | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `AuthorizationManager` theo (method, path) | quyền thô theo endpoint, đổi lúc runtime | luật phụ thuộc dữ liệu ("chỉ chủ đơn") |
| `@PreAuthorize` | gần nghiệp vụ, đọc được tham số (`#id`) | quyền thay đổi thường xuyên |
| Cache role → permission (Caffeine, Redis) | tải cao; xoá cache khi sửa quyền | nhét permission vào JWT: quyền cũ sống tới khi hết hạn |

## 3. Trong Java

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

Đọc role sau khi transaction đóng là `LazyInitializationException`; đừng chữa bằng open-in-view hay `EAGER`.

::::deep[AuthorizationManager, many-to-many và job dọn token]
- `AuthorizationManager#authorize` (Spring Security 7; `check` đã bị gỡ) nạp permission của các role trong token bằng **một** câu JOIN: `select distinct p from Role r join r.permissions p where r.name in :roleNames`, rồi so với request bằng `PathPatternParser` (`/api/v1/users/{id}` khớp `/api/v1/users/42`). Gắn vào chain bằng `.requestMatchers("/api/v1/**").access(permissionCheck)`.
- **Many-to-many Role–Permission**: dùng `Set`, không `List` (bag làm Hibernate xoá hết dòng join rồi insert lại); không `CascadeType.REMOVE` (xoá role không được xoá permission dùng chung). `PUT /roles/{id}` thay toàn bộ danh sách, không cộng dồn.
- **Grace period** vài giây trả lại đúng token kế tiếp giảm việc người dùng thật bị đá ra khi response refresh bị mất; đổi lại kẻ trộm nhanh tay cũng lọt. SPA chỉ cho một request refresh chạy cùng lúc.
- **Dọn token hết hạn**: `@Scheduled` hằng đêm một câu `DELETE ... WHERE expires_at < :now`; nhiều instance thì ShedLock; bảng lớn thì xoá theo lô.
- **Frontend khác site** (khác eTLD+1) thì `SameSite=Strict` không gửi cookie; cần `None` + CSRF token hoặc kiểm `Origin`.
::::

## 4. Làm việc với AI

**Giao cho AI:** entity và repository refresh token, endpoint refresh/logout, test tích hợp đủ các ca dùng lại và song song.

**Tự kiểm:**

- [ ] Refresh token là chuỗi ngẫu nhiên, DB lưu hash, không lưu nguyên token.
- [ ] `findByTokenHash` có `@Lock(PESSIMISTIC_WRITE)`; `rotate` có `noRollbackFor`.
- [ ] Token đã thu hồi bị dùng lại thì thu hồi cả family.
- [ ] Cookie `HttpOnly`, `Secure`, `SameSite`, `Path` hẹp; lỗi refresh xoá cookie.
- [ ] Có handler `AccessDeniedException` riêng để 403 không thành 500.

## 5. Bài tập

### Bài 1: Duyệt `rotate` "đã phát hiện dùng lại"

AI viết `rotate` với `@Transactional` trơn, `findByTokenHash` không khoá, và ghi "token cũ dùng lại thì thu hồi cả family". Test thủ công: dùng lại token cũ được 401 đúng, nhưng lần sau token mới **vẫn** dùng được. Thêm nữa, hai tab cùng refresh đều nhận token mới. Vì sao? Nêu test.

::::deep[Lời giải Bài 1]
- **Thu hồi không commit:** `InvalidRefreshTokenException` là `RuntimeException`; `@Transactional` rollback luôn `UPDATE` thu hồi family. Sửa: `noRollbackFor = InvalidRefreshTokenException.class`.
- **Hai tab cùng thắng:** không khoá dòng nên cả hai đọc token chưa thu hồi. Sửa: `@Lock(PESSIMISTIC_WRITE)`; request sau chờ rồi thấy token đã thu hồi.
- **Test:** (1) refresh R1 → R2; refresh R1 lần nữa → 401; refresh R2 → 401. (2) hai thread cùng refresh R1 qua `CountDownLatch` trên DB thật: đúng một thành công.
::::

### Bài 2: Đọc sự cố đăng xuất hàng loạt

Sau khi bật xoay vòng, 3% người dùng mobile bị đăng xuất mỗi ngày, nhiều nhất ở vùng sóng yếu. Log có `Refresh token reuse detected` cho chính các user đó, hai request cách nhau 1–2 giây từ cùng một IP. Chẩn đoán và đề xuất.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** client gửi refresh, server xoay xong nhưng response bị mất; client retry với token cũ, server coi là dùng lại và thu hồi cả family. Không phải tấn công: cùng IP, cách 1–2 giây.
- **Đề xuất:** grace period vài giây: token vừa bị thu hồi do xoay vòng mà dùng lại trong cửa sổ đó thì trả lại đúng token kế tiếp (lưu `replaced_by`), không thu hồi family. Client chỉ cho một request refresh cùng lúc.
- **Đánh đổi:** kẻ trộm dùng token trong vài giây đó cũng lọt; hệ tài chính có thể giữ chặt và chấp nhận đăng xuất.
::::

## Tóm tắt

- Refresh token là chuỗi ngẫu nhiên, DB lưu SHA-256, gắn family theo lần đăng nhập.
- Xoay mỗi lần refresh; token cũ dùng lại thì thu hồi cả family.
- Khoá dòng khi xoay; `noRollbackFor` để thu hồi vẫn commit.
- Cookie `HttpOnly; Secure; SameSite=Strict` với `Path` hẹp.
- Role có tiền tố `ROLE_`; permission (method, path) trong DB, đổi không cần deploy.

Đọc thêm: [Phân quyền RBAC, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2).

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
