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

Phần lớn lỗ hổng web đến từ chỗ code **tin nhầm**: tin input chỉ là dữ liệu (SQL injection, XSS), tin cookie là người dùng chủ động gửi (CSRF), tin không ai đứng giữa (MITM), tin traffic luôn bình thường (DDoS). Đọc xong, bạn giải thích được cơ chế và cách phòng năm kiểu tấn công này, ánh xạ OWASP Top 10 sang Spring Security 6 và review được một controller có lỗ hổng. Nên đọc [phần 1](/posts/ma-hoa-hash-va-chu-ky-so) trước về HMAC và TLS (code JDBC đã chạy với JDK 21 trên H2; cấu hình Spring Security 6 chưa chạy trong ứng dụng thật).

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

**Ý chính:** TLS chống người đứng giữa nếu client kiểm chứng chỉ. Giữa hai backend, câu hỏi thật là "ai đang gọi tôi, nội dung có bị sửa qua proxy không": dùng mTLS hoặc ký request, kèm chống replay.

### 1.1. Cơ chế và HTTPS bảo vệ tới đâu

Kẻ tấn công đứng giữa (Wi-Fi công cộng, DNS bị đầu độc, proxy) đọc hoặc sửa traffic. Slide ghi giữa hai backend thì "HTTPS hoàn toàn không an toàn"; câu này nói quá. Rủi ro thật:

- Code **tắt kiểm chứng chỉ**.
- TLS **kết thúc ở giữa**: load balancer, gateway giải mã rồi chuyển tiếp.
- TLS chỉ xác thực **server**, không biết client là ai.

### 1.2. Giữa hai backend: mTLS hay ký request

- **mTLS** (mutual TLS — client cũng trình chứng chỉ).
- **Ký request**: HMAC hoặc chữ ký số trên chuỗi chuẩn hoá (method, path, timestamp, nonce, body), như cổng thanh toán VNPay ([bài tích hợp VNPay](/posts/tich-hop-cong-thanh-toan-vnpay)).

### 1.3. Chống replay

Replay (phát lại) là bắt một request hợp lệ rồi gửi lại y nguyên; chữ ký **không** chặn được. Slide đề xuất "request id"; chưa đủ, vì server phải nhớ mọi id mãi mãi.

Cách chuẩn, ký cả hai:

- **Timestamp**: từ chối request lệch quá một cửa sổ (5 phút).
- **Nonce** (số dùng một lần): chỉ cần nhớ nonce đã thấy **trong cửa sổ đó**.

::::deep[So sánh mTLS với ký request, code hàm verify và bốn ca chạy]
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

:::pitfall[Ghi nonce trước khi kiểm chữ ký cho phép kẻ tấn công đốt nonce của người khác]{level=senior}
Ghi nonce trước khi kiểm chữ ký thì kẻ tấn công gửi request rác mang nonce client thật sắp dùng, và request thật bị từ chối. Thứ tự đúng: kiểm timestamp (rẻ), kiểm chữ ký bằng so sánh thời gian hằng, rồi mới ghi nonce bằng thao tác nguyên tử (`putIfAbsent`, `SET NX`).
:::

## 2. SQL injection

**Ý chính:** dữ liệu bị trộn vào chuỗi SQL nên parser hiểu nó thành code. Phòng chính là bind tham số; chỗ không bind được (tên cột, `ORDER BY`) dùng whitelist.

### 2.1. Cơ chế

Slide lấy ví dụ màn đăng nhập ghép username và password vào câu SQL. Nhập username `' OR 1=1 --`:

- dấu nháy đóng chuỗi;
- `OR 1=1` luôn đúng;
- `--` biến phần kiểm password thành comment.

Trên H2 với 4 user: ghép chuỗi đếm 4 dòng (đăng nhập được), `PreparedStatement` đếm 0. Ngoài ra còn `UNION SELECT` đọc bảng khác, blind injection dò từng bit qua thời gian phản hồi.

### 2.2. Phòng thủ chính: tách code và dữ liệu

`PreparedStatement` gửi câu SQL có `?` và giá trị **riêng rẽ**: database parse câu trước, giá trị chỉ là dữ liệu. Như mẫu đơn in sẵn: viết gì vào ô trống cũng không sửa được mẫu.

- **Đã bind sẵn**: `JdbcTemplate` với `?`, `NamedParameterJdbcTemplate`, JPQL `:param`, Criteria API, derived query.
- **Vẫn bị injection** khi ghép chuỗi vào JPQL, native query, `ORDER BY`, tên cột, kể cả giá trị đọc từ DB. Stored procedure cũng vậy nếu bên trong ghép chuỗi thành dynamic SQL ([stored procedure, function và trigger](/posts/stored-procedure-function-va-trigger)).
- Lớp phụ: tài khoản DB quyền tối thiểu, không trả lỗi SQL thô.

:::pitfall[Tên cột và chiều sắp xếp không bind được bằng tham số]{level=mid}
`?` chỉ thay **giá trị**, không thay định danh (tên cột, bảng) hay từ khoá (`ASC`/`DESC`). Nên `sort` hay bị ghép thẳng vào `ORDER BY`: chỗ injection sống lâu nhất trong code "đã dùng PreparedStatement hết". Cách đúng: whitelist (`name` → `username`, `created` → `created_at`), giá trị lạ trả 400, chiều sắp xếp chỉ nhận hai giá trị.
:::

```java
static final Map<String, String> SORTABLE = Map.of("name", "username", "created", "created_at");

static String orderBy(String sort, String dir) {
    String column = SORTABLE.get(sort);
    if (column == null) throw new IllegalArgumentException("unsupported sort: " + sort);
    return " ORDER BY " + column + ("desc".equalsIgnoreCase(dir) ? " DESC" : " ASC");
}
```

::::deep[Phòng thủ bổ sung và chỗ injection khó thấy: second-order, LIKE, ORDER BY]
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

**Ý chính:** XSS là injection vào trình duyệt: trang tin cậy trả về script của kẻ tấn công. Phòng chính là encode theo ngữ cảnh lúc xuất; CSP là lớp thứ hai.

### 3.1. Cơ chế

Ba biến thể:

- **Stored**: lưu trong DB, hiện cho mọi người xem. Nguy hiểm nhất.
- **Reflected**: nằm trong tham số URL, được phản chiếu vào trang.
- **DOM-based**: JavaScript phía client gán dữ liệu vào `innerHTML`.

Slide nói mục tiêu là trộm session cookie. Chưa đủ: script chạy với quyền của origin, **làm được mọi thứ người dùng làm**, đọc được token trong `localStorage`.

:::pitfall[Cookie HttpOnly không chặn được XSS, chỉ chặn việc đọc cookie]{level=mid}
`HttpOnly` giấu session cookie khỏi `document.cookie`. Nhưng script vẫn gọi `fetch('/api/transfer', {method: 'POST', credentials: 'include'})` và trình duyệt tự gắn cookie. Vẫn nên bật (tốt hơn token trong `localStorage`), nhưng phòng XSS phải là output encoding và CSP.
:::

### 3.2. Phòng thủ chính: encode theo ngữ cảnh khi xuất

Không "lọc ký tự nguy hiểm lúc nhập": lúc nhập chưa biết dữ liệu sẽ nằm trong HTML, JavaScript hay URL.

| Ngữ cảnh | Ví dụ | Encode |
| --- | --- | --- |
| Nội dung HTML | `<p>${comment}</p>` | `<` → `&lt;`, `&` → `&amp;`, nháy → entity |
| JavaScript | `<script>var x = '${v}'</script>` | tránh hẳn, truyền qua `data-*` hoặc JSON |
| URL | `<a href="${url}">` | `URLEncoder` cho giá trị, cấm scheme `javascript:` |

- Thymeleaf `th:text` escape sẵn, `th:utext` thì không. React escape trừ `dangerouslySetInnerHTML`.
- HTML do người dùng soạn phải qua **sanitizer theo allowlist** (OWASP Java HTML Sanitizer, jsoup `Safelist`).
- File upload cũng là kênh tấn công: file HTML/SVG mở cùng origin thành XSS, tên file gốc ghép vào đường dẫn thành path traversal; cách kiểm magic bytes, tự đặt tên và trả file an toàn có ở [upload file trong Spring MVC](/posts/upload-file-spring-mvc).

### 3.3. Content Security Policy

CSP (Content Security Policy) là header báo trình duyệt script nào được chạy. Slide mô tả nó là danh sách URL được phép: kiểu cũ. Nên dùng **strict CSP** dựa trên nonce:

```text
Content-Security-Policy: script-src 'nonce-R4nd0mPerResponse' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

Mỗi response sinh nonce mới, gắn vào header và thuộc tính `nonce` của thẻ `<script>` hợp lệ; script kẻ tấn công chèn không có nonce nên không chạy.

:::tradeoff[CSP allowlist theo domain hay strict CSP dựa trên nonce]{level=senior}
- **Allowlist theo domain**: dễ viết, nhưng bị vượt qua nếu domain được phép có JSONP hay thư viện có gadget.
- **Nonce + `strict-dynamic`**: chặn mọi script inline không nonce. Đổi lại phải sinh nonce mỗi response; trang tĩnh cache trên CDN dùng hash `'sha256-...'`.
:::

## 4. CSRF (cross-site request forgery)

**Ý chính:** trình duyệt tự gắn cookie vào mọi request tới một domain, bất kể trang nào tạo request; CSRF lợi dụng điều đó. Phòng chính là CSRF token, SameSite là lớp phụ.

### 4.1. Cơ chế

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

- Không đọc được response, chỉ cần request **có tác dụng phụ**.
- Chỉ thành công khi xác thực bằng thứ trình duyệt tự gửi (cookie, Basic auth); `Authorization: Bearer` do JavaScript gắn thì trang khác không giả được.

### 4.2. Phòng thủ

- **GET không thay đổi trạng thái** (slide gọi là "stateless GET"): nếu `GET /delete?id=5` xoá dữ liệu, một thẻ `<img>` là đủ.
- **SameSite cookie**: `Lax` (mặc định Chrome) không gửi cookie trong POST từ site khác; `Strict` chặn cả khi bấm link.
- **CSRF token**: gắn với session (synchronizer), hoặc nằm trong cookie và gửi lại trong header (double-submit). Trang độc không đọc được token.
- **Lớp phụ**: kiểm header `Origin`; hỏi lại mật khẩu/OTP cho thao tác nhạy cảm (slide).

### 4.3. Spring Security 6 và CSRF

CSRF bật mặc định cho POST, PUT, PATCH, DELETE. Từ bản 6, token được nạp **trễ** và che bằng XOR (chống BREACH), nên cấu hình SPA khác bản 5. Với form server-side, `th:action` của Thymeleaf tự chèn token ẩn; lab trang đăng nhập riêng có CSRF nằm ở [form login với Spring Security](/posts/spring-security-form-login).

::::deep[SameSite so với CSRF token, và cấu hình CSRF cho SPA]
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

:::pitfall[Tắt CSRF trong khi vẫn đăng nhập bằng session cookie]{level=mid}
`csrf.disable()` trong nhiều tutorial chỉ đúng khi API **thuần bearer token**. Còn dùng `formLogin` hoặc JWT trong cookie thì trình duyệt tự gắn cookie và CSRF quay lại. Câu hỏi kiểm tra: "trình duyệt có tự gửi thứ gì để xác thực không?". Có thì giữ CSRF bật.
:::

## 5. DDoS và rate limiting

**Ý chính:** DDoS dùng botnet (máy, điện thoại, camera IoT bị chiếm) gửi traffic từ hàng nghìn IP. Slide đúng: chỉ giảm nhẹ được; tầng mạng giao nhà cung cấp, tầng ứng dụng tự lo.

| Tầng | Kiểu tấn công | Ai lo |
| --- | --- | --- |
| Mạng (L3/L4) | flood, khuếch đại, Gbps tới Tbps | scrubbing (Cloudflare, AWS Shield); blackhole routing thì dịch vụ ngừng hẳn |
| Ứng dụng (L7) | HTTP trông hợp lệ vào endpoint đắt (tìm kiếm, export, đăng nhập) | backend |

Phòng L7:

- **CDN cache** nội dung công khai.
- **Rate limiting** ở Nginx (`limit_req`) và trong app (Bucket4j, Resilience4j, Redis), token bucket hoặc sliding window, trả `429` kèm `Retry-After` (so sánh năm thuật toán và token bucket trên Redis ở [bài rate limiting](/posts/rate-limiting-thuat-toan-va-redis)).
- **Giới hạn mọi thứ client điều khiển**: body, `size` phân trang, độ dài chuỗi tìm kiếm.
- **Endpoint đăng nhập**: rate limit trước khi băm mật khẩu, vì mỗi lần băm cố ý tốn ~100 ms CPU.
- **Timeout và bulkhead** (chia tài nguyên thành ngăn riêng) để một endpoint bị dội không ăn hết thread ([web và REST API](/posts/web-va-rest-api)).

::::deep[Endpoint đăng nhập là mục tiêu DoS rẻ; rate limit theo IP hay theo user]
:::pitfall[Endpoint đăng nhập là mục tiêu DoS rẻ nhất vì băm mật khẩu cố ý chậm]{level=senior}
Bcrypt hay Argon2 được chỉnh để mỗi lần băm tốn cỡ 100 ms CPU (chống dò offline), nên 100 request đăng nhập rác mỗi giây ăn trọn 10 core. Phòng: rate limit theo IP **và** username trước khi băm, CAPTCHA sau vài lần sai, pool thread riêng cho xác thực. Vẫn băm hash giả khi user không tồn tại, để thời gian phản hồi không lộ user có thật.
:::

:::tradeoff[Rate limit theo IP hay theo người dùng/API key]{level=mid}
- **Theo IP**: áp được cho request chưa xác thực, làm ngay ở Nginx. Nhưng nhiều người sau một NAT (công ty, CGNAT di động) bị chặn oan, còn botnet chia nhỏ qua hàng chục nghìn IP.
- **Theo user/API key**: công bằng, gắn với gói dịch vụ. Chỉ dùng được sau xác thực, cần bộ đếm dùng chung (Redis).
- Thực tế dùng cả hai: IP ở cửa vào cho endpoint công khai, user/key trong app.
:::
::::

## 6. OWASP Top 10 ánh xạ sang Java/Spring

**Ý chính:** OWASP Top 10 xếp hạng mười nhóm rủi ro web phổ biến; slide không nhắc nhưng phỏng vấn hay hỏi. Bản 2021 mở đầu bằng Broken Access Control, Cryptographic Failures, Injection.

Cách nhớ cho Spring: A01 kiểm quyền sở hữu, A03 bind tham số, A05 đừng lộ actuator, A06 quét dependency trong CI, A10 whitelist host. Một lỗi kiểm soát truy cập hay gặp là mass assignment: bind thẳng request vào entity nên client gửi thêm `role=ADMIN` là được ghi; cách chặn bằng form DTO có ở [form binding và validation trong Spring MVC](/posts/form-binding-va-validation-spring-mvc).

::::deep[Bảng đầy đủ OWASP Top 10 (2021) và kiểm soát trong Java/Spring]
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
::::

Bản 2025 đã ra: theo mình nắm được, Broken Access Control vẫn đứng đầu (gộp cả SSRF) và chuỗi cung ứng phần mềm có mục riêng; đối chiếu owasp.org trước khi trích dẫn.

:::til[OWASP Top 10 là tài liệu nâng nhận thức, ASVS mới là chuẩn kiểm tra]{level=mid}
"Xong Top 10" không có nghĩa là an toàn. Danh sách yêu cầu kiểm tra được là **ASVS** (Application Security Verification Standard): ba mức, vài trăm yêu cầu như "mọi truy vấn tham số hoá", "cookie phiên có Secure và HttpOnly".
:::

## 7. Spring Security 6: cấu hình nền

**Ý chính:** Spring Security 6 (Spring Boot 3) xoá `WebSecurityConfigurerAdapter`, cấu hình bằng bean `SecurityFilterChain` với lambda DSL. Mặc định đã khá an toàn, việc chính là **đừng tắt** chúng.

Mặc định đã bật: CSRF, `nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store`, HSTS trên HTTPS, đổi session id sau đăng nhập. Tự thêm: deny-by-default (luật khớp đầu tiên thắng), CSP, HSTS cho subdomain.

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

**Ý chính:** một controller nhỏ có cả SQL injection, stored XSS và CSRF, ghép lại thành sâu XSS tự lan. Gốc: gỡ hoặc bỏ qua cơ chế bảo vệ.

Trang bình luận, đăng nhập bằng `formLogin` (session cookie):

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
Request AJAX bị 403 nghĩa là CSRF đang **hoạt động đúng**; người sửa gỡ nó thay vì gắn token. Mẫu này lặp lại: tắt kiểm chứng chỉ vì lỗi PKIX, CORS `*` vì lỗi preflight. Mọi dòng tắt cơ chế bảo vệ phải có lý do kỹ thuật cụ thể, và nên bị luật static analysis chặn.
:::

## Bài tập

### Bài 1: Endpoint tìm kiếm user an toàn

Đề (diễn giải): tìm user theo chuỗi con của username, sắp xếp theo tên hoặc ngày tạo, tăng hoặc giảm, dùng JDBC; chống injection ở cả điều kiện lẫn sắp xếp và xử lý đúng `%`, `_` người dùng nhập.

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

- Giải thích được vì sao chữ ký không chống replay, và thứ tự kiểm timestamp → chữ ký → nonce.
- Chỉ ra được chỗ SQL injection còn sống dù đã dùng `PreparedStatement`.
- Phân biệt được XSS và CSRF, và vì sao `HttpOnly` không chặn XSS.
- Biết khi nào được tắt CSRF.
- Kể được các lớp phòng DDoS L3/L4 và L7, và vì sao endpoint đăng nhập là mục tiêu rẻ.

## Câu hỏi phỏng vấn

### Junior

:::interview[SQL injection là gì và cách phòng chính?]{level=junior}
**Input người dùng ghép vào câu SQL bị database hiểu thành code; phòng chính là tham số hoá.**

Ví dụ `' OR 1=1 --` vượt qua đăng nhập. Với `PreparedStatement` hay tham số có tên trong JPA, câu SQL được parse trước, giá trị chỉ là dữ liệu. Bổ sung: whitelist cột sắp xếp, tài khoản DB quyền tối thiểu.
:::

:::interview[XSS khác CSRF thế nào?]{level=junior}
**XSS chạy script của kẻ tấn công trong trang tin cậy; CSRF lừa trình duyệt gửi request có tác dụng phụ nhờ cookie tự gắn.**

XSS đọc và làm được mọi thứ người dùng làm; CSRF không đọc được response. Phòng XSS bằng output encoding và CSP, CSRF bằng token và SameSite. Có XSS thì CSRF token vô dụng vì script đọc được token.
:::

:::interview[Vì sao không dùng GET cho thao tác thay đổi dữ liệu?]{level=junior}
**Vì GET là loại request dễ bị giả nhất và ít được bảo vệ nhất.**

Một thẻ `<img src="/delete?id=5">` trên trang bất kỳ là đủ gây CSRF, SameSite=Lax vẫn gửi cookie cho điều hướng GET, Spring Security không đòi CSRF token cho GET, và tham số GET nằm trong log.
:::

### Mid

:::interview[Đã dùng PreparedStatement hết rồi, SQL injection còn có thể xảy ra ở đâu?]{level=mid}
**Ở những chỗ không bind được và ở dữ liệu đọc từ DB rồi ghép lại.**

`ORDER BY`, tên cột, tên bảng ghép từ input; JPQL hoặc native query ghép chuỗi; SQL động trong stored procedure; second-order khi dữ liệu đọc từ DB được ghép vào câu khác. Xử lý: whitelist định danh, bind mọi giá trị bất kể nguồn.
:::

:::interview[Khi nào được phép tắt CSRF trong Spring Security?]{level=mid}
**Chỉ khi trình duyệt không tự gửi credential nào.**

Tức là chỉ `Authorization: Bearer` do client gắn, không session cookie, không token trong cookie. Có `formLogin` hoặc JWT trong cookie thì giữ CSRF; SPA dùng `CookieCsrfTokenRepository` và gửi token trong header.
:::

:::interview[CSP là gì, cấu hình thế nào cho hiệu quả?]{level=mid}
**Header cho trình duyệt biết được chạy script từ đâu, lớp thứ hai cho XSS; nên dùng strict CSP dựa trên nonce.**

Allowlist theo domain dễ bị vượt qua, nên dùng `script-src 'nonce-...' 'strict-dynamic'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors` chống clickjacking. Bật Report-Only trước.
:::

:::interview[User đổi `/orders/123` thành `/orders/124` và xem được đơn của người khác. Lỗi gì, sửa thế nào?]{level=mid}
**IDOR (Insecure Direct Object Reference), một dạng Broken Access Control: server kiểm đã đăng nhập, có permission, nhưng không kiểm đối tượng đó có thuộc người dùng không.**

Sửa ở service: đưa chủ sở hữu vào truy vấn (`findByIdAndOwnerId(id, currentUserId)`, hoặc `tenant_id` với hệ đa tenant), không thấy thì trả 404 thay vì 403 để khỏi lộ id nào tồn tại. ID khó đoán như UUID chỉ là lớp phụ, không thay được kiểm quyền. Thêm test "user A gọi tài nguyên của user B phải bị từ chối" cho mọi endpoint có id; chi tiết ở [phân quyền RBAC](/posts/phan-quyen-rbac-sso-va-oauth2).
:::

### Senior

:::interview[Chống replay cho webhook hay API đối tác thế nào?]{level=senior}
**Ký cả timestamp và nonce, từ chối timestamp quá cũ và nonce đã thấy trong cửa sổ; chữ ký một mình không chống replay.**

Nhớ nonce trong cửa sổ bằng thao tác nguyên tử (Redis `SET NX EX`), kiểm chữ ký trước khi ghi nonce. Ở tầng nghiệp vụ thêm idempotency theo mã giao dịch.
:::

:::interview[Thiết kế phòng thủ DDoS cho một API công khai thế nào?]{level=senior}
**L3/L4 giao cho nhà cung cấp scrubbing hoặc CDN; L7 tự lo bằng nhiều lớp giới hạn.**

L7: cache nội dung công khai; rate limit theo IP ở cửa vào và theo user/API key trong app; giới hạn body, page size; endpoint đắt chạy bất đồng bộ có quota; timeout và bulkhead; autoscale có trần; dashboard tỉ lệ 429 và runbook khẩn cấp.
:::

:::interview[Bạn review một PR tắt CSRF, đặt CORS `*` và thêm `th:utext`. Bạn nói gì?]{level=senior}
**Từ chối: mỗi dòng gỡ một cơ chế bảo vệ, ghép lại thành sâu XSS tự lan.**

CSRF chỉ tắt được nếu API thuần bearer token. CORS `*` mở API cho mọi origin, cần danh sách origin cụ thể. `th:utext` với dữ liệu người dùng là stored XSS. Đề xuất test bảo mật trong CI và luật static analysis chặn các mẫu này.
:::

:::interview[OWASP Top 10 2021 có những gì và áp dụng vào dự án Spring ra sao?]{level=senior}
**Mười nhóm rủi ro, đứng đầu là Broken Access Control; áp dụng bằng các kiểm soát cụ thể, còn yêu cầu kiểm tra được thì dùng ASVS.**

Danh sách: Broken Access Control, Cryptographic Failures, Injection, Insecure Design, Security Misconfiguration, Vulnerable Components, Authentication Failures, Integrity Failures, Logging and Monitoring Failures, SSRF. Áp dụng: deny-by-default và kiểm quyền sở hữu, bind tham số, quét dependency trong CI, không lộ actuator, log sự kiện bảo mật, whitelist host cho URL người dùng đưa.
:::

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

---

Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
