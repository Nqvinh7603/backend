---
title: "Tấn công web và OWASP Top 10: MITM, SQL injection, XSS, CSRF, DDoS"
description: "Năm kiểu tấn công kinh điển nhìn từ phía backend Java: cơ chế, phòng thủ đúng chỗ (mTLS và chống replay, PreparedStatement và whitelist ORDER BY, output encoding và CSP nonce, SameSite và CSRF token, rate limiting), bảng OWASP Top 10 ánh xạ sang Spring Security 6 và một case study review controller."
date: 2026-11-18
area: security
level: mid
kind: concept
series: backend-advanced
tags: [owasp-top-10, sql-injection, xss, csrf, ddos, spring-security]
---

> Cụm bài **Bảo mật backend**: [1. Encoding, hash, mã hoá và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so) · [2. Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · **3. Tấn công web và OWASP Top 10** · [4. Xác thực: session, cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt) · [5. Phân quyền, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2)

Phần lớn lỗ hổng web đến từ chỗ code **tin nhầm**: tin input chỉ là dữ liệu (SQL injection, XSS), tin cookie là người dùng chủ động gửi (CSRF), tin không ai đứng giữa (MITM), tin traffic luôn bình thường (DDoS). Bài này đi qua cách phòng từng kiểu, OWASP Top 10 trong Spring Security 6 và một case study. Nên đọc [phần 1](/posts/ma-hoa-hash-va-chu-ky-so) trước (code JDBC chạy với JDK 21 trên H2; cấu hình Spring Security 6 chưa chạy trong ứng dụng thật).

:::summary
- Chữ ký không chống replay: phải ký cả timestamp + nonce.
- SQL injection: bind mọi giá trị; tên cột và `ORDER BY` không bind được nên phải qua whitelist.
- XSS: encode **lúc xuất, theo ngữ cảnh**, thêm CSP nonce. `HttpOnly` không chặn XSS.
- CSRF chỉ xảy ra khi trình duyệt **tự gửi** credential (cookie). Phòng: CSRF token + SameSite.
- DDoS chỉ giảm nhẹ được: L3/L4 giao nhà cung cấp, L7 tự lo bằng cache, rate limit, giới hạn input.
- OWASP Top 10 là tài liệu nâng nhận thức; chuẩn kiểm tra được là ASVS.
- Bẫy số 1: tắt cơ chế bảo vệ vì gặp lỗi (`csrf.disable()` vì 403), trong khi lỗi nghĩa là nó đang chạy đúng.

**Hình dung:** backend là người gác cổng; mỗi kiểu tấn công là một chỗ người gác tin nhầm, như tin tờ giấy ghi "cho tôi vào" là lệnh của sếp.
:::

::::sheet
### Man-in-the-middle và replay
TLS chống người đứng giữa nếu client **kiểm chứng chỉ**. Giữa hai backend dùng mTLS hoặc ký request. Chữ ký **không chống replay**: phải ký cả timestamp và nonce.

```mermaid
flowchart TD
  A["Request đối tác tới"] --> B{"Timestamp lệch > 5 phút?"}
  B -->|"Có"| X["Từ chối"]
  B -->|"Không"| C{"Chữ ký đúng? so thời gian hằng"}
  C -->|"Sai"| X
  C -->|"Đúng"| D{"Ghi nonce nguyên tử, SET NX"}
  D -->|"Đã có"| X
  D -->|"Mới"| E["Xử lý"]
```

### SQL injection
Dữ liệu trộn vào chuỗi SQL nên parser hiểu thành **code**: `' OR 1=1 --` vượt đăng nhập. Phòng chính: **bind tham số**; tên cột và `ORDER BY` không bind được thì **whitelist**.

```java
static final Map<String, String> SORTABLE =
    Map.of("name", "username",
           "created", "created_at");
String column = SORTABLE.get(sort);
if (column == null) throw badRequest();
// chiều sắp xếp chỉ nhận ASC hoặc DESC
```

### XSS và CSP
XSS là injection vào **trình duyệt**: script của kẻ tấn công chạy với quyền của trang, làm được mọi thứ người dùng làm. Encode **lúc xuất, theo ngữ cảnh**.

- Thymeleaf `th:text` escape sẵn; `th:utext` thì không.
- HTML người dùng soạn: sanitizer theo allowlist.
- Lớp hai: strict CSP với nonce và `strict-dynamic`.
- `HttpOnly` chỉ giấu cookie, không chặn XSS.

### CSRF
Trình duyệt **tự gắn cookie** vào mọi request tới domain, bất kể trang nào tạo request. Chỉ xảy ra khi xác thực bằng thứ trình duyệt tự gửi.

| Phòng thủ | Tác dụng |
| --- | --- |
| GET không đổi trạng thái | Thẻ `<img>` không gây hại |
| SameSite `Lax` | Không gửi cookie trong POST khác site |
| CSRF token | Trang độc không đọc được token |

### DDoS và OWASP Top 10
DDoS chỉ **giảm nhẹ** được: L3/L4 giao nhà cung cấp scrubbing, L7 tự lo. OWASP Top 10 là tài liệu nâng nhận thức; chuẩn kiểm tra được là **ASVS**.

| Tầng | Ai lo, bằng gì |
| --- | --- |
| L3/L4: flood, khuếch đại | Cloudflare, AWS Shield |
| L7: endpoint đắt | CDN cache, rate limit, `429` |
| OWASP A01 | Broken Access Control: kiểm sở hữu |

### Ghi nhớ
- Có XSS thì CSRF token vô dụng: script đọc được token.
- Rate limit đăng nhập trước khi băm mật khẩu.
- Giới hạn mọi thứ client điều khiển: body, `size`, độ dài.
- Spring Security 6 mặc định khá an toàn: đừng tắt.
### Điểm phỏng vấn
- XSS khác CSRF? → XSS chạy script trong trang; CSRF lợi dụng cookie tự gắn.
- Khi nào được tắt CSRF? → Chỉ khi thuần bearer token, không cookie.
- Đã PreparedStatement, còn injection ở đâu? → `ORDER BY`, tên cột, query ghép chuỗi, second-order.
### Lỗi thường gặp
- `csrf.disable()` vì AJAX bị 403, trong khi 403 nghĩa là CSRF đang đúng.
- Ghi nonce trước khi kiểm chữ ký: kẻ tấn công đốt nonce người khác.
- Lọc "ký tự nguy hiểm" lúc nhập thay vì encode lúc xuất.
::::

## 1. Man-in-the-middle

**Ý chính:** TLS chống người đứng giữa nếu client kiểm chứng chỉ; giữa hai backend dùng mTLS hoặc ký request, kèm chống replay.

### 1.1. Cơ chế và HTTPS bảo vệ tới đâu

Rủi ro thật khi đã có HTTPS: code **tắt kiểm chứng chỉ**; TLS **kết thúc ở giữa** (load balancer, gateway giải mã rồi chuyển tiếp); TLS chỉ xác thực **server**, không biết client là ai.

### 1.2. Giữa hai backend: mTLS hay ký request

**mTLS** (client cũng trình chứng chỉ) hoặc **ký request** bằng HMAC trên method, path, timestamp, nonce, body, như [VNPay](/posts/tich-hop-cong-thanh-toan-vnpay).

### 1.3. Chống replay

Chữ ký **không** chặn được request hợp lệ bị gửi lại y nguyên. Ký cả **timestamp** (từ chối lệch quá 5 phút) và **nonce** (chỉ cần nhớ nonce đã thấy **trong cửa sổ đó**).

:::pitfall[Ghi nonce trước khi kiểm chữ ký cho phép kẻ tấn công đốt nonce của người khác]{level=senior}
Thứ tự đúng: kiểm timestamp (rẻ), kiểm chữ ký bằng so sánh thời gian hằng, rồi mới ghi nonce bằng thao tác nguyên tử (`putIfAbsent`, `SET NX`).
:::

::::deep[mTLS hay ký request, hàm verify và bốn ca chạy]
Kẻ tấn công đứng giữa (Wi-Fi công cộng, DNS bị đầu độc, proxy) đọc hoặc sửa traffic. Hay gặp câu giữa hai backend thì "HTTPS hoàn toàn không an toàn"; câu này nói quá, rủi ro thật là ba điểm ở trên.

Ký request có thể dùng HMAC hoặc chữ ký số trên chuỗi chuẩn hoá.

Replay (phát lại) là bắt một request hợp lệ rồi gửi lại y nguyên. Hay gặp đề xuất dùng "request id"; chưa đủ, vì server phải nhớ mọi id mãi mãi. Timestamp giới hạn cửa sổ, nonce (số dùng một lần) chặn trong cửa sổ.

Ghi nonce trước khi kiểm chữ ký thì kẻ tấn công gửi request rác mang nonce client thật sắp dùng, và request thật bị từ chối.

:::tradeoff[mTLS hay ký request bằng HMAC cho API giữa hai backend]{level=senior}
- **mTLS**: không sửa code nghiệp vụ, khoá riêng không rời client, thu hồi qua CA. Nhưng chỉ bảo vệ **từng chặng** TLS: qua load balancer kết thúc TLS thì app phải tin header do proxy gắn. Vận hành CA và xoay chứng chỉ tốn công.
- **Ký request**: chữ ký đi cùng nội dung từ đầu tới cuối, sống sót qua proxy, lưu được làm bằng chứng. Đổi lại phải thống nhất cách chuẩn hoá chuỗi ký và tự chống replay.
- Đối tác tài chính thường đòi cả hai. Nội bộ cluster thì service mesh cấp mTLS tự động là rẻ nhất.
:::

```java
String verify(String method, String path, long ts, String nonce, String body, String signature) throws Exception {
    Instant now = clock.instant();
    if (Duration.between(Instant.ofEpochSecond(ts), now).abs().compareTo(window) > 0) return "REJECT: stale timestamp";
    String expected = hmacHex(key, method + "\n" + path + "\n" + ts + "\n" + nonce + "\n" + body);
    if (!MessageDigest.isEqual(expected.getBytes(US_ASCII), signature.getBytes(US_ASCII))) return "REJECT: bad signature";
    seenNonces.values().removeIf(t -> t.isBefore(now.minus(window.multipliedBy(2))));
    if (seenNonces.putIfAbsent(nonce, now) != null) return "REJECT: replayed nonce";
    return "ACCEPT";
}
```

Chạy thử: request đầu `ACCEPT`, gửi lại `replayed nonce`, sửa số tiền `bad signature`, gửi sau 10 phút `stale timestamp`. Nhiều instance thì kho nonce dùng Redis `SET nonce 1 NX EX 600`.
::::

## 2. SQL injection

**Ý chính:** dữ liệu trộn vào chuỗi SQL nên parser hiểu thành code; bind tham số, chỗ không bind được (tên cột, `ORDER BY`) dùng whitelist.

Username `' OR 1=1 --`: nháy đóng chuỗi, `OR 1=1` luôn đúng, `--` comment phần kiểm password. Trên H2 với 4 user: ghép chuỗi đếm 4 dòng (đăng nhập được), `PreparedStatement` đếm 0.

| Đã bind sẵn | Vẫn bị injection |
| --- | --- |
| `JdbcTemplate` với `?`, `NamedParameterJdbcTemplate` | Ghép chuỗi vào JPQL, native query |
| JPQL `:param`, Criteria API, derived query | `ORDER BY`, tên cột, kể cả giá trị đọc từ DB |

:::pitfall[Tên cột và chiều sắp xếp không bind được bằng tham số]{level=mid}
`?` chỉ thay **giá trị**, không thay định danh hay từ khoá (`ASC`/`DESC`): whitelist `sort`, giá trị lạ trả 400.
:::

```java
static final Map<String, String> SORTABLE = Map.of("name", "username", "created", "created_at");

static String orderBy(String sort, String dir) {
    String column = SORTABLE.get(sort);
    if (column == null) throw new IllegalArgumentException("unsupported sort: " + sort);
    return " ORDER BY " + column + ("desc".equalsIgnoreCase(dir) ? " DESC" : " ASC");
}
```

::::deep[Cơ chế, phòng thủ bổ sung và chỗ injection khó thấy]
Ngoài vượt đăng nhập còn `UNION SELECT` đọc bảng khác, blind injection dò từng bit qua thời gian phản hồi.

`PreparedStatement` gửi câu SQL có `?` và giá trị **riêng rẽ**: database parse câu trước, giá trị chỉ là dữ liệu. Như mẫu đơn in sẵn: viết gì vào ô trống cũng không sửa được mẫu. Stored procedure cũng bị injection nếu bên trong ghép chuỗi thành dynamic SQL.

`sort` hay bị ghép thẳng vào `ORDER BY`: chỗ injection sống lâu nhất trong code "đã dùng PreparedStatement hết". Whitelist: `name` → `username`, `created` → `created_at`; chiều sắp xếp chỉ nhận hai giá trị.

Phòng thủ bổ sung:

- Validate input theo whitelist (Bean Validation), chỉ là lớp phụ.
- Tài khoản DB **quyền tối thiểu**: không DDL, không superuser, migration dùng tài khoản khác.
- Không trả lỗi SQL thô ra client ([xử lý lỗi Spring Boot](/posts/xu-ly-loi-spring-boot)).
- Bind cả giá trị đọc từ DB (second-order, ngay dưới).

**Dò qua `ORDER BY`** (lỗ hổng ở case study mục 8): đưa vào `sort` biểu thức `CASE WHEN (SELECT substr(password_hash,1,1) FROM users ...) = '$' THEN author ELSE body END` là dò được dữ liệu từng ký tự qua thứ tự kết quả.

:::til[Second-order SQL injection: dữ liệu sạch lúc lưu, độc lúc dùng]{level=mid}
Username `admin'--` được lưu an toàn bằng `PreparedStatement`. Vài tháng sau, một job báo cáo đọc nó từ DB và **ghép** vào câu SQL khác vì "dữ liệu từ DB của mình thì tin được". Quy tắc: mọi giá trị vào câu SQL đều bind, bất kể đến từ request, DB, file hay queue.
:::

:::pitfall[Tham số LIKE đã bind vẫn mang ký tự đại diện của người dùng]{level=mid}
`WHERE username LIKE ?` với `"%" + term + "%"` không bị injection, nhưng `term = "_"` khớp mọi username, `%` khớp tất cả: kết quả sai và một lần quét toàn bảng do người dùng điều khiển. Escape `\`, `%`, `_` rồi khai báo `ESCAPE '\'`; trong demo, tìm `_` sau khi escape chỉ trả `an_nguyen`. `%term%` không dùng được B-tree index, bảng lớn cần `pg_trgm` hoặc full-text search.
:::
::::

## 3. XSS (cross-site scripting)

**Ý chính:** XSS là injection vào trình duyệt; phòng chính là encode theo ngữ cảnh lúc xuất, CSP là lớp thứ hai.

Ba biến thể: **stored** (trong DB, nguy hiểm nhất), **reflected** (tham số URL), **DOM-based** (`innerHTML` phía client). Script chạy với quyền của origin: **làm được mọi thứ người dùng làm**.

:::pitfall[Cookie HttpOnly không chặn được XSS, chỉ chặn việc đọc cookie]{level=mid}
Script vẫn gọi `fetch('/api/transfer', {method: 'POST', credentials: 'include'})` và trình duyệt tự gắn cookie.
:::

| Ngữ cảnh | Ví dụ | Encode |
| --- | --- | --- |
| Nội dung HTML | `<p>${comment}</p>` | `<` → `&lt;`, `&` → `&amp;`, nháy → entity |
| JavaScript | `<script>var x = '${v}'</script>` | tránh hẳn, truyền qua `data-*` hoặc JSON |
| URL | `<a href="${url}">` | `URLEncoder` cho giá trị, cấm scheme `javascript:` |

Thymeleaf `th:text` escape sẵn, `th:utext` thì không. HTML do người dùng soạn phải qua **sanitizer theo allowlist**. Lớp hai là **strict CSP** dựa trên nonce:

```text
Content-Security-Policy: script-src 'nonce-R4nd0mPerResponse' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

::::deep[Encode lúc xuất, file upload và CSP nonce]
Không "lọc ký tự nguy hiểm lúc nhập": lúc nhập chưa biết dữ liệu sẽ nằm trong HTML, JavaScript hay URL. Hay nghe nói mục tiêu XSS là trộm session cookie; chưa đủ, vì script làm được mọi thứ người dùng làm, đọc được token trong `localStorage`. Stored lưu trong DB và hiện cho mọi người xem; reflected nằm trong tham số URL, được phản chiếu vào trang; DOM-based là JavaScript phía client gán dữ liệu vào `innerHTML`.

- `HttpOnly` giấu session cookie khỏi `document.cookie`. Vẫn nên bật (tốt hơn token trong `localStorage`), nhưng phòng XSS phải là output encoding và CSP.
- React escape trừ `dangerouslySetInnerHTML`.
- Sanitizer: OWASP Java HTML Sanitizer, jsoup `Safelist`.
- File upload cũng là kênh tấn công: file HTML/SVG mở cùng origin thành XSS, tên file gốc ghép vào đường dẫn thành path traversal.

CSP (Content Security Policy) là header báo trình duyệt script nào được chạy. Kiểu cũ là danh sách URL được phép. Strict CSP: mỗi response sinh nonce mới, gắn vào header và thuộc tính `nonce` của thẻ `<script>` hợp lệ; script kẻ tấn công chèn không có nonce nên không chạy.

:::tradeoff[CSP allowlist theo domain hay strict CSP dựa trên nonce]{level=senior}
- **Allowlist theo domain**: dễ viết, nhưng bị vượt qua nếu domain được phép có JSONP hay thư viện có gadget.
- **Nonce + `strict-dynamic`**: chặn mọi script inline không nonce. Đổi lại phải sinh nonce mỗi response; trang tĩnh cache trên CDN dùng hash `'sha256-...'`.
:::
::::

## 4. CSRF (cross-site request forgery)

**Ý chính:** trình duyệt tự gắn cookie vào mọi request tới domain, bất kể trang nào tạo request; phòng chính là CSRF token, SameSite là lớp phụ.

```mermaid
sequenceDiagram
    actor V as Nạn nhân
    participant E as Trang độc
    participant B as bank.example
    V->>B: Đăng nhập, nhận session cookie
    V->>E: Mở link trong email
    E-->>V: Trang có form ẩn tự submit
    V->>B: POST /transfer kèm cookie
    B-->>V: Chuyển tiền thành công
```

Chỉ thành công khi xác thực bằng thứ trình duyệt tự gửi (cookie, Basic auth); `Authorization: Bearer` do JavaScript gắn thì trang khác không giả được.

| Phòng thủ | Tác dụng |
| --- | --- |
| GET không thay đổi trạng thái | `GET /delete?id=5` mà xoá dữ liệu thì một thẻ `<img>` là đủ |
| SameSite `Lax` / `Strict` | `Lax` không gửi cookie trong POST khác site; `Strict` chặn cả khi bấm link |
| CSRF token | Trang độc không đọc được token |

Spring Security 6 bật CSRF mặc định cho POST, PUT, PATCH, DELETE.

:::pitfall[Tắt CSRF trong khi vẫn đăng nhập bằng session cookie]{level=mid}
`csrf.disable()` chỉ đúng khi API **thuần bearer token**; trình duyệt còn tự gửi thứ gì để xác thực thì giữ CSRF bật.
:::

::::deep[Chi tiết phòng thủ CSRF, SameSite so với token, cấu hình SPA]
- Kẻ tấn công không đọc được response, chỉ cần request **có tác dụng phụ**.
- "GET không thay đổi trạng thái" còn gọi là "stateless GET". `Lax` là mặc định Chrome.
- CSRF token gắn với session (synchronizer), hoặc nằm trong cookie và gửi lại trong header (double-submit).
- Lớp phụ: kiểm header `Origin`; hỏi lại mật khẩu/OTP cho thao tác nhạy cảm.
- Từ bản 6, token được nạp **trễ** và che bằng XOR (chống BREACH), nên cấu hình SPA khác bản 5.
- Với form server-side, `th:action` của Thymeleaf tự chèn token ẩn.
- `csrf.disable()` có trong nhiều tutorial. Còn dùng `formLogin` hoặc JWT trong cookie thì trình duyệt tự gắn cookie và CSRF quay lại.

:::tradeoff[Chỉ dựa vào SameSite hay vẫn dùng CSRF token]{level=senior}
- **Chỉ SameSite=Lax**: không cần code thêm, chặn phần lớn CSRF kiểu form POST. Nhưng "site" tính theo eTLD+1: `evil.example.com` và `app.example.com` là **cùng site**, nên subdomain bị chiếm vẫn gửi được cookie; GET có tác dụng phụ vẫn lộ; WebView cũ có thể không hỗ trợ đúng.
- **CSRF token**: chặn cả tấn công cùng site, không phụ thuộc trình duyệt. Đổi lại SPA phải lấy token và gắn vào header.
- Với session cookie: giữ cả hai, token là phòng thủ chính, SameSite là lớp phụ.
:::

```java
@Bean
SecurityFilterChain web(HttpSecurity http) throws Exception {
    return http
        .csrf(csrf -> csrf
            .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse()) // SPA đọc cookie, gửi X-XSRF-TOKEN
            .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))   // không che XOR
        .build();
}
```

Vì token nạp trễ, SPA cần một request đầu (ví dụ `GET /api/csrf` nhận tham số `CsrfToken`) để Spring sinh cookie.
::::

## 5. DDoS và rate limiting

**Ý chính:** DDoS chỉ giảm nhẹ được; tầng mạng giao nhà cung cấp, tầng ứng dụng tự lo.

| Tầng | Kiểu tấn công | Ai lo |
| --- | --- | --- |
| Mạng (L3/L4) | flood, khuếch đại, Gbps tới Tbps | scrubbing (Cloudflare, AWS Shield); blackhole routing thì dịch vụ ngừng hẳn |
| Ứng dụng (L7) | HTTP trông hợp lệ vào endpoint đắt (tìm kiếm, export, đăng nhập) | backend |

Phòng L7: CDN cache nội dung công khai, rate limit (`429` kèm `Retry-After`), giới hạn mọi thứ client điều khiển, timeout và bulkhead.

:::pitfall[Endpoint đăng nhập là mục tiêu DoS rẻ nhất vì băm mật khẩu cố ý chậm]{level=senior}
Mỗi lần băm cố ý tốn ~100 ms CPU: rate limit theo IP **và** username **trước khi** băm.
:::

::::deep[Botnet, đăng nhập và rate limit theo IP hay theo user]
DDoS dùng botnet (máy, điện thoại, camera IoT bị chiếm) gửi traffic từ hàng nghìn IP.

- Rate limiting ở Nginx (`limit_req`) và trong app (Bucket4j, Resilience4j, Redis), token bucket hoặc sliding window: so sánh năm thuật toán và token bucket trên Redis ở [bài rate limiting](/posts/rate-limiting-thuat-toan-va-redis).
- Giới hạn input: body, `size` phân trang, độ dài chuỗi tìm kiếm.
- Bulkhead (chia tài nguyên thành ngăn riêng) để một endpoint bị dội không ăn hết thread ([web và REST API](/posts/web-va-rest-api)).

Bcrypt hay Argon2 được chỉnh để mỗi lần băm tốn cỡ 100 ms CPU (chống dò offline), nên 100 request đăng nhập rác mỗi giây ăn trọn 10 core. Phòng thêm: CAPTCHA sau vài lần sai, pool thread riêng cho xác thực. Vẫn băm hash giả khi user không tồn tại, để thời gian phản hồi không lộ user có thật.

:::tradeoff[Rate limit theo IP hay theo người dùng/API key]{level=mid}
- **Theo IP**: áp được cho request chưa xác thực, làm ngay ở Nginx. Nhưng nhiều người sau một NAT (công ty, CGNAT di động) bị chặn oan, còn botnet chia nhỏ qua hàng chục nghìn IP.
- **Theo user/API key**: công bằng, gắn với gói dịch vụ. Chỉ dùng được sau xác thực, cần bộ đếm dùng chung (Redis).
- Thực tế dùng cả hai: IP ở cửa vào cho endpoint công khai, user/key trong app.
:::
::::

## 6. OWASP Top 10 ánh xạ sang Java/Spring

**Ý chính:** OWASP Top 10 xếp hạng mười nhóm rủi ro web phổ biến; bản 2021 mở đầu bằng Broken Access Control, Cryptographic Failures, Injection.

:::til[OWASP Top 10 là tài liệu nâng nhận thức, ASVS mới là chuẩn kiểm tra]{level=mid}
"Xong Top 10" không có nghĩa là an toàn; **ASVS** (Application Security Verification Standard) mới là danh sách yêu cầu kiểm tra được.
:::

::::deep[Bảng đầy đủ OWASP Top 10 (2021), bản 2025 và ASVS]
Cách nhớ cho Spring: A01 kiểm quyền sở hữu, A03 bind tham số, A05 đừng lộ actuator, A06 quét dependency trong CI, A10 whitelist host.

| Mục (2021) | Kiểm soát trong Java/Spring |
| --- | --- |
| A01 Broken Access Control | Deny-by-default, `@PreAuthorize`, kiểm **quyền sở hữu** trong service ([phần 5](/posts/phan-quyen-rbac-sso-va-oauth2)) |
| A02 Cryptographic Failures | TLS mọi nơi, AES-GCM, bcrypt/Argon2 ([phần 2](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan)) |
| A03 Injection | Bind tham số, whitelist định danh, output encoding |
| A04 Insecure Design | Threat modeling, giới hạn nghiệp vụ (hạn mức, số lần thử) |
| A05 Security Misconfiguration | Không lộ `/actuator`, không trả stack trace, header bảo mật |
| A06 Vulnerable and Outdated Components | Dependabot/Renovate, OWASP Dependency-Check hoặc Trivy trong CI |
| A07 Identification and Authentication Failures | Rate limit, MFA, đổi session id sau đăng nhập ([phần 4](/posts/xac-thuc-session-cookie-va-jwt)) |
| A08 Software and Data Integrity Failures | Không dùng Java serialization với dữ liệu ngoài, ký artifact |
| A09 Security Logging and Monitoring Failures | Log sự kiện xác thực và từ chối quyền, cảnh báo, không log secret |
| A10 Server-Side Request Forgery | Whitelist host, chặn IP nội bộ sau khi resolve DNS |

Một lỗi kiểm soát truy cập hay gặp là mass assignment: bind thẳng request vào entity nên client gửi thêm `role=ADMIN` là được ghi; chặn bằng form DTO.

Bản 2025 đã ra: theo mình nắm được, Broken Access Control vẫn đứng đầu (gộp cả SSRF) và chuỗi cung ứng phần mềm có mục riêng; đối chiếu owasp.org trước khi trích dẫn.

ASVS có ba mức, vài trăm yêu cầu như "mọi truy vấn tham số hoá", "cookie phiên có Secure và HttpOnly".
::::

## 7. Spring Security 6: cấu hình nền

**Ý chính:** Spring Security 6 (Spring Boot 3) xoá `WebSecurityConfigurerAdapter`, cấu hình bằng bean `SecurityFilterChain` với lambda DSL; mặc định đã khá an toàn, việc chính là **đừng tắt**.

| Mặc định đã bật | Tự thêm |
| --- | --- |
| CSRF, `nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store` | Deny-by-default (luật khớp đầu tiên thắng) |
| HSTS trên HTTPS, đổi session id sau đăng nhập | CSP, HSTS cho subdomain |

::::deep[Cấu hình SecurityFilterChain đầy đủ]
```java
@Configuration
@EnableMethodSecurity
class SecurityConfig {
    @Bean
    SecurityFilterChain app(HttpSecurity http) throws Exception {
        return http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/", "/login", "/css/**", "/actuator/health").permitAll()
                .requestMatchers("/admin/**").hasRole("ADMIN")
                .requestMatchers("/api/**").authenticated()
                .anyRequest().denyAll())                                   // deny-by-default
            .headers(h -> h
                .contentSecurityPolicy(csp -> csp.policyDirectives(
                    "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"))
                .httpStrictTransportSecurity(hsts -> hsts.includeSubDomains(true).maxAgeInSeconds(31_536_000))
                .frameOptions(f -> f.deny()))
            .formLogin(Customizer.withDefaults())
            .build();
    }
}
```

:::pitfall[requestMatchers được so theo thứ tự, luật đầu tiên khớp sẽ thắng]{level=mid}
Đặt `.requestMatchers("/api/**").permitAll()` trước `.requestMatchers("/api/admin/**").hasRole("ADMIN")` thì luật admin không bao giờ được xét, và `/api/admin/users` mở cho mọi người. Viết từ cụ thể tới chung, kết thúc bằng `anyRequest().denyAll()` hoặc `.authenticated()` để endpoint mới quên khai báo không tự mở.
:::
::::

## 8. Case study: review một controller có ba lỗ hổng

**Ý chính:** trang bình luận (`formLogin`, session cookie) có cả SQL injection, stored XSS và CSRF, ghép lại thành sâu XSS tự lan.

```java
@GetMapping("/products/{id}/comments")
String list(@PathVariable long id, @RequestParam(defaultValue = "created_at") String sort, Model model) {
    model.addAttribute("comments", jdbc.queryForList(
        "SELECT author, body FROM comment WHERE product_id = " + id + " ORDER BY " + sort));
    return "comments";            // template in body bằng th:utext để giữ xuống dòng
}
// SecurityConfig: http.csrf(c -> c.disable()) "vì form AJAX bị lỗi 403"
```

| Lỗ hổng | Vì sao | Sửa |
| --- | --- | --- |
| SQL injection qua `sort` | ghép thẳng vào `ORDER BY`, dò được `password_hash` từng ký tự | whitelist (`newest`, `oldest`, giá trị lạ trả 400), `id` bind bằng `?` |
| Stored XSS | `th:utext`: `<script>` chạy trên máy mọi người xem, kể cả admin | `th:text` + CSS `white-space: pre-line` |
| CSRF | session cookie mà tắt CSRF: trang ngoài đăng bình luận dưới tên nạn nhân | bật lại CSRF, token trong header `X-CSRF-TOKEN` |

Thêm CSP nonce và `@Size(max = 2000)`.

:::pitfall[Sửa lỗi bảo mật theo triệu chứng: tắt CSRF vì gặp 403]{level=mid}
403 nghĩa là CSRF đang **hoạt động đúng**: gắn token, đừng gỡ cơ chế bảo vệ.
:::

::::deep[Mẫu "tắt bảo vệ vì gặp lỗi"]
Gốc của cả ba lỗ hổng: gỡ hoặc bỏ qua cơ chế bảo vệ. Mẫu này lặp lại: tắt kiểm chứng chỉ vì lỗi PKIX, CORS `*` vì lỗi preflight. Mọi dòng tắt cơ chế bảo vệ phải có lý do kỹ thuật cụ thể, và nên bị luật static analysis chặn.
::::
## Bài tập

### Bài 1: Endpoint tìm kiếm user an toàn

Đề: tìm user theo chuỗi con của username, sắp xếp theo tên hoặc ngày tạo, tăng hoặc giảm, dùng JDBC; chống injection ở cả điều kiện lẫn sắp xếp và xử lý đúng `%`, `_` người dùng nhập.

::::deep[Lời giải bài 1]
```java
static String escapeLike(String s) {
    return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
}

static List<String> search(Connection c, String term, String sort, String dir) throws SQLException {
    String sql = "SELECT username FROM users WHERE username LIKE ? ESCAPE '\\'" + orderBy(sort, dir);
    List<String> out = new ArrayList<>();
    try (PreparedStatement ps = c.prepareStatement(sql)) {
        ps.setString(1, "%" + escapeLike(term) + "%");
        try (ResultSet rs = ps.executeQuery()) { while (rs.next()) out.add(rs.getString(1)); }
    }
    return out;
}
```

Chạy trên H2: `search("an", "name", "desc")` trả `[anh, an_nguyen]`; `search("_", ...)` trả `[an_nguyen]`; `sort = "username; DROP TABLE users"` bị từ chối (controller trả 400). Senior thêm: giới hạn độ dài `term` và `LIMIT`.
::::

### Bài 2: Chống replay cho API đối tác

Đề: đối tác gọi `POST /partner/orders` có chữ ký HMAC; request bị bắt không gửi lại được, request bị sửa hay quá cũ bị từ chối.

::::deep[Lời giải bài 2]
Lời giải là hàm `verify` ở mục 1.3; bốn ca chạy cho đúng `ACCEPT`, `replayed nonce`, `bad signature`, `stale timestamp`. Production: mỗi đối tác một khoá có `key_id` trong header để xoay khoá không gián đoạn.
::::

## Ghi nhớ

- [ ] Chống replay: kiểm timestamp → chữ ký → nonce.
- [ ] Đã dùng `PreparedStatement` vẫn phải whitelist `ORDER BY`, tên cột.
- [ ] `HttpOnly` không chặn XSS; encode lúc xuất + CSP nonce.
- [ ] Chỉ tắt CSRF khi thuần bearer token.
- [ ] DDoS: L3/L4 giao nhà cung cấp; L7 rate limit trước khi băm mật khẩu.
- [ ] OWASP Top 10 nâng nhận thức; ASVS là chuẩn kiểm tra.

Đọc thêm cho thời AI: [Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm), khi input không tin cậy đi vào một LLM có tool.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| man-in-the-middle | /ˌmæn ɪn ðə ˈmɪd.əl/ | kẻ đứng giữa | "TLS with proper certificate validation defeats a man-in-the-middle." |
| mutual TLS | /ˈmjuː.tʃu.əl tiː el es/ | TLS hai chiều | "Partners authenticate with mutual TLS and sign every request." |
| replay attack | /ˈriː.pleɪ əˈtæk/ | tấn công phát lại | "A signature alone doesn't stop a replay attack." |
| parameterized query | /pəˈræm.ə.tə.raɪzd ˈkwɪr.i/ | truy vấn tham số hoá | "Parameterized queries keep data from being parsed as SQL." |
| output encoding | /ˈaʊt.pʊt ɪnˈkoʊ.dɪŋ/ | mã hoá ký tự khi xuất | "We prevent XSS with context-aware output encoding." |
| Content Security Policy | /ˈkɑːn.tent sɪˈkjʊr.ə.ti ˈpɑː.lə.si/ | chính sách nguồn nội dung | "A nonce-based CSP is our second line of defense." |
| SameSite attribute | /ˈseɪm.saɪt ˈæt.rɪ.bjuːt/ | thuộc tính SameSite | "SameSite=Lax helps, but we still keep CSRF tokens." |
| rate limiting | /reɪt ˈlɪm.ɪ.tɪŋ/ | giới hạn tần suất | "We rate-limit per IP at the edge and per API key in the app." |
