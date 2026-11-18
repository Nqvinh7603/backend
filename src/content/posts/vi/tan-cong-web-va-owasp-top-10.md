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

Phần lớn lỗ hổng web đến từ chỗ code **tin nhầm**: tin chuỗi người dùng gửi chỉ là dữ liệu (SQL injection, XSS), tin request mang cookie là do người dùng chủ động gửi (CSRF), tin đường truyền không ai đứng giữa (MITM), tin traffic luôn bình thường (DDoS). Bài này đi qua năm kiểu tấn công đó (cơ chế, phòng thủ, lỗi hay gặp), rồi OWASP Top 10, cấu hình nền Spring Security 6 và một case study review controller.

Nên đọc [phần 1](/posts/ma-hoa-hash-va-chu-ky-so) trước về HMAC và TLS. Code JDBC đã chạy với JDK 21 trên H2; cấu hình Spring Security viết theo API bản 6, chưa chạy trong ứng dụng thật.

## 1. Man-in-the-middle

### 1.1. Cơ chế và HTTPS bảo vệ tới đâu

Kẻ tấn công đứng giữa hai bên (Wi-Fi công cộng, DNS bị đầu độc, proxy) để đọc hoặc sửa traffic. TLS chống việc này nếu client thật sự kiểm chứng chỉ. Slide ghi rằng giữa hai backend thì "HTTPS hoàn toàn không an toàn"; câu này nói quá. Rủi ro thật nằm ở chỗ khác: code tắt kiểm chứng chỉ, TLS bị **kết thúc ở giữa** (load balancer, gateway giải mã rồi chuyển tiếp), và TLS chỉ xác thực **server**.

### 1.2. Giữa hai backend: mTLS hay ký request

Gọi API đối tác thì câu hỏi là "**ai** đang gọi tôi, nội dung có bị sửa qua các proxy không". Có hai cơ chế: **mTLS** (client cũng trình chứng chỉ) và **ký request** (HMAC hoặc chữ ký số trên chuỗi chuẩn hoá gồm method, path, timestamp, nonce, body), như cổng thanh toán kiểu VNPay ([bài tích hợp VNPay](/posts/tich-hop-cong-thanh-toan-vnpay)).

:::tradeoff[mTLS hay ký request bằng HMAC cho API giữa hai backend]{level=senior}
- **mTLS**: không sửa code nghiệp vụ, khoá riêng không rời client, thu hồi qua CA. Nhưng chỉ bảo vệ **từng chặng** TLS: qua load balancer kết thúc TLS thì app phải tin header do proxy gắn. Vận hành CA và xoay chứng chỉ tốn công.
- **Ký request**: chữ ký đi cùng nội dung từ đầu tới cuối, sống sót qua proxy, lưu được làm bằng chứng. Đổi lại phải thống nhất cách chuẩn hoá chuỗi ký và tự chống replay.
- Đối tác tài chính thường đòi cả hai. Nội bộ cluster thì service mesh cấp mTLS tự động là rẻ nhất.
:::

### 1.3. Chống replay

Chữ ký **không** chứng minh đây là lần đầu request được gửi. Slide đề xuất "request id"; chưa đủ vì server phải nhớ mọi id mãi mãi. Cách chuẩn: đưa **timestamp** vào phần được ký và từ chối request lệch quá một cửa sổ (5 phút), đưa **nonce** vào phần được ký và nhớ nonce đã thấy **trong cửa sổ đó**.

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

:::pitfall[Ghi nonce trước khi kiểm chữ ký cho phép kẻ tấn công đốt nonce của người khác]{level=senior}
Nếu server ghi nonce vào kho "đã thấy" trước khi kiểm chữ ký, kẻ tấn công gửi request rác mang nonce mà client thật sắp dùng, và request thật bị từ chối. Thứ tự đúng: kiểm timestamp (rẻ), kiểm chữ ký bằng so sánh thời gian hằng, rồi mới ghi nonce bằng thao tác nguyên tử (`putIfAbsent`, `SET NX`).
:::

## 2. SQL injection

### 2.1. Cơ chế

Ví dụ trong slide là màn đăng nhập ghép username và password thẳng vào câu SQL. Nhập username `' OR 1=1 --`: dấu nháy đóng chuỗi, `OR 1=1` luôn đúng, `--` biến phần kiểm password thành comment. Chạy trên H2 với 4 user: bản ghép chuỗi đếm được 4 dòng (đăng nhập thành công), bản `PreparedStatement` đếm được 0.

Bản chất: **dữ liệu bị diễn giải thành code**, vì giá trị đã bị trộn vào chuỗi trước khi tới parser. Hậu quả còn có `UNION SELECT` đọc bảng khác và blind injection dò từng bit qua thời gian phản hồi.

### 2.2. Phòng thủ chính: tách code và dữ liệu

`PreparedStatement` gửi câu SQL có `?` và giá trị **riêng rẽ**: database parse câu trước, giá trị chỉ được gắn vào như dữ liệu. Trong Spring: `JdbcTemplate` với `?`, `NamedParameterJdbcTemplate`, JPQL với `:param`, Criteria API, derived query đều bind tham số. Injection vẫn xảy ra khi ghép chuỗi vào JPQL hay native query, hoặc dựng `ORDER BY`, tên cột từ input.

:::pitfall[Tên cột và chiều sắp xếp không bind được bằng tham số]{level=mid}
Placeholder `?` chỉ thay **giá trị**, không thay định danh (tên cột, tên bảng) hay từ khoá (`ASC`/`DESC`). Vì vậy tham số `sort` hay bị ghép thẳng vào `ORDER BY`, và đó là chỗ injection sống sót lâu nhất trong code "đã dùng PreparedStatement hết". Cách đúng: ánh xạ qua whitelist (`name` → `username`, `created` → `created_at`), giá trị lạ trả 400, chiều sắp xếp chỉ nhận hai giá trị.
:::

```java
static final Map<String, String> SORTABLE = Map.of("name", "username", "created", "created_at");

static String orderBy(String sort, String dir) {
    String column = SORTABLE.get(sort);
    if (column == null) throw new IllegalArgumentException("unsupported sort: " + sort);
    return " ORDER BY " + column + ("desc".equalsIgnoreCase(dir) ? " DESC" : " ASC");
}
```

:::pitfall[Tham số LIKE đã bind vẫn mang ký tự đại diện của người dùng]{level=mid}
`WHERE username LIKE ?` với `"%" + term + "%"` không bị injection, nhưng `term = "_"` khớp mọi username, `%` khớp tất cả: kết quả sai và một lần quét toàn bảng do người dùng điều khiển. Escape `\`, `%`, `_` rồi khai báo `ESCAPE '\'`; trong demo, tìm `_` sau khi escape chỉ trả `an_nguyen`. `%term%` không dùng được B-tree index, bảng lớn cần `pg_trgm` hoặc full-text search.
:::

Phòng thủ bổ sung: validate input theo whitelist (Bean Validation) như một lớp phụ; tài khoản DB của app **quyền tối thiểu** (không DDL, không superuser, migration chạy bằng tài khoản khác); không trả lỗi SQL thô ra client ([xử lý lỗi Spring Boot](/posts/xu-ly-loi-spring-boot)).

:::til[Second-order SQL injection: dữ liệu sạch lúc lưu, độc lúc dùng]{level=mid}
Username `admin'--` được lưu an toàn bằng `PreparedStatement`. Vài tháng sau, một job báo cáo đọc nó từ DB và **ghép** vào câu SQL khác vì "dữ liệu từ DB của mình thì tin được". Quy tắc: mọi giá trị vào câu SQL đều bind, bất kể đến từ request, DB, file hay queue.
:::

## 3. XSS (cross-site scripting)

### 3.1. Cơ chế

XSS là injection vào **trình duyệt**: trang tin cậy trả về script do kẻ tấn công viết, trình duyệt nạn nhân chạy nó với đủ quyền của origin đó. Ba biến thể: **stored** (script lưu trong DB, hiện cho mọi người xem, nguy hiểm nhất), **reflected** (script trong tham số URL được phản chiếu vào trang), **DOM-based** (JavaScript phía client gán dữ liệu vào `innerHTML`).

Slide nói mục tiêu là đánh cắp session cookie. Chưa đủ: script **làm được mọi thứ người dùng làm được** và đọc được token trong `localStorage`.

:::pitfall[Cookie HttpOnly không chặn được XSS, chỉ chặn việc đọc cookie]{level=mid}
`HttpOnly` làm `document.cookie` không thấy session cookie, nên script độc không gửi cookie đi được. Nhưng script vẫn gọi `fetch('/api/transfer', {method: 'POST', credentials: 'include'})` và trình duyệt tự gắn cookie. HttpOnly vẫn nên bật (tốt hơn token trong `localStorage`), nhưng phòng XSS phải là output encoding và CSP.
:::

### 3.2. Phòng thủ chính: encode theo ngữ cảnh khi xuất

Dữ liệu được encode **lúc xuất**, theo **ngữ cảnh** nó được chèn vào, không phải "lọc ký tự nguy hiểm lúc nhập".

| Ngữ cảnh | Ví dụ | Encode |
| --- | --- | --- |
| Nội dung HTML | `<p>${comment}</p>` | `<` → `&lt;`, `&` → `&amp;`, nháy → entity |
| JavaScript | `<script>var x = '${v}'</script>` | tránh hẳn, truyền qua `data-*` hoặc JSON |
| URL | `<a href="${url}">` | `URLEncoder` cho giá trị, cấm scheme `javascript:` |

Thymeleaf `th:text` escape sẵn, `th:utext` thì không; React escape trừ `dangerouslySetInnerHTML`. HTML do người dùng soạn phải qua **sanitizer theo allowlist** (OWASP Java HTML Sanitizer, jsoup `Safelist`).

### 3.3. Content Security Policy

CSP là header cho trình duyệt biết script nào được chạy, lớp thứ hai khi encoding sót. Slide mô tả CSP là danh sách URL được phép; đó là kiểu cũ, dễ bị vượt qua. Kiểu khuyến nghị hiện nay là **strict CSP** dựa trên nonce:

```text
Content-Security-Policy: script-src 'nonce-R4nd0mPerResponse' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

Mỗi response sinh nonce mới, gắn vào header và thuộc tính `nonce` của các thẻ `<script>` hợp lệ; script inline do kẻ tấn công chèn không có nonce nên không chạy.

:::tradeoff[CSP allowlist theo domain hay strict CSP dựa trên nonce]{level=senior}
- **Allowlist theo domain**: dễ viết, nhưng bị vượt qua nếu domain được phép có JSONP hay thư viện có gadget.
- **Nonce + `strict-dynamic`**: chặn mọi script inline không có nonce. Đổi lại server sinh nonce mỗi response; trang cache tĩnh trên CDN thì dùng hash `'sha256-...'`.
:::

## 4. CSRF (cross-site request forgery)

### 4.1. Cơ chế

CSRF lợi dụng việc **trình duyệt tự gắn cookie** vào mọi request tới một domain, bất kể request được tạo từ trang nào.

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

Kẻ tấn công không đọc được response, chỉ cần request **có tác dụng phụ**, và chỉ thành công khi xác thực dựa trên thứ trình duyệt tự gửi (cookie, Basic auth). API dùng `Authorization: Bearer` do JavaScript tự gắn thì trang khác không giả được.

### 4.2. Phòng thủ

- **GET không thay đổi trạng thái** (slide gọi là "stateless GET"): nếu `GET /delete?id=5` xoá dữ liệu, một thẻ `<img>` là đủ.
- **SameSite cookie**: `Lax` (mặc định của Chrome) không gửi cookie trong POST từ site khác; `Strict` chặn cả khi bấm link.
- **CSRF token**: token ngẫu nhiên gắn với session (synchronizer) hoặc nằm trong cookie và được gửi lại trong header (double-submit); trang độc không đọc được token.
- **Lớp phụ**: kiểm header `Origin`, và hỏi lại mật khẩu hoặc OTP cho thao tác nhạy cảm như slide gợi ý.

:::tradeoff[Chỉ dựa vào SameSite hay vẫn dùng CSRF token]{level=senior}
- **Chỉ SameSite=Lax**: không cần code thêm, chặn phần lớn CSRF kiểu form POST. Nhưng "site" tính theo eTLD+1: `evil.example.com` và `app.example.com` là **cùng site**, nên subdomain bị chiếm vẫn gửi được cookie; GET có tác dụng phụ vẫn lộ; WebView cũ có thể không hỗ trợ đúng.
- **CSRF token**: chặn cả tấn công cùng site, không phụ thuộc trình duyệt. Đổi lại SPA phải lấy token và gắn vào header.
- Với session cookie: giữ cả hai, token là phòng thủ chính, SameSite là lớp phụ.
:::

### 4.3. Spring Security 6 và CSRF

Spring Security bật CSRF mặc định cho POST, PUT, PATCH, DELETE. Từ bản 6, token được nạp **trễ** và giá trị gửi ra được che bằng XOR (chống BREACH), nên cấu hình cho SPA khác bản 5:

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

:::pitfall[Tắt CSRF trong khi vẫn đăng nhập bằng session cookie]{level=mid}
`csrf.disable()` trong nhiều tutorial chỉ đúng khi API **thuần bearer token**. Nếu ứng dụng vẫn dùng `formLogin` hoặc lưu JWT trong cookie, trình duyệt tự gắn cookie và CSRF quay lại. Câu hỏi kiểm tra: "trình duyệt có tự gửi thứ gì để xác thực không?". Có thì giữ CSRF bật.
:::

## 5. DDoS và rate limiting

DDoS dùng **botnet** (máy tính, điện thoại, camera IoT bị chiếm) gửi traffic từ hàng nghìn IP. Slide đúng: không ngăn được, chỉ giảm nhẹ.

- **Tầng mạng (L3/L4)**: flood và khuếch đại, đo bằng Gbps tới Tbps; chỉ scrubbing của nhà cung cấp lớn (Cloudflare, AWS Shield) hấp thụ nổi. Blackhole routing làm dịch vụ bị tấn công ngừng hẳn.
- **Tầng ứng dụng (L7)**: request HTTP trông hợp lệ nhắm vào endpoint đắt (tìm kiếm, export, đăng nhập). Đây là phần backend tự lo.

Phòng thủ L7: **CDN cache** nội dung công khai; **rate limiting** ở Nginx (`limit_req`) và trong app (Bucket4j, Resilience4j, Redis) bằng token bucket hoặc sliding window, trả `429` kèm `Retry-After`; **giới hạn mọi thứ client điều khiển** (kích thước body, `size` phân trang tối đa, độ dài chuỗi tìm kiếm); **timeout và bulkhead** để một endpoint bị dội không ăn hết thread ([web và REST API](/posts/web-va-rest-api)).

:::pitfall[Endpoint đăng nhập là mục tiêu DoS rẻ nhất vì băm mật khẩu cố ý chậm]{level=senior}
Bcrypt hay Argon2 được chỉnh để mỗi lần băm tốn cỡ 100 ms CPU, tốt khi chống dò mật khẩu offline, nhưng 100 request đăng nhập rác mỗi giây là ăn trọn 10 core. Phòng: rate limit theo IP **và** theo username trước khi băm, CAPTCHA sau vài lần sai, pool thread riêng cho xác thực, và vẫn băm một hash giả khi user không tồn tại để thời gian phản hồi không lộ user nào có thật.
:::

:::tradeoff[Rate limit theo IP hay theo người dùng/API key]{level=mid}
- **Theo IP**: áp được cho request chưa xác thực, làm ngay ở Nginx. Nhưng nhiều người sau một NAT (công ty, CGNAT di động) bị chặn oan, còn botnet chia nhỏ qua hàng chục nghìn IP.
- **Theo user/API key**: công bằng, gắn với gói dịch vụ. Chỉ dùng được sau xác thực, cần bộ đếm dùng chung (Redis).
- Thực tế dùng cả hai: IP ở cửa vào cho endpoint công khai, user/key trong app.
:::

## 6. OWASP Top 10 ánh xạ sang Java/Spring

Slide không nhắc OWASP Top 10 nhưng phỏng vấn thì hay hỏi. Bản 2021 kèm kiểm soát ở backend:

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

Bản 2025 đã ra: theo mình nắm được, Broken Access Control vẫn đứng đầu (gộp cả SSRF) và chuỗi cung ứng phần mềm có mục riêng; nên đối chiếu trên owasp.org trước khi trích dẫn.

:::til[OWASP Top 10 là tài liệu nâng nhận thức, ASVS mới là chuẩn kiểm tra]{level=mid}
Top 10 xếp hạng các **nhóm rủi ro** phổ biến để nâng nhận thức; "đã xử lý xong Top 10" không có nghĩa ứng dụng an toàn. Danh sách yêu cầu kiểm tra được là **ASVS** (Application Security Verification Standard): ba mức, vài trăm yêu cầu cụ thể như "mọi truy vấn tham số hoá", "cookie phiên có Secure và HttpOnly".
:::

## 7. Spring Security 6: cấu hình nền

Spring Security 6 (Spring Boot 3) đã xoá `WebSecurityConfigurerAdapter`; cấu hình bằng bean `SecurityFilterChain` với lambda DSL:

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

Mặc định Spring Security đã bật CSRF, `nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store`, HSTS trên HTTPS và đổi session id sau đăng nhập. Việc chính là **đừng tắt** chúng.

:::pitfall[requestMatchers được so theo thứ tự, luật đầu tiên khớp sẽ thắng]{level=mid}
Đặt `.requestMatchers("/api/**").permitAll()` trước `.requestMatchers("/api/admin/**").hasRole("ADMIN")` thì luật admin không bao giờ được xét và `/api/admin/users` mở cho mọi người. Viết từ cụ thể tới chung, kết thúc bằng `anyRequest().denyAll()` hoặc `.authenticated()` để endpoint mới quên khai báo không tự mở.
:::

## 8. Case study: review một controller có ba lỗ hổng

Trang bình luận sản phẩm, đăng nhập bằng `formLogin` (session cookie). Code gửi lên review (rút gọn):

```java
@GetMapping("/products/{id}/comments")
String list(@PathVariable long id, @RequestParam(defaultValue = "created_at") String sort, Model model) {
    model.addAttribute("comments", jdbc.queryForList(
        "SELECT author, body FROM comment WHERE product_id = " + id + " ORDER BY " + sort));
    return "comments";            // template in body bằng th:utext để giữ xuống dòng
}
// SecurityConfig: http.csrf(c -> c.disable()) "vì form AJAX bị lỗi 403"
```

**Phát hiện**:

1. **SQL injection qua `sort`**: một biểu thức `CASE WHEN (SELECT substr(password_hash,1,1) FROM users ...) = '$' THEN author ELSE body END` dò dữ liệu từng ký tự qua thứ tự kết quả.
2. **Stored XSS**: `body` hiển thị bằng `th:utext`, bình luận chứa `<script>` chạy trên trình duyệt mọi người xem, kể cả admin.
3. **CSRF**: session cookie mà CSRF tắt, trang ngoài đăng bình luận dưới tên nạn nhân. Ghép với lỗi 2 thành sâu XSS tự lan.

**Sửa**: `sort` qua whitelist (`newest`, `oldest`, giá trị lạ trả 400), `id` bind bằng `?`; `th:text` với CSS `white-space: pre-line`; bật lại CSRF, gửi token trong header `X-CSRF-TOKEN`; thêm CSP nonce và `@Size(max = 2000)`.

:::pitfall[Sửa lỗi bảo mật theo triệu chứng: tắt CSRF vì gặp 403]{level=mid}
Trong case study, CSRF bị tắt vì một request AJAX bị 403, tức là cơ chế bảo vệ đang **hoạt động đúng** và người sửa gỡ nó thay vì gắn token. Mẫu này lặp lại: tắt kiểm chứng chỉ vì lỗi PKIX, CORS `*` vì lỗi preflight. Khi review, mọi dòng tắt cơ chế bảo vệ phải có lý do kỹ thuật cụ thể và nên bị chặn bởi luật static analysis.
:::

## Bài tập

### Bài 1: Endpoint tìm kiếm user an toàn

Đề (diễn giải): tìm user theo chuỗi con của username, sắp xếp theo tên hoặc ngày tạo, tăng hoặc giảm, dùng JDBC; chống injection ở cả điều kiện lẫn sắp xếp và xử lý đúng `%`, `_` người dùng nhập.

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

### Bài 2: Chống replay cho API đối tác

Đề: đối tác gọi `POST /partner/orders` có chữ ký HMAC; request bị bắt không gửi lại được, request bị sửa hay quá cũ bị từ chối. Lời giải là hàm `verify` ở mục 1.3; bốn ca chạy cho đúng `ACCEPT`, `replayed nonce`, `bad signature`, `stale timestamp`. Production: mỗi đối tác một khoá có `key_id` trong header để xoay khoá không gián đoạn.

## Câu hỏi phỏng vấn

### Junior

:::interview[SQL injection là gì và cách phòng chính?]{level=junior}
Input người dùng ghép vào câu SQL bị database hiểu thành code, ví dụ `' OR 1=1 --` vượt qua đăng nhập. Phòng chính là tham số hoá (`PreparedStatement`, tham số có tên trong JPA): câu SQL được parse trước, giá trị chỉ là dữ liệu. Bổ sung: whitelist cột sắp xếp, tài khoản DB quyền tối thiểu.
:::

:::interview[XSS khác CSRF thế nào?]{level=junior}
XSS chạy script của kẻ tấn công trong trang tin cậy, nên đọc và làm được mọi thứ người dùng làm. CSRF lừa trình duyệt gửi request có tác dụng phụ nhờ cookie tự gắn, không đọc được response. Phòng XSS bằng output encoding và CSP, CSRF bằng token và SameSite. Có XSS thì CSRF token vô dụng vì script đọc được token.
:::

:::interview[Vì sao không dùng GET cho thao tác thay đổi dữ liệu?]{level=junior}
Một thẻ `<img src="/delete?id=5">` trên trang bất kỳ là đủ gây CSRF, SameSite=Lax vẫn gửi cookie cho điều hướng GET, Spring Security không đòi CSRF token cho GET, và tham số GET nằm trong log.
:::

### Mid

:::interview[Đã dùng PreparedStatement hết rồi, SQL injection còn có thể xảy ra ở đâu?]{level=mid}
Ở chỗ không bind được: `ORDER BY`, tên cột, tên bảng ghép từ input; JPQL hoặc native query ghép chuỗi; SQL động trong stored procedure; second-order khi dữ liệu đọc từ DB được ghép vào câu khác. Xử lý: whitelist định danh, bind mọi giá trị bất kể nguồn.
:::

:::interview[Khi nào được phép tắt CSRF trong Spring Security?]{level=mid}
Khi trình duyệt không tự gửi credential nào: chỉ `Authorization: Bearer` do client gắn, không session cookie, không token trong cookie. Có `formLogin` hoặc JWT trong cookie thì giữ CSRF; SPA dùng `CookieCsrfTokenRepository` và gửi token trong header.
:::

:::interview[CSP là gì, cấu hình thế nào cho hiệu quả?]{level=mid}
Header cho trình duyệt biết được chạy script từ đâu, lớp thứ hai cho XSS. Allowlist theo domain dễ bị vượt qua, nên dùng `script-src 'nonce-...' 'strict-dynamic'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors` chống clickjacking. Bật Report-Only trước.
:::

### Senior

:::interview[Chống replay cho webhook hay API đối tác thế nào?]{level=senior}
Chữ ký không chống replay. Ký cả timestamp và nonce; từ chối timestamp lệch quá cửa sổ, nhớ nonce trong cửa sổ đó bằng thao tác nguyên tử (Redis `SET NX EX`), kiểm chữ ký trước khi ghi nonce. Ở tầng nghiệp vụ thêm idempotency theo mã giao dịch.
:::

:::interview[Thiết kế phòng thủ DDoS cho một API công khai thế nào?]{level=senior}
L3/L4 giao cho nhà cung cấp scrubbing hoặc CDN. L7: cache nội dung công khai; rate limit theo IP ở cửa vào và theo user/API key trong app; giới hạn body, page size; endpoint đắt chạy bất đồng bộ có quota; timeout và bulkhead; autoscale có trần; dashboard tỉ lệ 429 và runbook khẩn cấp.
:::

:::interview[Bạn review một PR tắt CSRF, đặt CORS `*` và thêm `th:utext`. Bạn nói gì?]{level=senior}
Mỗi dòng gỡ một cơ chế bảo vệ. CSRF chỉ tắt được nếu API thuần bearer token. CORS `*` mở API cho mọi origin, cần danh sách origin cụ thể. `th:utext` với dữ liệu người dùng là stored XSS. Ba lỗi ghép lại thành sâu XSS tự lan. Đề xuất test bảo mật trong CI và luật static analysis chặn các mẫu này.
:::

:::interview[OWASP Top 10 2021 có những gì và áp dụng vào dự án Spring ra sao?]{level=senior}
Broken Access Control, Cryptographic Failures, Injection, Insecure Design, Security Misconfiguration, Vulnerable Components, Authentication Failures, Integrity Failures, Logging and Monitoring Failures, SSRF. Áp dụng: deny-by-default và kiểm quyền sở hữu, bind tham số, quét dependency trong CI, không lộ actuator, log sự kiện bảo mật, whitelist host cho URL người dùng đưa. Yêu cầu kiểm tra được thì dùng ASVS.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| man-in-the-middle | /ˌmæn ɪn ðə ˈmɪd.əl/ | kẻ đứng giữa | "TLS with proper certificate validation defeats a man-in-the-middle." |
| mutual TLS | /ˈmjuː.tʃu.əl tiː el es/ | TLS hai chiều | "Partners authenticate with mutual TLS and sign every request." |
| replay attack | /ˈriː.pleɪ əˈtæk/ | tấn công phát lại | "A signature alone doesn't stop a replay attack." |
| parameterized query | /pəˈræm.ə.tə.raɪzd ˈkwɪr.i/ | truy vấn tham số hoá | "Parameterized queries keep data from being parsed as SQL." |
| allowlist | /əˈlaʊ.lɪst/ | danh sách cho phép | "Sort columns go through an allowlist; anything else is a 400." |
| output encoding | /ˈaʊt.pʊt ɪnˈkoʊ.dɪŋ/ | mã hoá ký tự khi xuất | "We prevent XSS with context-aware output encoding." |
| Content Security Policy | /ˈkɑːn.tent sɪˈkjʊr.ə.ti ˈpɑː.lə.si/ | chính sách nguồn nội dung | "A nonce-based CSP is our second line of defense." |
| SameSite attribute | /ˈseɪm.saɪt ˈæt.rɪ.bjuːt/ | thuộc tính SameSite | "SameSite=Lax helps, but we still keep CSRF tokens." |
| rate limiting | /reɪt ˈlɪm.ɪ.tɪŋ/ | giới hạn tần suất | "We rate-limit per IP at the edge and per API key in the app." |
| deny by default | /dɪˈnaɪ baɪ dɪˈfɔːlt/ | mặc định từ chối | "The filter chain ends with deny by default." |

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
