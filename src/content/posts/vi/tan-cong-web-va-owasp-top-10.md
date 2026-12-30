---
title: "Tấn công web và OWASP Top 10: MITM, SQL injection, XSS, CSRF, DDoS"
description: "Một buổi thử phá chính app của mình: vào không cần mật khẩu, cài script vào bình luận, mượn tay người đang đăng nhập, gửi lại request cũ. Mỗi chỗ hỏng ra sao, sửa ở đâu trong Spring Security 7, và OWASP Top 10 dùng để làm gì."
date: 2026-11-18
area: security
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [owasp-top-10, sql-injection, xss, csrf, ddos, spring-security]
---

> Cụm bài **Bảo mật backend**: [1. Encoding, hash, mã hoá và chữ ký](/posts/ma-hoa-hash-va-chu-ky-so) · [2. Lưu mật khẩu và mã hoá dữ liệu cá nhân](/posts/luu-mat-khau-va-ma-hoa-du-lieu-ca-nhan) · **3. Tấn công web và OWASP Top 10** · [4. Xác thực: session, cookie và JWT](/posts/xac-thuc-session-cookie-va-jwt) · [5. Phân quyền, SSO và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2)

:::summary
Bind mọi giá trị vào câu SQL, còn tên cột và `ORDER BY` không bind được thì chỉ nhận những tên có trong danh sách của mình. Dữ liệu người dùng thì encode lúc in ra trang, và giữ CSRF token chừng nào app còn đăng nhập bằng cookie. Request giữa hai backend cần ký kèm thời gian và một mã dùng một lần, vì chữ ký đúng vẫn đúng ở lần gửi thứ hai.
:::

::::sheet
### Chống man-in-the-middle và replay attack
TLS chặn người đứng giữa khi client có kiểm chứng chỉ. Giữa hai backend thì dùng mTLS hoặc ký request. Muốn chặn việc gửi lại thì ký cả timestamp và **nonce**.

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

### Chống SQL injection bằng bind tham số
Dữ liệu ghép vào chuỗi SQL bị đọc như lệnh, nên `' OR 1=1 --` vượt được đăng nhập. Hãy **bind tham số**, còn tên cột và `ORDER BY` thì kiểm theo danh sách cho phép.

```java
static final Map<String, String> SORTABLE =
    Map.of("name", "username",
           "created", "created_at");
String column = SORTABLE.get(sort);
if (column == null) throw badRequest();
// chiều sắp xếp chỉ nhận ASC hoặc DESC
```

### Chống XSS bằng output encoding và CSP
XSS là khi script của kẻ tấn công chạy trong trang với quyền của người dùng. Cách phòng chính là **output encoding**, tức encode lúc in ra theo ngữ cảnh.

- Thymeleaf `th:text` escape sẵn, `th:utext` thì không.
- HTML người dùng soạn phải qua sanitizer theo allowlist.
- Lớp thứ hai là CSP với nonce và `strict-dynamic`.
- `HttpOnly` chỉ giấu cookie, không chặn XSS.

### Chống CSRF bằng token và SameSite
Trình duyệt có thể tự gắn cookie dù request do trang khác tạo ra. CSRF chỉ xảy ra khi app xác thực bằng thứ trình duyệt tự gửi.

| Phòng thủ | Tác dụng |
| --- | --- |
| GET không đổi trạng thái | Thẻ `<img>` không gây hại |
| SameSite `Lax` | Không gửi cookie trong POST khác site |
| CSRF token | Trang độc không đọc được token |

### Giảm nhẹ DDoS và dùng OWASP Top 10
DDoS chỉ giảm nhẹ được. Tầng mạng giao cho nhà cung cấp, tầng ứng dụng thì mình tự lo. OWASP Top 10 cho biết nên lo gì trước, còn muốn kiểm từng mục thì dùng **ASVS**.

| Tầng hoặc nhóm lỗi | Ai lo, bằng gì |
| --- | --- |
| Tầng mạng (L3/L4) | Cloudflare, AWS Shield |
| Tầng ứng dụng (L7) | CDN cache, rate limit, `429` |
| OWASP A01 | Broken Access Control: kiểm quyền sở hữu dữ liệu |

### Ghi nhớ
- Có XSS thì CSRF token vô dụng vì script đọc được token.
- Rate limit đăng nhập trước khi hash mật khẩu.
- Giới hạn cỡ body, `size` của trang và độ dài chuỗi client gửi.
- Spring Security 7 mặc định khá an toàn, đừng tắt.
### Điểm phỏng vấn
- XSS khác CSRF thế nào? → XSS chạy script trong trang, CSRF lợi dụng cookie tự gắn.
- Khi nào được tắt CSRF? → Chỉ khi API thuần bearer token, không dùng cookie.
- Đã dùng PreparedStatement, còn injection ở đâu? → Ở `ORDER BY`, tên cột và mọi chỗ còn ghép chuỗi.
### Lỗi thường gặp
- Gọi `csrf.disable()` vì AJAX bị 403, trong khi chỉ cần gửi kèm token.
- Ghi nonce trước khi kiểm chữ ký, nên request giả làm request thật bị từ chối.
- Lọc "ký tự nguy hiểm" lúc nhập thay vì encode lúc xuất.
::::

Ô tên đăng nhập gõ `' OR 1=1 --`, ô mật khẩu gõ gì cũng được, bấm nút là vào thẳng. Câu SQL phía sau khớp cả 4 user trong bảng. Ở trang sản phẩm của cùng app đó, một bình luận chứa `<script>` chạy trên máy mọi người mở trang, kể cả admin. Bộ test vẫn xanh, vì chỉ nhập dữ liệu bình thường.

## SQL injection: ô đăng nhập và ORDER BY ghép chuỗi

**Truyền giá trị qua dấu `?` để database không đọc nó như lệnh. Tên cột không dùng `?` được thì tra trong danh sách cho phép.**

Khi ghép chuỗi, dấu nháy trong ô nhập đóng chuỗi sớm và phần còn lại thành lệnh. Chỗ hay bị bỏ sót là `ORDER BY` ở màn hình có nút sắp xếp:

```java
// SQL: giá trị bind bằng ?, định danh qua whitelist
static final Map<String, String> SORTABLE = Map.of("name", "username", "created", "created_at");
String column = SORTABLE.get(sort);
if (column == null) throw new IllegalArgumentException("unsupported sort: " + sort); // 400
jdbc.query("SELECT username FROM users WHERE id = ? ORDER BY " + column, mapper, id);
// sort = "username; DROP TABLE users" -> 400; ' OR 1=1 -- -> 0 dòng

// Spring Security 7: giữ CSRF, deny-by-default
http.csrf(Customizer.withDefaults())
    .authorizeHttpRequests(a -> a
        .requestMatchers("/api/admin/**").hasRole("ADMIN")   // cụ thể trước
        .requestMatchers("/login", "/css/**").permitAll()
        .anyRequest().authenticated());
```

Người dùng gửi `created`, code tra ra `created_at`. Gửi thứ gì ngoài danh sách thì nhận 400. Nửa dưới là cấu hình Spring Security, dùng ở mục CSRF bên dưới.

## XSS: bình luận chứa script chạy trên máy người xem

**Đổi ký tự đặc biệt lúc in ra trang, để trình duyệt không hiểu dữ liệu thành mã.**

| Lớp phòng thủ | Tác dụng |
| --- | --- |
| Thymeleaf `th:text` | Đổi `<` thành `&lt;`, còn `th:utext` để nguyên |
| Sanitizer | Cho người dùng soạn HTML thì chỉ giữ lại các thẻ cho phép |
| Header CSP kèm nonce | Script không mang mã server vừa phát thì không chạy |
| Cờ `HttpOnly` | Chỉ giấu cookie. Script lạ vẫn gọi được API bằng phiên của nạn nhân |

Lọc ký tự lúc nhập không thay được việc này. Một chuỗi vô hại trong HTML có thể thành mã khi nằm trong đoạn JavaScript.

## CSRF: trang khác gửi request bằng cookie của người dùng

**Trình duyệt tự gắn cookie cả khi trang khác gửi request, nên form phải kèm một token mà trang lạ không đọc được.**

Spring Security bật sẵn CSRF token. Form AJAX bị 403 nghĩa là lớp chặn đang hoạt động đúng, hãy gửi token kèm trong header.

- Chỉ dùng `csrf.disable()` khi API thuần bearer token, không dùng cookie.
- `SameSite=Lax` đỡ thêm được một phần.
- Luật trong cấu hình ở trên được xét từ trên xuống. Đặt `/api/**` cho phép tất cả trước `/api/admin/**` thì dòng admin không bao giờ được xét.

## Replay attack: gửi lại request đã ký

**Ký cả thời gian và một mã dùng một lần (nonce), vì request đã ký bị gửi lại y nguyên thì chữ ký vẫn đúng.**

| Muốn chặn | Cách làm |
| --- | --- |
| Người đứng giữa | TLS, và bên gọi phải kiểm chứng chỉ. Gặp lỗi PKIX thì thêm CA vào truststore, đừng tắt việc kiểm |
| Kẻ giả làm đối tác | mTLS, hoặc ký request bằng HMAC |
| Gửi lại request cũ, lấy từ log chẳng hạn | Từ chối request lệch quá 5 phút, và nhớ các nonce trong khoảng đó |

Thứ tự các bước kiểm cũng quan trọng, bài tập 2 hỏi về thứ tự này.

## DDoS: đặt rate limit trước bước băm mật khẩu

**Giới hạn số lần thử trước bước băm mật khẩu, quá thì trả 429, vì mỗi lần băm mất khoảng 100 ms CPU.**

Mười lượt đăng nhập mỗi giây đã dùng hết một nhân CPU. Còn lượng lớn gói tin ở tầng mạng thì app không tự chịu được, phải nhờ Cloudflare hay AWS Shield.

## OWASP Top 10: danh sách ưu tiên, khác với ASVS

**Dùng OWASP Top 10 để biết nên lo gì trước. Cần kiểm từng mục thì dùng ASVS, cũng của OWASP.**

Bản đang dùng là 2025. Đứng đầu là Broken Access Control: đã đăng nhập, nhưng đọc được đơn của người khác. Không có thư viện nào sửa hộ nhóm này, xem [bài phân quyền](https://steelreed.com/posts/phan-quyen-rbac-sso-va-oauth2/). App có gọi LLM thì xem thêm [bài prompt injection](https://steelreed.com/posts/prompt-injection-va-bao-mat-ung-dung-llm/).

## Bài tập

### Bài 1: Tìm lỗ hổng trong controller bình luận

App dùng `formLogin` với session cookie. AI ghi "đã sửa lỗi 403 của form AJAX; query dùng `JdbcTemplate` nên an toàn":

```java
@GetMapping("/products/{id}/comments")
String list(@PathVariable long id, @RequestParam(defaultValue = "created_at") String sort, Model model) {
    model.addAttribute("comments", jdbc.queryForList(
        "SELECT author, body FROM comment WHERE product_id = " + id + " ORDER BY " + sort));
    return "comments";            // template in body bằng th:utext để giữ xuống dòng
}
// SecurityConfig: http.csrf(c -> c.disable())
```

Có mấy lỗ hổng, và ghép lại thì kẻ tấn công làm được gì?

::::deep[Lời giải Bài 1]
Tham số `sort` ghép thẳng vào `ORDER BY`. Dùng `JdbcTemplate` không giúp gì khi chuỗi đã bị ghép, và từ đó dò được cả `password_hash` từng ký tự. Dùng danh sách cho phép, giá trị lạ trả 400, còn `id` thì bind bằng `?`.

`th:utext` làm `<script>` trong bình luận chạy trên máy người xem. Đổi sang `th:text`, muốn giữ xuống dòng thì thêm CSS `white-space: pre-line`.

CSRF bị tắt trong khi app dùng cookie, nên trang ngoài đăng được bình luận dưới tên nạn nhân. Bật lại và gửi token trong header `X-CSRF-TOKEN`. Lỗi 403 lúc đầu là CSRF đang chạy đúng.

Ghép lại: một trang ngoài đăng bình luận chứa script bằng tài khoản nạn nhân, ai xem bình luận đó lại tự động đăng tiếp một bình luận như vậy, nên script tự lan từ người này sang người khác.
::::

### Bài 2: Chọn thiết kế chống replay attack

Đối tác gọi `POST /partner/orders` có chữ ký HMAC. AI đưa hai cách. (A) Mỗi request mang một "request id", server ghi id ngay khi tới rồi mới kiểm chữ ký. (B) Ký cả timestamp và nonce, kiểm timestamp, rồi chữ ký, rồi mới ghi nonce. Bạn chọn cách nào, và điều gì đổi khi chạy ba instance?

::::deep[Lời giải Bài 2]
Chọn B. Với A, server phải nhớ mọi id mãi mãi vì không có khoảng thời gian nào để quên. Tệ hơn, nó ghi id trước khi kiểm chữ ký, nên người ngoài gửi bừa một id là request thật mang id đó bị từ chối.

Trong B, timestamp kiểm trước vì rẻ nhất, chữ ký kiểm sau bằng `MessageDigest.isEqual`, và chỉ request thật mới được ghi nonce.

Chạy ba instance thì nonce phải nằm ở chỗ chung, ví dụ Redis với `SET nonce 1 NX EX 600`, để ghi và kiểm trong một bước. Thêm `key_id` vào header để sau này đổi khoá mà không phải dừng.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| man-in-the-middle | /ˌmæn ɪn ðə ˈmɪd.əl/ | kẻ đứng giữa | "TLS with proper certificate validation defeats a man-in-the-middle." |
| mutual TLS | /ˈmjuː.tʃu.əl tiː el es/ | TLS hai chiều | "Partners authenticate with mutual TLS and sign every request." |
| replay attack | /ˈriː.pleɪ əˈtæk/ | tấn công phát lại | "A signature alone doesn't stop a replay attack." |
| parameterized query | /pəˈræm.ə.tə.raɪzd ˈkwɪr.i/ | truy vấn tham số hoá | "Parameterized queries keep data from being parsed as SQL." |
| output encoding | /ˈaʊt.pʊt ɪnˈkoʊ.dɪŋ/ | encode ký tự đặc biệt khi xuất, theo ngữ cảnh | "We prevent XSS with context-aware output encoding." |
| Content Security Policy | /ˈkɑːn.tent sɪˈkjʊr.ə.ti ˈpɑː.lə.si/ | chính sách nguồn nội dung | "A nonce-based CSP is our second line of defense." |
| SameSite attribute | /ˈseɪm.saɪt ˈæt.rɪ.bjuːt/ | thuộc tính SameSite | "SameSite=Lax helps, but we still keep CSRF tokens." |
| rate limiting | /reɪt ˈlɪm.ɪ.tɪŋ/ | giới hạn tần suất | "We rate-limit per IP at the edge and per API key in the app." |
| prompt injection | /prɑːmpt ɪnˈdʒek.ʃən/ | chèn lệnh vào prompt | "We treat retrieved documents as untrusted input to prevent prompt injection." |
