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

Chín giờ sáng, app của An đem refresh token R1 đổi lấy access token mới, như nó vẫn làm mỗi 15 phút. Chín rưỡi, một người khác cũng đem R1 ra đổi. Họ kịp chép nó ngay trước chín giờ, qua một lỗi XSS.

Nếu R1 là một JWT hạn 30 ngày mà server không ghi lại ở đâu thì chẳng có gì đáng ngờ. Chữ ký đúng, còn hạn, server phát token mới, và sẽ phát tiếp cả tháng. An có bấm đăng xuất thì cũng chỉ xoá bản trên máy mình. Còn nếu server nhớ mình đã phát những gì, và mỗi token chỉ đổi được một lần, thì chuyện diễn ra thế này:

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

R1 đã đổi rồi mà còn xuất hiện, tức là có hai người cùng cầm nó. Server không biết ai là An, nên huỷ cả chuỗi. An phải đăng nhập lại một lần, còn kẻ trộm không dùng được token nào nữa.

## Lưu hash của refresh token trong database

Refresh token chỉ có server đọc, nên một chuỗi ngẫu nhiên 256 bit là đủ. Dùng JWT ở đây dễ khiến người viết sau nghĩ "kiểm chữ ký là xong" rồi bỏ mất bước tra database.

Bảng chỉ lưu SHA-256 của chuỗi đó, để lộ database cũng không lộ token. Mật khẩu cần BCrypt vì người ta đặt dễ đoán, còn 256 bit ngẫu nhiên thì không ai đoán nổi, nên dùng hàm nhanh để còn tra bằng index. Mỗi lần đăng nhập sinh một `family_id`, và mọi token đổi ra sau đó mang cùng mã này. Nhờ vậy, đăng xuất trên điện thoại không làm máy tính bị đăng xuất theo.

## Xoay refresh token trong một transaction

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

Hai thứ hay bị thiếu nhất nằm trong hai chú thích đầu, `noRollbackFor` và khoá dòng. Thiếu chúng, code vẫn chạy và thử tay vẫn thấy ổn. Bài 1 ở cuối là đúng trường hợp đó, bạn thử tự tìm xem code sai ở đâu.

Role được đọc ngay trong transaction rồi bỏ vào một record. Trả thẳng entity `User` ra ngoài thì chỗ ký token sẽ gặp `LazyInitializationException`, và đừng chữa bằng open-in-view hay `EAGER`.

Khoá dòng có mặt trái. Hai tab cùng đổi R1, tab thứ hai chờ xong thì thấy R1 đã bị thu hồi, và An bị đăng xuất oan. Vì vậy frontend chỉ nên cho một request refresh chạy mỗi lúc. Mạng yếu cũng gây ra chuyện tương tự, xem bài 2.

Token hết hạn thì cứ nằm lại trong bảng, nên đặt một job mỗi đêm `DELETE` chúng đi.

## Gửi refresh token qua cookie HttpOnly và xử lý đăng xuất

Refresh token về trình duyệt trong một cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`. JavaScript không đọc được nó, và nhờ `Path`, trình duyệt chỉ gửi nó cho các endpoint dưới `/api/v1/auth`, như refresh và logout. Frontend ở hẳn một tên miền khác thì `Strict` làm cookie không đi, phải đổi sang `None` và thêm CSRF token.

Lúc đăng xuất, thu hồi cả family và trả cookie với `Max-Age=0`. Access token đã phát vẫn sống nốt 15 phút của nó. Phần lớn hệ thống chấp nhận được, cần cắt ngay thì thêm danh sách chặn theo `jti`.

## @PreAuthorize trả 403 dù role đã có permission

Có token rồi, bước tiếp theo là kiểm tra người này được làm gì. Spring Security chỉ biết một thứ là chuỗi quyền, `GrantedAuthority`. Role cũng là chuỗi đó, có thêm `ROLE_` ở đầu, nên `hasRole('ADMIN')` đi tìm `ROLE_ADMIN`.

Trong lab của bài này, quyền nằm trong database theo cặp method và đường dẫn, ví dụ role HR được `DELETE /api/v1/users/{id}`. Một `AuthorizationManager` tự viết tra bảng đó ở mỗi request, nên thêm bớt quyền không phải deploy. Vậy mà HR gọi xoá user vẫn nhận 403, vì method bên trong có `@PreAuthorize("hasRole('ADMIN')")`.

Hai lớp này kiểm tra hai việc khác nhau. Lớp ngoài xem role này có được gọi endpoint này không. Lớp trong giữ những luật mà URL không diễn đạt được, như admin không được tự xoá chính mình. Luật nào hay đổi thì mình để ở bảng, luật nào là nghiệp vụ thì để ở `@PreAuthorize` hoặc service, và ghi chú lại để người sau không phải tìm ở hai nơi.

Tải cao thì cache quyền theo role, xoá cache khi có người sửa. Đừng nhét cả danh sách quyền vào JWT, vì quyền đã gỡ vẫn còn hiệu lực tới lúc token hết hạn.

Nếu app có `@ExceptionHandler(Exception.class)`, viết thêm một handler riêng cho `AccessDeniedException`. Không có nó, 403 của `@PreAuthorize` biến thành 500.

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
