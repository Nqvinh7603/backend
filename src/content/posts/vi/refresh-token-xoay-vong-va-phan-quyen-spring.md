---
title: "Refresh token xoay vòng và phân quyền theo permission trong Spring Security"
description: "Spring Boot 4: refresh token opaque lưu hash, xoay vòng có phát hiện dùng lại, cookie HttpOnly, logout, dọn token hết hạn; phân quyền bằng role, authority, permission, AuthorizationManager tự viết và @PreAuthorize."
date: 2026-11-18
area: security
level: senior
kind: practice
series: backend-fundamentals
tags: [refresh-token, token-rotation, spring-security, authorization-manager, preauthorize, rbac]
---

> Cụm bài **Spring Security cho REST API**: [1. JWT với resource server](/posts/spring-security-rest-jwt-resource-server) · **2. Refresh token và phân quyền**

Access token 15 phút thì cần cách lấy token mới mà không đăng nhập lại, và cách đăng xuất thật sự. Bài này cài refresh token xoay vòng trên Spring Boot 4, rồi phân quyền theo permission lưu trong DB. Lý thuyết ở [bài xác thực](/posts/xac-thuc-session-cookie-va-jwt) và [bài phân quyền](/posts/phan-quyen-rbac-sso-va-oauth2); ở đây là code đã chạy test.

:::summary
- Refresh token là chuỗi ngẫu nhiên 256 bit, **không phải JWT**, và DB chỉ lưu SHA-256 của nó.
- Mỗi lần refresh: thu hồi token cũ, phát token mới cùng `family`. Token đã thu hồi bị dùng lại → thu hồi **cả family**.
- Khoá dòng (`PESSIMISTIC_WRITE`) để hai request refresh song song không cùng thành công; `noRollbackFor` để việc thu hồi vẫn commit khi trả 401.
- Cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`: JS không đọc được, chỉ gửi tới refresh/logout.
- Role là authority có tiền tố `ROLE_`; permission là (method, path) trong DB, kiểm bằng `AuthorizationManager` tự viết.
- Bẫy số 1: handler `@ExceptionHandler(Exception.class)` biến 403 của `@PreAuthorize` thành 500.

**Hình dung:** refresh token như vé gửi xe có số seri: mỗi lần lấy xe ra đổi vé mới. Ai cầm vé cũ quay lại nghĩa là vé đã bị sao chép, nên bãi khoá luôn cả chuỗi vé.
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

## 1. Thiết kế refresh token trong database

**Ý chính:** refresh token phải thu hồi được, nên nó là bản ghi trong DB: lưu hash, gắn `familyId` theo lần đăng nhập.

```java
@Entity
@Table(name = "refresh_tokens", indexes = @Index(name = "ix_refresh_family", columnList = "family_id"))
public class RefreshToken {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    /** SHA-256 của token gốc: lộ DB không lộ token dùng được. */
    @Column(name = "token_hash", nullable = false, unique = true, length = 64) private String tokenHash;
    /** Mọi token xoay vòng từ một lần đăng nhập chung một family. */
    @Column(name = "family_id", nullable = false, length = 36) private String familyId;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "user_id") private User user;
    @Column(nullable = false) private Instant expiresAt;
    private Instant revokedAt;
    // ...
}
```

| Lựa chọn | Lý do |
| --- | --- |
| Opaque, không JWT | Chỉ server đọc, không cần claim |
| SHA-256, không BCrypt | Token ngẫu nhiên không đoán được; tra nhanh bằng index `unique` |
| `familyId` | Một phiên trên một thiết bị |

:::pitfall[Lý thuyết và code refresh token hay lệch nhau]{level=mid}
Lý thuyết nói "random string, 7–30 ngày", code lại đặt cookie `refresh_token=<jwt>` và lưu nguyên token. Chọn một hợp đồng: chuỗi ngẫu nhiên, lưu **hash**, cookie dùng đúng TTL trong cấu hình.
:::

::::deep[Vì sao opaque và một hợp đồng TTL]
- Chuỗi ngẫu nhiên ngắn hơn JWT, không lộ gì, và không có cám dỗ "kiểm chữ ký là đủ, khỏi tra DB".
- Token đã có 256 bit ngẫu nhiên, không đoán được như mật khẩu, nên hash nhanh (SHA-256) là đủ.
- Đăng xuất một thiết bị là thu hồi một family.
- Ví dụ lệch: cookie `Max-Age=259200` (3 ngày) trong khi lý thuyết nói 7–30 ngày lưu DB. Hợp đồng đúng: TTL ghi ở `app.jwt.refresh-ttl=7d`.
::::

## 2. Xoay vòng có phát hiện dùng lại

**Ý chính:** token **đã thu hồi** xuất hiện lại nghĩa là hai người cầm cùng một token: thu hồi cả family, trả 401.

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

```java
@Transactional(noRollbackFor = InvalidRefreshTokenException.class)
public Rotated rotate(String rawToken) {
    Instant now = clock.instant();
    RefreshToken current = tokens.findByTokenHash(sha256(rawToken))   // SELECT ... FOR UPDATE
            .orElseThrow(() -> new InvalidRefreshTokenException("unknown refresh token"));
    if (current.isRevoked()) {
        int n = tokens.revokeFamily(current.getFamilyId(), now);
        log.warn("Refresh token reuse detected, family={} revoked={} user={}",
                current.getFamilyId(), n, current.getUser().getId());
        throw new InvalidRefreshTokenException("refresh token reuse detected");
    }
    if (!current.getExpiresAt().isAfter(now)) throw new InvalidRefreshTokenException("refresh token expired");
    current.revoke(now);
    User user = current.getUser();
    String next = issueInFamily(user, current.getFamilyId());
    var roles = user.getRoles().stream().map(r -> r.getName()).sorted().toList();
    return new Rotated(user.getEmail(), roles, next);
}
```

| Chi tiết | Thiếu thì sao |
| --- | --- |
| `@Lock(PESSIMISTIC_WRITE)` trên `findByTokenHash` | Hai tab cùng refresh đều nhận token mới, family có hai nhánh; có khoá thì request sau chờ rồi thấy token đã thu hồi |
| `noRollbackFor` | `@Transactional` rollback khi gặp `RuntimeException`, **huỷ luôn** `UPDATE` thu hồi family |
| `Clock` được inject | Test phải `Thread.sleep` thay vì dời thời gian |

:::tradeoff[Phát hiện dùng lại và người dùng thật bị đá ra]{level=senior}
Response refresh bị mất, client gửi lại token cũ → cả family bị thu hồi. Giảm bằng **grace period** vài giây trả lại đúng token kế tiếp; đổi lại kẻ trộm nhanh tay cũng lọt.
:::

::::deep[Grace period và một request refresh]
- Mạng chập chờn: client gửi refresh, server xoay xong nhưng response mất, client gửi lại token cũ; người dùng phải đăng nhập lại.
- Thêm: SPA chỉ cho một request refresh chạy cùng lúc.
- Hệ tài chính thường chọn chặt; app nội dung chọn dễ chịu.
::::

## 3. Cookie, endpoint refresh và logout

**Ý chính:** refresh token đi trong cookie `HttpOnly` có `Path` hẹp; logout thu hồi family và xoá cookie bằng `Max-Age=0`.

```java
private static ResponseCookie cookie(String value, long maxAgeSeconds) {
    return ResponseCookie.from("refresh_token", value)
            .httpOnly(true).secure(true).sameSite("Strict")
            .path("/api/v1/auth")      // trình duyệt chỉ gửi tới refresh/logout, không kèm mọi API call
            .maxAge(maxAgeSeconds).build();
}

@PostMapping("/refresh")
public ResponseEntity<ApiResponse<TokenResponse>> refresh(
        @CookieValue(name = COOKIE, required = false) String cookie) {
    if (cookie == null) throw new InvalidRefreshTokenException("missing refresh token");
    RefreshTokenService.Rotated r = refreshTokens.rotate(cookie);
    // roles đọc lại từ DB mỗi lần refresh: đổi role có hiệu lực trong một vòng đời access token
    return withTokens(jwtService.issueAccessToken(r.email(), r.roles()), r.rawToken());
}

@PostMapping("/logout")
public ResponseEntity<Void> logout(@CookieValue(name = COOKIE, required = false) String cookie) {
    if (cookie != null) refreshTokens.revoke(cookie);
    return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", 0).toString()).build();
}
```

- `SameSite=Strict` cộng `Path` hẹp thay CSRF token cho endpoint dùng cookie.
- Lỗi `InvalidRefreshTokenException` trả 401 **và** xoá cookie, để client không lặp vô hạn.

:::pitfall[LazyInitializationException khi đọc role sau khi transaction đóng]{level=mid}
Controller gọi `r.user().getRoles()` sau khi transaction đóng: test refresh trả **500**. Sửa: đọc email và role **bên trong** transaction, trả record dữ liệu thuần; đừng bật lại open-in-view hay `FetchType.EAGER`.
:::

::::deep[Frontend khác site, cắt access token ngay, vì sao lazy lỗi]
- Frontend ở site khác hẳn (khác eTLD+1) thì `Strict` không gửi cookie; khi đó cần `None` + CSRF token hoặc kiểm `Origin`.
- Access token đã phát vẫn sống hết 15 phút sau logout. Muốn cắt ngay: danh sách chặn theo `jti` hoặc "token version" theo user ([các cách thu hồi JWT](/posts/xac-thuc-session-cookie-va-jwt)).
- Bản đầu của lab trả `Rotated(User user, String token)`; lỗi đầy đủ: `LazyInitializationException: Could not initialize proxy [User#3] - no session`.
- Lý do lỗi lazy: `current.getUser()` là proxy lazy; transaction (và session Hibernate) đóng khi `rotate()` trả về; với `spring.jpa.open-in-view=false` controller không còn session. Chi tiết: [JPA persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1).
::::

## 4. Dọn token hết hạn

**Ý chính:** job hằng đêm xoá token hết hạn bằng một câu `DELETE`; nhiều instance thì khoá để chỉ một máy chạy.

```java
@Scheduled(cron = "0 0 2 * * *")   // 02:00 theo múi giờ server
@Transactional
public void purgeExpired() {
    int deleted = tokens.deleteExpiredBefore(clock.instant());
    log.info("Purged {} expired refresh tokens", deleted);
}
```

::::deep[Chạy job dọn an toàn]
Cần `@EnableScheduling` trên class ứng dụng. Senior thêm: ShedLock (hoặc khoá DB) khi nhiều instance, ghi rõ `zone` cho cron, xoá theo lô khi bảng lớn để không khoá lâu. Xem [cron job](/posts/cron-job) và [xoá dữ liệu cũ an toàn](/posts/xoa-du-lieu-cu-an-toan).
::::

## 5. Role, authority và permission trong Spring

**Ý chính:** Spring chỉ có `GrantedAuthority` (một chuỗi); role là authority có tiền tố `ROLE_`, permission là authority tự đặt tên hoặc quy tắc (method, path) trong DB.

| Bạn viết | Spring lưu / so sánh |
| --- | --- |
| `.roles("ADMIN")` | authority `ROLE_ADMIN` |
| `hasRole('ADMIN')` | so với `ROLE_ADMIN` |
| `.authorities("CREATE_USER")` | authority `CREATE_USER` |
| `hasAuthority('CREATE_USER')` | so khớp chính xác chuỗi |

| Chỗ đặt quy tắc | Đặc điểm |
| --- | --- |
| Quy tắc URL trong `authorizeHttpRequests` | Thô, tập trung một chỗ, chạy trước controller |
| `@EnableMethodSecurity` + `@PreAuthorize` | Gần nghiệp vụ, đọc được tham số (`#id`), chạy trong proxy của bean |

:::pitfall[Đoạn "Authority = tư cách, Permission = hành động" dễ gây hiểu nhầm]{level=mid}
Trong Spring, **role** mới là nhóm (ADMIN, MANAGER); authority là khái niệm chung, chứa cả `ROLE_ADMIN`, `CREATE_USER` lẫn `FACTOR_PASSWORD`.
:::

## 6. Permission trong DB với AuthorizationManager tự viết

**Ý chính:** permission là (method, path pattern) gắn vào role qua `permission_role`; `AuthorizationManager` nạp permission của các role trong token bằng **một** câu JOIN rồi so với request.

```java
@Override
public AuthorizationResult authorize(Supplier<? extends Authentication> authentication,
                                     RequestAuthorizationContext ctx) {
    Authentication auth = authentication.get();
    if (auth == null || !auth.isAuthenticated()) return new AuthorizationDecision(false);
    List<String> roleNames = auth.getAuthorities().stream()
            .map(GrantedAuthority::getAuthority)
            .filter(a -> a.startsWith("ROLE_")).map(a -> a.substring(5)).toList();
    if (roleNames.isEmpty()) return new AuthorizationDecision(false);

    String method = ctx.getRequest().getMethod();
    PathContainer path = PathContainer.parsePath(ctx.getRequest().getRequestURI());
    boolean granted = permissions.findByRoleNames(roleNames).stream()
            .anyMatch(p -> p.getMethod().equalsIgnoreCase(method)
                    && PathPatternParser.defaultInstance.parse(p.getApiPath()).matches(path));
    return new AuthorizationDecision(granted);
}
```

```java
@Query("select distinct p from Role r join r.permissions p where r.name in :roleNames")
List<Permission> findByRoleNames(Collection<String> roleNames);
```

- **Path pattern, không so chuỗi**: `/api/v1/users/{id}` khớp `/api/v1/users/42` qua `PathPatternParser`.
- Gắn vào chain: `.requestMatchers("/api/v1/**").access(permissionCheck)`.

:::tradeoff[Tra DB mỗi request hay cache permission]{level=senior}
Tra DB mỗi request đúng ngay khi đổi quyền, nhưng thêm một round-trip cho **mọi** API call. Cache role → permission (Caffeine, Redis) và **xoá cache khi sửa quyền**; đừng nhét permission vào JWT.
:::

::::deep[Many-to-many Role–Permission: thay toàn bộ, Set và phía sở hữu]
API `PUT /roles/{id}` nhận `permissionIds` và **thay toàn bộ** danh sách (không cộng dồn):

```java
@Transactional
public Role replacePermissions(Long roleId, Set<Long> permissionIds) {
    Role role = roles.findWithPermissionsById(roleId)
            .orElseThrow(() -> new ResourceNotFoundException("Role", "id", roleId));
    role.replacePermissions(loadAll(permissionIds));   // clear() rồi addAll()
    return role;                                        // dirty checking ghi phần chênh lệch lúc commit
}

Set<Permission> loadAll(Set<Long> ids) {
    List<Permission> found = permissions.findAllById(ids);
    if (found.size() != ids.size()) {                  // findAllById lặng lẽ bỏ qua id không tồn tại
        // ... ném ResourceNotFoundException với id thiếu đầu tiên
    }
    return new HashSet<>(found);
}
```

- **`Set`, không `List`**: với `List` không có thứ tự (bag), Hibernate xoá hết dòng join của role rồi insert lại khi bỏ một phần tử.
- **Không `CascadeType.REMOVE`** trên `@ManyToMany`: xoá một role không được xoá permission dùng chung.
- **Phía sở hữu (owning side)** là bên có `@JoinTable`. Xoá từ phía sở hữu thì Hibernate xoá dòng join trước. Hay gặp câu "DELETE role → JPA tự clear join table (cascade)": chỉ đúng vì `Role` sở hữu `permission_role`, và đó không phải cascade. Với `user_role` do `User` sở hữu, xoá một `Role` đang được gán sẽ **lỗi khoá ngoại**, trừ khi gỡ role khỏi các user trước hoặc chặn xoá role đang dùng.
- `@DataJpaTest` của lab khẳng định sau khi thay, permission cũ vẫn còn trong bảng, chỉ mất liên kết; và gọi `em.flush(); em.clear()` để test SQL thật chứ không chỉ cache cấp 1.
- Khớp path giống cách Spring MVC map controller. Đổi quyền chỉ là sửa dữ liệu, không deploy lại, có hiệu lực ngay.
- Cache thì có độ trễ giữa lúc sửa quyền và lúc có hiệu lực. Nhét permission vào JWT: token phình và quyền cũ sống tới khi token hết hạn. Redis dùng khi nhiều instance.
- Lab tra DB bằng một câu JOIN có index; tải cao mới cần cache. Cache có thể hết hạn bằng sự kiện hoặc TTL ngắn, nhưng thêm một nguồn lỗi.
::::

## 7. Hai lớp: quyền URL và @PreAuthorize

**Ý chính:** quyền URL hỏi "role này gọi endpoint này được không"; `@PreAuthorize` và service lo luật URL không diễn đạt được.

```java
@DeleteMapping("/{id}")
@PreAuthorize("hasRole('ADMIN')")
public ResponseEntity<Void> delete(@PathVariable Long id, Authentication auth) {
    userService.delete(id, auth.getName());   // service từ chối tự xoá chính mình
    return ResponseEntity.noContent().build();
}
```

Luật cần dữ liệu ("chỉ xoá user cùng công ty", "không xoá SUPER_ADMIN") thuộc service; AI sinh code hay bỏ sót chúng.

:::pitfall[Handler catch-all biến 403 thành 500]{level=senior}
`AccessDeniedException` của `@PreAuthorize` ném **trong** controller nên rơi vào `@ExceptionHandler(Exception.class)` → 500. Sửa: handler riêng ném lại để `ExceptionTranslationFilter` trả 403.
:::

```java
@ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
void accessDenied(org.springframework.security.access.AccessDeniedException ex) {
    throw ex;   // để security trả 403, không rơi xuống catch-all 500
}
```

::::deep[Ba kết quả của DELETE và lỗi 403 thành 500]
- Lab đòi cả ba lớp cho `DELETE /users/{id}`: role HR có permission `DELETE /api/v1/users/{id}` nhưng không phải ADMIN → qua filter, bị `@PreAuthorize` chặn → 403; ADMIN → 204; ADMIN xoá chính mình → 400 do luật nghiệp vụ trong service.
- `@RestControllerAdvice` thấy được `AccessDeniedException` vì nó ném bên trong lời gọi controller; catch-all trả 500 "Unexpected error". Lab đã thử gỡ handler riêng: test mong 403, nhận 500.
- Handler ném lại để `ExceptionTranslationFilter` trả 403 qua `AccessDeniedHandler`, hoặc tự trả 403 ProblemDetail. Có test cho trường hợp 403 thì lỗi kiểu này lộ ngay.
::::

## 8. Test: chứng minh luồng chạy đúng

**Ý chính:** test tích hợp chạy cả filter chain thật (`@SpringBootTest` + MockMvc, `TestDataFactory` tạo user với đúng permission cần): 200 khi có quyền, 403 khi không, 401 khi token cũ bị dùng lại.

```java
@Test
void reusingARotatedTokenRevokesTheWholeFamily() throws Exception {
    String first = login();
    String second = mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", first)))
            .andReturn().getResponse().getCookie("refresh_token").getValue();

    mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", first)))   // kẻ trộm dùng lại
       .andExpect(status().isUnauthorized())
       .andExpect(jsonPath("$.detail").value("refresh token reuse detected"));

    mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", second)))  // token mới nhất cũng chết
       .andExpect(status().isUnauthorized());
    assertThat(tokens.findAll()).allMatch(RefreshToken::isRevoked);
}
```

Kết quả (JDK 21, Spring Boot 4.0.3, H2): `mvn test` 29 test, 28 qua, 1 bỏ qua (Testcontainers, máy không chạy được Docker).

::::deep[Các test còn lại: 403 và 200, logout]
```java
@Test
void roleWithoutPermissionIs403() throws Exception {
    User viewer = data.user("viewer@example.dev", "secret-pass-1", "VIEWER");   // role không có permission
    mvc.perform(get("/api/v1/users/" + admin.getId())
            .header("Authorization", "Bearer " + data.accessToken(viewer, "VIEWER")))
       .andExpect(status().isForbidden())
       .andExpect(jsonPath("$.status").value(403));
}

@Test
void permissionMatchingPathPatternIs200() throws Exception {
    mvc.perform(get("/api/v1/users/" + admin.getId())
            .header("Authorization", "Bearer " + data.accessToken(admin, "ADMIN")))
       .andExpect(status().isOk())
       .andExpect(jsonPath("$.data.email").value("admin@example.dev"));
}

@Test
void logoutRevokesAndClearsCookie() throws Exception {
    String refresh = login();
    mvc.perform(post("/api/v1/auth/logout").cookie(new Cookie("refresh_token", refresh))
            .header("Authorization", "Bearer " + data.accessToken(admin, "ADMIN")))
       .andExpect(status().isNoContent())
       .andExpect(header().string("Set-Cookie", containsString("Max-Age=0")));
    mvc.perform(post("/api/v1/auth/refresh").cookie(new Cookie("refresh_token", refresh)))
       .andExpect(status().isUnauthorized());
}
```

`TestDataFactory.user(email, password, role, "GET /api/v1/users/{id}", ...)` tạo permission, role, user và phát JWT thật cho user đó. Test không dùng `@Transactional`: muốn commit thật như production, để thấy cả lỗi lazy load và việc `noRollbackFor` có tác dụng. Mỗi test gọi `data.reset()` ở `@BeforeEach`.

Trong 29 test có 4 test xoay vòng/logout, 3 test 401/403/200, 2 test method security. Chưa đo hiệu năng của việc tra permission mỗi request, và chưa chạy trên MySQL/PostgreSQL thật.
::::

## Ghi nhớ

- [ ] Refresh token là chuỗi ngẫu nhiên lưu hash, không phải JWT.
- [ ] Reuse detection đúng nhờ khoá dòng và `noRollbackFor`.
- [ ] `LazyInitializationException` sau service `@Transactional`: đọc dữ liệu trong transaction.
- [ ] Role, authority, permission khác nhau thế nào và đặt quy tắc ở đâu.
- [ ] Tra permission mỗi request tốn round-trip; cache phải có thu hồi.
- [ ] Catch-all `Exception` handler nuốt 403 thành 500.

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
