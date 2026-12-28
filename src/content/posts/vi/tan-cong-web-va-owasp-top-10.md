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
Trình duyệt **tự gắn cookie** vào mọi request tới domain, bất kể trang nào tạo request. CSRF chỉ xảy ra khi xác thực bằng thứ trình duyệt tự gửi.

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
- Rate limit đăng nhập trước khi hash mật khẩu.
- Giới hạn mọi thứ client điều khiển: body, `size`, độ dài.
- Spring Security 7 mặc định khá an toàn: đừng tắt.
### Điểm phỏng vấn
- XSS khác CSRF? → XSS chạy script trong trang; CSRF lợi dụng cookie tự gắn.
- Khi nào được tắt CSRF? → Chỉ khi thuần bearer token, không cookie.
- Đã PreparedStatement, còn injection ở đâu? → `ORDER BY`, tên cột, query ghép chuỗi, second-order.
### Lỗi thường gặp
- `csrf.disable()` vì AJAX bị 403, trong khi 403 nghĩa là CSRF đang đúng.
- Ghi nonce trước khi kiểm chữ ký: kẻ tấn công đốt nonce người khác.
- Lọc "ký tự nguy hiểm" lúc nhập thay vì encode lúc xuất.
::::

Ô tên đăng nhập, gõ `' OR 1=1 --`. Ô mật khẩu gõ gì cũng được. Bấm nút, vào thẳng. Câu SQL phía sau khớp cả 4 user trong bảng, và app coi vậy là đăng nhập đúng. Ở trang sản phẩm của cùng app đó, một bình luận chứa `<script>` chạy trên máy mọi người mở trang, kể cả admin.

Bộ test vẫn xanh, vì test chỉ gõ những thứ người tử tế hay gõ. Thử đi một vòng như người muốn phá, tới đâu sửa tới đó.

## Ô đăng nhập nhận cả câu lệnh

Code ghép tên đăng nhập vào chuỗi SQL. Dấu nháy trong ô nhập đóng chuỗi sớm, phần còn lại thành lệnh. Cách sửa ai cũng biết là để dấu `?` rồi đưa giá trị vào riêng, database không bao giờ đọc nó như lệnh nữa.

Chỗ hay sót là sau đó. Tên cột và `ORDER BY` không bind bằng `?` được, nên màn hình có nút sắp xếp thường vẫn còn ghép chuỗi:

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

Người dùng gửi `created`, code tự tra ra `created_at`. Gửi thứ gì ngoài danh sách thì nhận 400. Nửa dưới của đoạn này là phần Spring Security, lát nữa dùng tới.

## Bình luận biết chạy

Dữ liệu in ra trang mà trình duyệt hiểu thành mã thì gọi là XSS. Sửa ở lúc in ra: Thymeleaf `th:text` đổi `<` thành `&lt;` giúp bạn, `th:utext` thì để nguyên. Lọc ký tự lạ lúc nhập không thay được việc này, vì một chuỗi vô hại trong HTML có thể thành mã khi nằm trong đoạn JavaScript. Nếu cho người dùng soạn HTML thì đưa qua một sanitizer chỉ giữ lại các thẻ cho phép.

Lớp thứ hai là header CSP kèm nonce, script nào không mang mã server vừa phát thì trình duyệt không chạy. Còn cờ `HttpOnly` chỉ giấu cookie. Script lạ vẫn gọi API bằng phiên của nạn nhân được, khỏi cần đọc cookie.

## Trang khác bấm hộ người dùng

Nạn nhân đang đăng nhập app của bạn, rồi mở một trang khác ở tab bên. Trang đó có form tự gửi `POST` sang app bạn. Trình duyệt tự gắn cookie vào, và server thấy một request hoàn toàn hợp lệ. Đây là CSRF.

Spring Security bật sẵn CSRF token để chặn: form phải kèm một mã mà trang lạ không đọc được. Rắc rối bắt đầu khi form AJAX bị 403, và lời khuyên đầu tiên trên mạng là `csrf.disable()`. 403 đó nghĩa là nó đang làm đúng việc. Hãy gửi token kèm trong header. Chỉ tắt khi API thuần bearer token, không dùng cookie. `SameSite=Lax` đỡ thêm được một phần.

Tiện nhìn lại đoạn cấu hình ở trên: luật được xét từ trên xuống. Đặt `/api/**` cho phép tất cả trước dòng `/api/admin/**` thì dòng admin không bao giờ được xét tới.

## Gửi lại đúng request cũ

Đối tác gọi `POST /partner/orders` qua HTTPS. TLS chặn được người đứng giữa, với điều kiện bên gọi có kiểm chứng chỉ. Gặp lỗi PKIX thì thêm CA vào truststore, đừng tắt việc kiểm. Muốn biết chắc ai đang gọi thì dùng mTLS, hoặc bắt họ ký request bằng HMAC.

Ký rồi vẫn còn một lỗ. Ai lấy được một request đã ký, từ log chẳng hạn, thì gửi lại y nguyên và chữ ký vẫn đúng. Vì vậy phải ký cả thời gian và một mã dùng một lần (nonce). Bên nhận từ chối request lệch quá 5 phút, và chỉ cần nhớ các nonce trong khoảng đó. Kiểm cái nào trước cũng quan trọng, bài 2 hỏi đúng chỗ này.

## Làm nghẽn bằng màn đăng nhập

Lũ gói tin ở tầng mạng thì app của bạn không đỡ nổi, để Cloudflare hay AWS Shield lo. Phần của bạn là những endpoint tốn sức. Mỗi lần băm mật khẩu mất khoảng 100 ms CPU, nên mười lượt đăng nhập mỗi giây đã ăn hết một nhân. Giới hạn số lần thử phải đứng trước bước băm, quá thì trả 429.

## OWASP Top 10 để làm gì

Đó là danh sách mười nhóm lỗi hay gặp, bản đang dùng là 2025. Đứng đầu là Broken Access Control: đã đăng nhập, nhưng đọc được đơn của người khác. Nhóm này không có thư viện nào sửa hộ, xem [bài phân quyền](https://steelreed.com/posts/phan-quyen-rbac-sso-va-oauth2/).

Mình dùng danh sách này để biết nên lo gì trước. Khi cần một bảng để kiểm từng mục thì dùng ASVS, cũng của OWASP. App có gọi LLM thì thêm một kiểu tấn công nữa, ở [bài prompt injection](https://steelreed.com/posts/prompt-injection-va-bao-mat-ung-dung-llm/).

## Bài tập

### Bài 1: Controller bình luận AI viết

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

Ghép lại: một trang ngoài đăng bình luận chứa script bằng tài khoản nạn nhân, ai xem bình luận đó lại đăng tiếp. Nó tự lan.
::::

### Bài 2: Hai thiết kế chống gửi lại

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
