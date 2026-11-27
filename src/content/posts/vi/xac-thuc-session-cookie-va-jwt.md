---
title: "Xác thực: Basic, API key, session cookie và JWT"
description: "Basic auth, API key, session cookie với đủ cờ bảo mật, lưu token ở đâu trên trình duyệt, cấu tạo và bẫy của JWT, refresh token xoay vòng, thu hồi token, passkey (WebAuthn) và Spring Security 7 trên Spring Boot 4."
date: 2026-11-18
area: security
level: senior
kind: concept
series: backend-advanced
tags: [authentication, session-cookie, jwt, refresh-token, spring-security]
---

> Cụm bài **Bảo mật backend**: [1. Encoding, hash, mã hoá và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so) · [2. Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · [3. Tấn công web và OWASP Top 10](/posts/tan-cong-web-va-owasp-top-10) · **4. Xác thực: session, cookie và JWT** · [5. Phân quyền, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
```mermaid
flowchart LR
  L["Đăng nhập: mật khẩu hoặc passkey"] --> S["Session id trong cookie HttpOnly"]
  L --> J["Access JWT ngắn hạn + refresh token"]
  S --> R["Server tra store: thu hồi tức thì"]
  J --> V["Service tự kiểm chữ ký: thu hồi cần thêm trạng thái"]
```

- 401 = chưa xác thực (đăng nhập lại có ích); 403 = biết bạn là ai nhưng không có quyền.
- Session cookie: id ngẫu nhiên, thu hồi tức thì; đặt `HttpOnly`, `Secure`, `SameSite`, `__Host-`.
- JWT được **ký**, không mã hoá; server cố định thuật toán, kiểm `iss`, `aud`, `exp`.
- Muốn thu hồi JWT trước hạn phải thêm trạng thái: access 5–15 phút + refresh xoay vòng.
- Token trong localStorage, một lỗi XSS là mất. Web dùng BFF; passkey thay mật khẩu và chống phishing.

**Đọc tiếp nếu:** bạn đang chọn session hay JWT, sắp duyệt cấu hình Spring Security do AI viết, hoặc muốn thêm đăng nhập bằng passkey.
:::

::::sheet
### Xác thực và phân quyền
Xác thực chứng minh "tôi là X"; phân quyền quyết định X được làm gì. Hai việc, **hai mã lỗi**.

| Mã | Nghĩa |
| --- | --- |
| 401 | Chưa xác thực, đăng nhập lại có ích |
| 403 | Biết bạn là ai nhưng không có quyền |

### Session cookie
Server giữ dữ liệu phiên, trình duyệt chỉ giữ **id ngẫu nhiên** trong cookie. Xoá phiên ở server là đăng xuất ngay; đổi id khi đăng nhập để chống session fixation.

- `HttpOnly`: JavaScript không đọc được
- `Secure`: chỉ gửi qua HTTPS
- `SameSite`: giảm CSRF
- `__Host-`: subdomain không ghi đè được

### Lưu credential trên trình duyệt
Chỗ nào JavaScript đọc được thì **XSS** cũng đọc được. Web nên dùng **BFF**: token giữ ở server, trình duyệt chỉ có cookie `HttpOnly`.

| Chỗ lưu | JS đọc được | Tự gửi theo request |
| --- | --- | --- |
| Cookie `HttpOnly` | Không | Có |
| `sessionStorage` | Có | Không |
| `localStorage` | Có | Không |

### JWT: ký chứ không mã hoá
**JWT** là token tự mô tả có chữ ký: server kiểm chữ ký và hạn mà không tra store. Payload chỉ là Base64url, ai cũng đọc được.

```mermaid
flowchart TD
  T["header.payload.signature"] --> A{"Thuật toán do server cố định?"}
  A -->|"Không"| X["Từ chối: alg none, nhầm thuật toán"]
  A -->|"Có"| S["Kiểm chữ ký"]
  S --> C["Kiểm iss, aud, exp"]
  C --> OK["Tin claim"]
```

### Thu hồi và refresh token
JWT không thu hồi được trước hạn nếu không thêm trạng thái. Access 5–15 phút, **refresh token xoay vòng** có phát hiện dùng lại.

| Cách thu hồi | Độ trễ |
| --- | --- |
| TTL ngắn | Tối đa bằng TTL |
| Denylist theo `jti` | Tức thì, tra Redis |
| Token version `ver` | Tức thì cho cả user |

### Session hay JWT
Session + Redis đơn giản, thu hồi ngay; **JWT** hợp nhiều service, nhiều loại client nhưng nhiều bẫy cấu hình.

- Web một khối, vài service: session + Redis
- Nhiều service, mobile, có auth server: JWT ngắn hạn
- Đăng xuất mọi thiết bị: token version
- Session + Redis thêm dưới 1 ms mỗi request

### Ghi nhớ
- Basic auth gửi mật khẩu mọi request, chỉ dùng nội bộ qua TLS.
- API key: server chỉ lưu hash.
- Session cần cả idle và absolute timeout.
- Từ Spring Security 6 (vẫn đúng ở 7), không tự lưu SecurityContext vào session.
- Passkey: server chỉ lưu public key; Spring Security 7 bật bằng `http.webAuthn(...)`.
### Điểm phỏng vấn
- Session có thật khó scale? → Không, Spring Session + Redis dùng chung.
- Algorithm confusion là gì? → Token tự chọn thuật toán; server phải cố định.
- Thu hồi JWT trước hạn thế nào? → Denylist `jti`, token version hoặc `sid`.
### Lỗi thường gặp
- Lưu token trong `localStorage`: một lỗi XSS là mất tài khoản.
- Chỉ kiểm chữ ký, bỏ qua `aud`, `iss`, `exp`.
- Xoay vòng refresh token không có khoảng ân hạn, người dùng thật bị đăng xuất.
::::

::::lab
**Nhiệm vụ:** `auth-service` phát JWT 5 phút, `gateway` (Spring Cloud Gateway) kiểm chữ ký, `exp` rồi chuyển `sub` xuống `wallet-service`; chỉ chủ tài khoản đọc được số dư (Phase 4).

**Tự viết:** ký token, resource server, filter `X-User-Id`, kiểm chủ · **Được nhờ agent:** pom, route, user mẫu, script curl.

1. Viết `POST /login`: kiểm mật khẩu, ký JWT HS256 có `sub`, `exp`, `jti`.
2. Cấu hình `gateway`: `/auth/**` mở, còn lại bắt buộc Bearer JWT, decoder dùng chung secret.
3. Viết `GlobalFilter` xoá `X-User-Id` của client, đặt lại bằng `sub` đã kiểm.
4. Khi `wallet-service` chỉ tin `{id}`, token Bình gọi `/accounts/1/balance` thấy số dư An (IDOR).
5. Sửa: so `account.owner` với `X-User-Id` (khác `403`, thiếu `401`), curl lại.
6. Đổi `sub` trong payload token Bình thành `An`, giữ chữ ký, gọi lại.

### Kết quả phải thấy
```text
owner-check=false, Binh token -> {"accountId":1,"balance":1000.00} 200
An   token -> 200 {"accountId":1,"balance":1000.00}
Binh token -> 403
Binh token + X-User-Id: An -> 403
no token   -> 401
tampered   -> HTTP/1.1 401 Unauthorized WWW-Authenticate: Bearer error="invalid_token", error_description="Failed to validate the token"
```

### Thử phá
Đặt TTL 60 giây, gọi `POST /auth/logout` (`204`) rồi dùng lại token: sau logout `200`, exp+30s vẫn `200`, exp+65s mới `401`, vì decoder mặc định cho lệch đồng hồ 60 giây.

### Agent hỏi lại bạn
- Muốn logout có hiệu lực ngay thì thêm gì, mỗi request trả giá gì?
- Vì sao `wallet-service` tin được `X-User-Id`, hạ tầng phải đảm bảo gì?
- Service thứ ba cần kiểm token: chia secret HS256 hay đổi cách ký?
::::

## 1. Vấn đề thật

SPA lưu JWT hạn 30 ngày trong `localStorage`. Một gói npm bị chèn mã gửi token của 12.000 người dùng ra ngoài. Bấm "đăng xuất" không có tác dụng: token còn hạn 29 ngày và server không có cách nào thu hồi.

## 2. Vì sao xảy ra

**Ý chính:** mọi credential sau đăng nhập đều là bearer: ai cầm cũng dùng được. Hai câu quyết định độ an toàn: JavaScript có đọc được nó không, và server có giữ trạng thái để thu hồi không.

Hình dung: session id là số phiếu gửi xe, xe nằm ở bãi; JWT là thẻ tên có dấu mộc, ai cũng đọc được, bảo vệ chỉ kiểm con dấu.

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

Go, Node.js hay Django đều chọn giữa các kiểu credential sau.

| Kiểu | Server giữ gì | Thu hồi | Hay hỏng ở đâu |
| --- | --- | --- | --- |
| Basic auth | Hash mật khẩu | Đổi mật khẩu | Mật khẩu gốc đi mọi request |
| API key | Hash của key | Xoá key | Key sống lâu, lộ là dùng được |
| Session cookie | Toàn bộ phiên | Tức thì | Thiếu cờ cookie, không đổi id khi đăng nhập |
| JWT | Chỉ khoá ký | Cần thêm trạng thái | Không kiểm `aud`, để token chọn thuật toán, lưu ở `localStorage` |
| Passkey | Public key | Xoá credential | Lối khôi phục khi mất thiết bị |

## 3. Mô hình tư duy

**Ý chính:** chọn theo hai trục: ai phải kiểm credential (một app hay nhiều service) và thu hồi phải nhanh tới mức nào. Chọn cách đơn giản nhất đáp ứng cả hai.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Session + Redis | Web một khối, vài service cùng tin một store | Nhiều team, nhiều service không chung store |
| Access JWT ngắn hạn + refresh xoay vòng | Nhiều service, mobile, đã có auth server | Chỉ một app web: thêm bẫy mà không được gì |
| API key (lưu hash) | Đối tác, máy gọi máy | Người dùng cuối |
| Basic auth qua TLS | Công cụ nội bộ | Người dùng cuối, internet |
| BFF + cookie `HttpOnly` | SPA cần gọi API có token | |
| Passkey (WebAuthn) | Thay mật khẩu cho người dùng cuối | Máy gọi máy |

Ba quy tắc chung:

- JavaScript không bao giờ đọc được credential sống lâu.
- Server **cố định** thuật toán, luôn kiểm `iss`, `aud`, `exp`.
- Biết trước độ trễ thu hồi: bằng TTL, hay tức thì nhờ trạng thái.

Câu "được làm gì?" ở [phần 5](/posts/phan-quyen-rbac-sso-va-oauth2); nên đọc [phần 1](/posts/ma-hoa-hash-va-chu-ky-so) trước (encoding, HMAC, chữ ký số).

::::deep[Danh tính, 401, 403 và 404]
:::pitfall[Trả 403 khi chưa xác thực và 401 khi thiếu quyền]{level=junior}
`401 Unauthorized` là **chưa xác thực** (kèm `WWW-Authenticate`, client refresh hoặc đăng nhập lại); `403 Forbidden` là **không có quyền**, đăng nhập lại vô ích.
:::

- **Danh tính (identity)**: thứ xác định duy nhất chủ thể: user id, email, client id. **Xác thực (authentication)**: chứng minh danh tính bằng mật khẩu, OTP, chứng chỉ hay token tin cậy. **Phân quyền (authorization)**: X được làm gì với tài nguyên nào.
- Ở sân bay, đưa căn cước ở cửa an ninh là xác thực; đưa thẻ lên tàu ở cửa ra máy bay là phân quyền.
- Lẫn hai mã làm client xử lý sai.
- Nếu lộ sự tồn tại cũng là rò rỉ (đơn hàng của người khác), trả 404 thay 403 được.
::::

::::deep[Basic auth, thiết kế API key và OAuth2 client credentials]
Basic auth chỉ cho nội bộ qua TLS; API key cho máy gọi máy, server chỉ lưu hash.

| | Basic auth | API key |
| --- | --- | --- |
| Gửi gì | `Authorization: Basic base64(username:password)` | Chuỗi ngẫu nhiên trong `Authorization: Bearer ...` hoặc `X-API-Key` |
| Hạn chế | Mật khẩu gốc đi **mọi** request, không có đăng xuất | **Bearer secret**: ai cầm cũng dùng được |
| Hợp cho | Nội bộ, service gọi service **qua TLS** | Máy gọi máy |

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

- Basic auth: thiếu header thì server trả 401 kèm `WWW-Authenticate: Basic realm="api"`, trình duyệt hiện hộp thoại đăng nhập. Base64 là encoding, không phải mã hoá. Server phải chạy hàm băm mật khẩu (cố ý chậm) ở mọi request. Không dùng cho người dùng cuối.
- API key như chìa khoá không khắc tên chủ.
- Sinh bằng `SecureRandom`, tối thiểu 128 bit, có tiền tố đọc được (`sk_live_`, `sk_test_`) để công cụ quét secret nhận ra.
- **Chỉ lưu hash** (SHA-256 là đủ vì key đã có entropy cao, không cần hàm chậm như mật khẩu, xem [phần 2](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)), kèm vài ký tự đầu để tra cứu và hiển thị.
- Gắn scope, chủ sở hữu, hạn dùng; cho hai key cùng hiệu lực một thời gian để xoay vòng.
- Cần chống sửa nội dung hay phát lại thì key không đủ; ký HMAC trên nội dung kèm timestamp như cổng thanh toán ([phần 1](/posts/ma-hoa-hash-va-chu-ky-so)).

:::tradeoff[API key hay OAuth2 client credentials cho tích hợp máy với máy]{level=mid}
- **API key**: một header là xong, không cần auth server; nhưng key sống lâu, lộ là dùng được tới khi bị thu hồi, và mỗi service tự tra bảng key.
- **OAuth2 client credentials**: client đổi `client_id` + secret lấy access token ngắn hạn; service chỉ kiểm chữ ký, secret gốc ít khi đi trên mạng. Đổi lại phải vận hành auth server và đối tác thêm bước lấy token.
- API công khai cho nhiều đối tác nhỏ: API key. Đã có auth server, cần token ngắn hạn và audit tập trung: client credentials.
:::
::::

::::deep[Session cookie: cờ, CSRF, session fixation, timeout và scale]
Server giữ dữ liệu phiên, trình duyệt chỉ giữ id ngẫu nhiên trong cookie; xoá phiên ở server là đăng xuất ngay.

| Thuộc tính | Tác dụng |
| --- | --- |
| `HttpOnly` | JavaScript không đọc được cookie |
| `Secure` | Chỉ gửi qua HTTPS |
| `SameSite=Lax` / `Strict` | Không gửi khi request đến từ site khác (giảm CSRF) |
| Tiền tố `__Host-` | Buộc `Secure`, `Path=/`, không `Domain`: subdomain không ghi đè được |

Với `HttpOnly`, XSS **không đọc được** session id; `SameSite` chặn phần lớn CSRF, CSRF token chặn phần còn lại ([phần 3](/posts/tan-cong-web-va-owasp-top-10)).

:::pitfall[Không đổi session id sau khi đăng nhập là mở cửa cho session fixation]{level=mid}
Kẻ tấn công gài sẵn id, nạn nhân đăng nhập vào **chính id đó**. Chặn: cấp id mới khi đăng nhập (Spring Security mặc định `changeSessionId()`), tắt id trên URL.
:::

Cần cả **idle timeout** (15–30 phút) và **absolute timeout** (8–12 giờ); đổi mật khẩu thì huỷ mọi phiên.

- Đăng nhập xong, server tạo **session** (user id, thời điểm tạo...) và gửi **session id** trong cookie; trình duyệt tự gửi lại cookie, server tra session theo id.
- CSRF là trang lạ khiến trình duyệt gửi request kèm cookie thật; XSS là script lạ chạy trong trang của bạn. Câu hay gặp "session cookie dễ bị XSS và CSRF" là thiếu chính xác: `HttpOnly` và `SameSite` đã chặn phần lớn.
- Cũng dùng tiền tố `__Host-`. Cách gài id: link có `;jsessionid=`, hay subdomain ghi cookie lên domain cha. Server gắn user vào id cũ nên kẻ tấn công cũng thành đã đăng nhập. Cũng đổi id khi đổi mức quyền.
- Idle timeout tính theo thời gian không hoạt động; absolute timeout áp dù vẫn hoạt động. Chỉ có idle thì phiên bị trộm được giữ "nóng" sống mãi.

**Session có khó scale không:** không, nếu dùng Spring Session + Redis cho mọi instance dùng chung: thêm dưới 1 ms mỗi request.

:::tradeoff[Session lưu trong Redis hay JWT stateless]{level=senior}
| | Session + Redis | JWT |
| --- | --- | --- |
| Thu hồi | Tức thì | Cần thêm trạng thái |
| Cái giá | Mọi request phụ thuộc Redis | Token to, nhiều bẫy cấu hình |
| Hợp với | Web một khối, vài service | Nhiều service, mobile, có auth server |
:::

- Session + Redis: dễ "đăng xuất mọi thiết bị", cookie nhỏ, không đưa dữ liệu ra client; chỉ hợp khi các service cùng tin một store.
- JWT: service tự kiểm chữ ký, không gọi ra ngoài, hợp nhiều service của nhiều team và mobile.
- Chỉ khó scale khi session nằm trong RAM từng instance. Với nhiều service: access JWT ngắn hạn + refresh token có trạng thái.
::::

::::deep[Lưu credential ở đâu trên trình duyệt]
Chỗ nào JavaScript đọc được thì XSS cũng đọc được.

| | Cookie | sessionStorage | localStorage |
| --- | --- | --- | --- |
| Tự gửi theo request | Có | Không | Không |
| JavaScript đọc được | Không, nếu `HttpOnly` | Có | Có |
| Dung lượng | ~4 KB mỗi cookie | ~5 MB | ~5–10 MB |
| Sống tới khi | Server đặt `Expires`/`Max-Age` | Đóng tab | Bị xoá chủ động |

:::pitfall[Token trong localStorage biến mọi lỗi XSS thành chiếm tài khoản]{level=senior}
Mọi script trên origin (lỗi XSS, gói npm bị chèn mã) đọc được token và mang đi dùng tới khi hết hạn; với cookie `HttpOnly`, XSS chỉ gửi được request **lúc trang đang mở**.
:::

**BFF (Backend for Frontend)**: backend mỏng giữ token phía server, trình duyệt chỉ có cookie phiên; IETF hiện khuyến nghị cách này.

- Nhiều hướng dẫn gợi ý lưu token trong local storage; đó chính là bẫy trên.
- Buộc giữ token ở client thì access token trong bộ nhớ JavaScript, refresh token trong cookie `HttpOnly` giới hạn `Path` tới endpoint refresh.
- BFF đứng trước SPA, là khuyến nghị cho ứng dụng trình duyệt; nó gắn access token khi gọi tiếp API. App mobile lưu token trong Keychain/Keystore.
::::

::::deep[JWT: cấu tạo, claim, chọn thuật toán ký và ba hiểu lầm hay gặp]
Server kiểm chữ ký và hạn mà không tra store; chữ ký chống sửa, không che nội dung. Gửi trong `Authorization: Bearer ...`; gồm ba phần Base64url `header.payload.signature`.

| Phần | Chứa |
| --- | --- |
| **Header** | `{"alg":"ES256","typ":"JWT","kid":"2026-11"}`: thuật toán và khoá đã ký |
| **Payload** | Claim: `iss`, `sub`, `aud`, `exp`, `nbf`, `iat`, `jti`... |
| **Signature** | Chữ ký trên `base64url(header) + "." + base64url(payload)` |

Không cần cookie nên tiện cho cả mobile và web. Bảy claim đăng ký trong RFC 7519: `iss` (ai cấp), `sub` (về ai), `aud` (cho service nào), `exp` (hết hạn), `nbf` (chưa dùng được trước), `iat` (cấp lúc), `jti` (id token); cộng claim công khai (`email`, `scope`) và riêng (`tenant_id`).

1. **JWT thường được ký, không được mã hoá.** Dạng phổ biến là JWS: payload ai cũng đọc được. Sơ đồ "server giải mã token" là sai, server **kiểm chữ ký**. Muốn che nội dung thì dùng JWE, hoặc đơn giản là không đặt dữ liệu nhạy cảm vào token.
2. **"Recommended: AES" không áp dụng cho chữ ký JWT.** AES là mã hoá đối xứng. Thuật toán ký là HS256 (HMAC-SHA256), RS256/PS256 (RSA), ES256 (ECDSA) và EdDSA.
3. Payload ví dụ có `iat` = 1516239022 (2018) và `exp` = 1311281970 (2011): token **hết hạn trước khi được cấp**, thư viện kiểm đúng sẽ từ chối.

:::tradeoff[HS256 hay RS256/ES256 cho JWT]{level=senior}
- **HS256**: nhanh, đơn giản, nhưng mọi service muốn kiểm token phải giữ **cùng secret**, và ai giữ secret cũng **ký được** token. Mười service giữ secret là mười chỗ có thể làm lộ khả năng giả token admin.
- **RS256/ES256**: chỉ auth server giữ private key; service lấy public key qua endpoint JWKS (danh sách public key công bố dạng JSON) và chỉ kiểm được. Xoay khoá bằng cách công bố khoá mới với `kid` mới, giữ khoá cũ tới khi token cũ hết hạn.
- HS256 khi một service vừa cấp vừa kiểm; còn lại dùng khoá bất đối xứng, ưu tiên ES256 hoặc EdDSA.
:::

Ba bẫy nhỏ:

- Secret HS256 yếu bị dò offline từ một token bắt được; phải là 256 bit ngẫu nhiên.
- Nhét hàng trăm permission làm token vài KB, có thể vượt giới hạn header của proxy.
- `kid` chỉ dùng để chọn trong tập khoá đã biết.
::::

::::deep[Các bẫy của JWT: alg none, algorithm confusion, bỏ qua aud]
:::pitfall[Để token tự chọn thuật toán dẫn tới alg none và nhầm thuật toán]{level=senior}
Token `"alg":"none"` chữ ký rỗng, hoặc đổi RS256 thành HS256 rồi ký HMAC bằng public key (algorithm confusion). Chặn: server **cố định** thuật toán và loại khoá, không đọc từ token.
:::

:::pitfall[Chỉ kiểm chữ ký mà bỏ qua aud, iss và exp]{level=senior}
Chữ ký đúng chỉ chứng minh ai cấp, không chứng minh token dành cho **bạn**. Luôn kiểm `iss`, `aud`, `exp`, `nbf`, lệch đồng hồ 30–60 giây.
:::

:::til[JWT không mã hoá: payload chỉ là Base64url]{level=junior}
Ai cầm token cũng đọc được bằng `base64 -d`; chữ ký chỉ chống **sửa**.
:::

- **alg none**: thư viện cũ chấp nhận chữ ký rỗng.
- **Algorithm confusion**: service dùng RS256, public key ai cũng có. Thư viện có hàm `verify(token, key)` chung chung sẽ dùng public key làm secret HMAC và chấp nhận. Thuật toán và loại khoá đặt theo cấu hình.
- Token của một service ít quan trọng có thể đem gọi service thanh toán nếu service này không kiểm `aud`. Thư viện thường mặc định kiểm `exp`, **không** kiểm `aud`.
- Phần lớn JWT là JWS (JSON Web Signature): header và payload chỉ được Base64url. Muốn giấu phải dùng JWE (JSON Web Encryption), năm phần thay vì ba. Nói "JWT được mã hoá nên an toàn" là dấu hiệu chưa hiểu.
::::

::::deep[Refresh token xoay vòng, phát hiện dùng lại và bốn cách thu hồi JWT]
Access token sống ngắn, thu hồi dồn vào refresh token có trạng thái; muốn nhanh hơn TTL thì thêm denylist, token version hoặc `sid`.

**Access token** sống 5–15 phút; **refresh token** sống dài, lưu hash và **xoay vòng**: mỗi lần dùng thì token cũ hết hiệu lực. Token **đã dùng** xuất hiện lại thì thu hồi cả **family** (mọi token từ một lần đăng nhập). Refresh token chỉ gửi tới endpoint refresh. Token đã dùng xuất hiện lại nghĩa là có hai bên cầm nó; server không biết ai thật nên thu hồi cả family.

:::pitfall[Xoay vòng refresh token mà không có khoảng ân hạn làm người dùng thật bị đăng xuất]{level=senior}
Mất mạng lúc nhận response refresh làm `r1` bị gửi lại, cả family bị thu hồi. Cho ân hạn vài chục giây trả lại đúng `r2`.
:::

| Cách | Cơ chế | Độ trễ thu hồi | Cái giá |
| --- | --- | --- | --- |
| TTL ngắn | Chờ hết hạn, thu hồi refresh token | Tối đa bằng TTL | Không |
| Denylist theo `jti` | `jti` vào Redis, TTL = phần đời còn lại | Tức thì | Tra Redis mỗi request |
| Token version | Claim `ver` so với `token_version` | Tức thì cả user | Tra version (cache được) |
| Gắn phiên | Claim `sid` trỏ tới phiên ở server | Tức thì | Có trạng thái lại |

Dòng cuối ứng với gợi ý hay gặp "embed session into token"; thường chỉ kiểm `sid` ở thao tác nhạy cảm. Gợi ý "mức bảo mật của token" ứng với claim `acr`/`amr` (đã có MFA chưa): API nhạy cảm đòi mức cao hoặc bắt xác thực lại.
::::

::::deep[Passkey (WebAuthn): đăng nhập không mật khẩu, chống phishing]
- **Passkey** là credential WebAuthn (FIDO2). Lúc đăng ký, thiết bị sinh một cặp khoá riêng cho site (`rpId`, ví dụ `example.com`); server chỉ lưu **public key**, credential id và user.
- Đăng nhập: server gửi một challenge ngẫu nhiên, thiết bị mở khoá bằng vân tay, khuôn mặt hoặc PIN rồi ký challenge bằng private key; server kiểm chữ ký bằng public key đã lưu.
- **Chống phishing**: trình duyệt chỉ cho ký với đúng origin đã đăng ký, trang giả ở domain khác không xin được chữ ký. Lộ database cũng không lộ gì dùng để đăng nhập được, khác hash mật khẩu.
- Synced passkey (iCloud Keychain, Google Password Manager) đi theo tài khoản trên nhiều thiết bị; khoá phần cứng (security key) gắn chặt một thiết bị.
- Passkey chỉ thay **bước đăng nhập**. Sau đó server vẫn cấp session cookie hoặc token, nên mọi phần còn lại của bài vẫn áp dụng.
- Chỗ yếu là lối khôi phục khi mất thiết bị: nếu khôi phục bằng link email thì độ an toàn của tài khoản chỉ bằng độ an toàn của hộp thư.
- Đăng ký passkey cần user đã đăng nhập, nên vẫn giữ một cách đăng nhập khác (mật khẩu, link email) cho lần đầu.
::::

## 4. Trong Spring Security 7 (Spring Boot 4)

**Ý chính:** API nhận JWT là resource server (service tự kiểm token): cố định thuật toán, khai báo `aud`; web dùng session thì đặt cờ cookie và thêm Redis. Spring Security 7 chỉ nhận lambda DSL, không còn `.and()`.

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(c -> c.disable())          // chỉ an toàn vì credential là header Bearer, không phải cookie
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(a -> a.anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));
    return http.build();
}
```

```properties
spring.security.oauth2.resourceserver.jwt.issuer-uri=https://auth.example.dev
spring.security.oauth2.resourceserver.jwt.audiences=booking-api
spring.security.oauth2.resourceserver.jwt.jws-algorithms=ES256
```

Ngôn ngữ khác: Go dùng `golang-jwt/jwt` với `jwt.WithValidMethods` và `go-webauthn`; Node.js dùng `jose` (`jwtVerify` kèm `algorithms`, `audience`) và SimpleWebAuthn; .NET dùng `AddJwtBearer` với `ValidAudience`. Lab chạy thật cho API stateless phát và kiểm JWT nằm ở [Spring Security cho REST API](/posts/spring-security-rest-jwt-resource-server).

::::deep[Cấu hình session, JwtDecoder viết tay và bẫy SecurityContext]
:::til[Từ Spring Security 6, SecurityContext không còn tự lưu vào session]{level=senior}
Login tự viết phải gọi `securityContextRepository.saveContext(context, request, response)`, nếu không request sau vẫn chưa đăng nhập. Hay gặp khi lên Spring Boot 3; Spring Security 7 (Spring Boot 4) giữ nguyên hành vi này.
:::

Cấu hình Spring Security 7 dưới đây chưa chạy trong ứng dụng thật. Ứng dụng web dùng session (Spring Boot 4):

```properties
server.servlet.session.timeout=30m
server.servlet.session.cookie.name=__Host-SID
server.servlet.session.cookie.http-only=true
server.servlet.session.cookie.secure=true
server.servlet.session.cookie.same-site=lax
```

Thêm starter `spring-boot-starter-session-data-redis` (kéo theo `spring-session-data-redis`) là session chuyển sang Redis; `spring.session.timeout` không đặt thì lấy `server.servlet.session.timeout`. Fixation protection (`changeSessionId`) bật sẵn.

Khi cần nhiều hơn property, khai báo `JwtDecoder` tay. Mặc định `NimbusJwtDecoder` chỉ tin RS256, nên dùng ES256 phải khai báo:

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(c -> c.disable())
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

Bẫy SecurityContext: từ Spring Security 6, `SecurityContextHolderFilter` thay cho `SecurityContextPersistenceFilter` và **không tự lưu** `SecurityContext` vào session ở cuối request. Lỗi hay gặp khi nâng từ Spring Boot 2 lên 3 trở lên. Endpoint đăng nhập chỉ gọi `SecurityContextHolder.getContext().setAuthentication(auth)` sẽ thấy request kế tiếp chưa đăng nhập.

`NimbusJwtDecoder` tự tải và cache JWKS (mặc định 5 phút), chọn khoá theo `kid`, nên xoay khoá không cần deploy lại service. Ánh xạ claim sang quyền và RBAC ở [phần 5](/posts/phan-quyen-rbac-sso-va-oauth2).

Lên Spring Security 7 từ code cũ: bỏ mọi `.and()` sang lambda DSL, `apply(...)` đổi thành `with(...)`; `WebSecurityConfigurerAdapter` đã bị gỡ từ bản 6.
::::

::::deep[Passkey trong Spring Security 7: `http.webAuthn(...)`]
Có sẵn từ Spring Security 6.4; ở bản 7 thêm dependency `org.springframework.security:spring-security-webauthn` (Spring Boot quản lý version).

```java
@Bean
SecurityFilterChain web(HttpSecurity http) throws Exception {
    http
        .authorizeHttpRequests(a -> a.anyRequest().authenticated())
        .formLogin(Customizer.withDefaults())            // vẫn cần một cách đăng nhập để đăng ký passkey
        .webAuthn(w -> w
            .rpId("example.com")
            .allowedOrigins("https://example.com"));
    return http.build();
}
```

- Endpoint mặc định: trang `/webauthn/register`, `POST /webauthn/register/options` và `POST /webauthn/authenticate/options` (cần CSRF token), `POST /webauthn/register`, `POST /login/webauthn`; trang login mặc định có nút đăng nhập bằng passkey.
- Mặc định lưu credential trong bộ nhớ, restart là mất. Production khai báo bean `JdbcPublicKeyCredentialUserEntityRepository` và `JdbcUserCredentialRepository`.
- Spring Security 7 có MFA dựng sẵn: đăng nhập bằng passkey cấp authority `FACTOR_WEBAUTHN`, mật khẩu cấp `FACTOR_PASSWORD`; `@EnableMultiFactorAuthentication(authorities = ...)` đòi đủ các yếu tố cho mọi rule.
::::

::::deep[Tự viết ký và kiểm HS256 bằng javax.crypto, và kết quả chạy]
Ký: `b64(header) + "." + b64(payload)` nối HMAC-SHA256 của chuỗi đó. Kiểm: cố định thuật toán, so chữ ký thời gian hằng, **chỉ đọc claim sau khi chữ ký đúng**, rồi kiểm `iss`, `aud`, `exp` có độ lệch đồng hồ. Bản tối giản bằng `javax.crypto` để thấy JWT không có gì bí ẩn; production dùng thư viện như Nimbus JOSE + JWT. `javax.crypto` là gói của JDK, không bị đổi sang `jakarta.*` như các API Jakarta EE. Code Java trong bài đã chạy với JDK 21.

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

Điểm quyết định: `split("\\.", -1)` để không mất phần chữ ký rỗng; cố định thuật toán; so chữ ký bằng `MessageDigest.isEqual` **trước** khi tin claim nào. Senior sẽ thêm: parse JSON bằng thư viện thật, kiểm `nbf`, giới hạn độ dài token.
::::

::::deep[Hàm `rotate` cho refresh token và chạy thử]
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
::::

## 5. Làm việc với AI

**Ý chính:** AI viết cấu hình bảo mật chạy được ngay và qua test "happy path"; phần bạn phải tự kiểm là thứ token **không** được làm.

**Giao cho AI:** sinh `SecurityFilterChain`, test MockMvc cho 401/403/token bị sửa, script curl, chuyển cấu hình cũ có `.and()` sang lambda DSL, dựng trang đăng ký passkey mẫu.

**Tự kiểm trong code AI viết:**

- [ ] Thuật toán cố định ở server (`jwsAlgorithm` hoặc `jws-algorithms`), không đọc `alg` từ token.
- [ ] Có kiểm `aud` (`audiences` hoặc `JwtClaimValidator`), không chỉ chữ ký và `exp`.
- [ ] `csrf.disable()` chỉ nằm ở chain nhận header Bearer, không ở chain dùng cookie.
- [ ] Không có token nào trong `localStorage`; cookie phiên đủ `HttpOnly`, `Secure`, `SameSite`.
- [ ] Login tự viết gọi `saveContext`; đăng nhập đổi session id.
- [ ] Refresh token lưu hash, xoay vòng, có test cho reuse detection và khoảng ân hạn.
- [ ] API đúng Spring Security 7: không `.and()`, không `WebSecurityConfigurerAdapter`; passkey không dùng repository trong bộ nhớ ở production.

**Prompt mẫu:**

```text
Đây là SecurityFilterChain và JwtDecoder của booking-api (Spring Boot 4, Spring Security 7).
1. Liệt kê mọi claim và header được kiểm, và chỗ nào thuật toán có thể do token quyết định.
2. Viết test MockMvc phải trả 401 cho: chữ ký sai, alg none, aud = "notification-api", hết hạn 2 phút.
3. Chỉ ra chain nào tắt CSRF và credential của chain đó là cookie hay header.
4. Chỉ ra API nào đã bị gỡ ở Spring Security 7 còn nằm trong code.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt cấu hình AI viết, chọn kiến trúc xác thực, đọc sự cố.

### Bài 1: Duyệt `JwtDecoder` AI viết

AI sinh bean dưới đây cho `booking-api`, mô tả "an toàn: đã cố định ES256, kiểm chữ ký và hạn". Cùng auth server còn cấp token cho `notification-api`. Tìm lỗi, nêu test chứng minh, sửa.

```java
@Bean
JwtDecoder jwtDecoder() {
    NimbusJwtDecoder decoder = NimbusJwtDecoder
        .withJwkSetUri("https://auth.example.dev/.well-known/jwks.json")
        .jwsAlgorithm(SignatureAlgorithm.ES256)
        .build();
    decoder.setJwtValidator(JwtValidators.createDefault());   // exp, nbf
    return decoder;
}
```

::::deep[Lời giải Bài 1]
- Lỗi: không kiểm `iss` lẫn `aud`. Token cấp cho `notification-api` có chữ ký đúng, còn hạn, nên `booking-api` chấp nhận.
- Test: ký token có `aud` = `notification-api` bằng khoá thật (hoặc khoá test trong JWKS giả), gọi `/api/flights`, phải nhận `401`; với code trên nhận `200`.
- Sửa: `DelegatingOAuth2TokenValidator` gồm `JwtValidators.createDefaultWithIssuer(...)` và `JwtClaimValidator` cho `aud` như ở mục 4, hoặc chỉ dùng property `issuer-uri` + `audiences`.
::::

### Bài 2: Chọn giữa hai thiết kế xác thực

SPA, mobile, ba service; access tối đa 15 phút; "đăng xuất mọi thiết bị" có hiệu lực trong 1 phút; mobile không đăng nhập lại trong 30 ngày. AI đưa hai phương án: **A** session + Redis dùng chung cho cả ba service; **B** access JWT 15 phút + refresh xoay vòng + token version. Chọn một, nêu lý do, nêu điều gì làm lựa chọn đổi.

::::deep[Lời giải Bài 2: case study, failure mode và độ dài TTL]
Chọn **B**: access JWT 15 phút + refresh xoay vòng + token version cho thu hồi ≤ 30 giây, service vẫn kiểm token tại chỗ. Chỉ session thì ba service gọi store của auth; chỉ JWT 30 ngày thì không thu hồi được. Đổi mật khẩu cũng phải có hiệu lực trong 1 phút; mốc 30 ngày áp khi app được dùng đều. Nếu ba service do một team giữ và cùng tin một Redis, A đơn giản hơn và vẫn đạt yêu cầu.

**Thiết kế**:

- Auth service cấp access token ES256 15 phút với `sub`, `aud`, `scope`, `ver`; các service kiểm qua JWKS.
- Refresh token xoay vòng như ở mục 3, hạn trượt 30 ngày, hạn tuyệt đối 90 ngày.
- Mobile giữ refresh token trong Keychain/Keystore; web đi qua BFF, trình duyệt chỉ có cookie `__Host-` `HttpOnly`.
- "Đăng xuất mọi thiết bị": thu hồi mọi family của user và tăng `users.token_version`; service cache version 30 giây và từ chối token có `ver` cũ hơn.

**Failure mode**: store version chết thì fail-open cho API đọc, fail-closed cho API chuyển tiền. Đồng hồ lệch gây lỗi `exp`/`nbf` ngẫu nhiên, nên đồng bộ NTP.

:::tradeoff[Độ dài TTL của access token]{level=senior}
- **5 phút**: token lộ chỉ dùng được ít phút, gần như không cần trạng thái để thu hồi; nhưng refresh nhiều gấp ba, auth server chịu tải và dễ gặp race khi refresh.
- **1 giờ trở lên**: ít refresh; nhưng gần như bắt buộc có denylist hay token version, tức là quay lại có trạng thái.
- 10–15 phút là điểm cân bằng phổ biến; API cực nhạy cảm bổ sung kiểm `sid` hoặc xác thực lại thay vì rút TTL của cả hệ thống.
:::
::::

### Bài 3: Đọc một sự cố

Sau khi bật reuse detection cho refresh token, ticket "tự nhiên bị đăng xuất" tăng từ 5 lên 300 mỗi ngày, 80% từ Android dùng 4G. Log có `reuse detected` cách lần refresh thành công trước đó 1–3 giây, cùng thiết bị, cùng IP. Bị tấn công hay lỗi thiết kế? Làm gì trong 15 phút tới, sửa gốc thế nào?

::::deep[Lời giải Bài 3: khoảng ân hạn và bảng refresh token]
- **Lỗi thiết kế**, không phải tấn công: cùng thiết bị, cùng IP, cách 1–3 giây. App mất mạng lúc nhận response, server đã đánh dấu `r1` đã dùng và cấp `r2`, client không nhận được nên gửi lại `r1`, và reuse detection cứng nhắc thu hồi cả family. Hai tab của SPA cùng refresh một lúc cũng vậy.
- 15 phút tới: chuyển reuse detection sang chế độ chỉ ghi log (hoặc nới ân hạn) bằng feature flag, giữ log làm bằng chứng.
- Sửa gốc: cho ân hạn vài chục giây trả lại đúng `r2`; ngoài khoảng ân hạn, client chỉ chạy một luồng refresh mỗi lúc.
- Bảng `refresh_token(token_hash PK, family_id, user_id, used_at, revoked_at, expires_at)` với index trên `family_id`. Đánh dấu đã dùng bằng `UPDATE ... WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL`: một dòng bị ảnh hưởng là hợp lệ; không dòng nào thì tra tiếp để phân biệt "không tồn tại" với "dùng lại" (SQL chưa chạy trên DB thật).
::::

::::deep[Tham khảo]
- [Spring Security: Passkeys](https://docs.spring.io/spring-security/reference/servlet/authentication/passkeys.html)
- [Spring Security: Multi-Factor Authentication](https://docs.spring.io/spring-security/reference/servlet/authentication/mfa.html)
- [Spring Security 6.4 GA (passkey ra mắt)](https://spring.io/blog/2024/11/19/spring-security-6-4-goes-ga)
- [Chuẩn bị lên 7.0: bắt buộc lambda DSL](https://docs.spring.io/spring-security/reference/6.5/migration-7/configuration.html)
- [Spring Security: Session management, lưu SecurityContext](https://docs.spring.io/spring-security/reference/servlet/authentication/session-management.html)
- [Spring Security: OAuth2 Resource Server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html)
- [Spring Boot 4: Spring Session](https://docs.spring.io/spring-boot/reference/web/spring-session.html)
::::

## Ghi nhớ

- [ ] 401 khác 403 thế nào, client phản ứng ra sao.
- [ ] Bốn cờ cookie phiên; đổi session id khi đăng nhập.
- [ ] Token trong localStorage nguy hiểm vì sao, BFF giải quyết thế nào.
- [ ] Các bước kiểm JWT và vì sao có algorithm confusion.
- [ ] Refresh token xoay vòng, family, khoảng ân hạn.
- [ ] Chọn session hay JWT; bốn cách thu hồi JWT.
- [ ] Giải thích được vì sao passkey chống phishing và bật nó trong Spring Security 7.
- [ ] Duyệt cấu hình bảo mật AI viết theo checklist ở mục 5, đòi test 401 cho token sai `aud`.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| authentication | /ɔːˌθen.tɪˈkeɪ.ʃən/ | xác thực | "Authentication answers who is calling." |
| authorization | /ˌɔː.θər.əˈzeɪ.ʃən/ | phân quyền | "Authorization decides what that caller may do." |
| bearer token | /ˈber.ər ˈtoʊ.kən/ | token ai cầm cũng dùng được | "A bearer token works for whoever holds it, so keep it short-lived." |
| session fixation | /ˈseʃ.ən fɪkˈseɪ.ʃən/ | gài sẵn session id | "We rotate the session ID on login to prevent session fixation." |
| claim | /kleɪm/ | trường thông tin trong token | "We always validate the audience claim." |
| reuse detection | /ˌriːˈjuːs dɪˈtek.ʃən/ | phát hiện dùng lại | "On reuse detection we revoke the whole token family." |
| revocation | /ˌrev.əˈkeɪ.ʃən/ | thu hồi | "JWTs trade instant revocation for stateless verification." |
| backend for frontend | /ˈbæk.end fɔːr ˈfrʌnt.end/ | backend riêng cho frontend | "With a backend-for-frontend, tokens never reach the browser." |
| passkey | /ˈpæs.kiː/ | khoá đăng nhập thay mật khẩu | "Passkeys are phishing-resistant because they're bound to the origin." |
| relying party | /rɪˈlaɪ.ɪŋ ˈpɑːr.ti/ | site nhận và kiểm passkey | "The relying party stores only the public key." |
