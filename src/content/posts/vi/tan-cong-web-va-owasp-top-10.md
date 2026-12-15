---
title: "Tấn công web và OWASP Top 10: MITM, SQL injection, XSS, CSRF, DDoS"
description: "Năm kiểu tấn công kinh điển nhìn từ phía backend Java: cơ chế, phòng thủ đúng chỗ (mTLS và chống replay, PreparedStatement và whitelist ORDER BY, output encoding và CSP nonce, SameSite và CSRF token, rate limiting), OWASP Top 10 bản 2025 ánh xạ sang Spring Security 7, prompt injection ở app gọi LLM và cách duyệt code bảo mật do AI viết."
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
```mermaid
flowchart LR
  I["Input là dữ liệu"] --> I2["bind, whitelist, encode lúc xuất"]
  C["Cookie là ý người dùng"] --> C2["CSRF token, SameSite"]
  W["Không ai đứng giữa"] --> W2["kiểm chứng chỉ, ký + nonce"]
  T["Traffic bình thường"] --> T2["rate limit, nhà cung cấp"]
```

- Phần lớn lỗ hổng web là chỗ code **tin nhầm**: input chỉ là dữ liệu, cookie là ý người dùng, đường truyền sạch.
- **SQL injection**: bind mọi giá trị; tên cột và `ORDER BY` không bind được nên phải qua whitelist.
- **XSS**: encode **lúc xuất, theo ngữ cảnh**, thêm CSP nonce. `HttpOnly` không chặn XSS.
- **CSRF** chỉ xảy ra khi trình duyệt **tự gửi** credential; chữ ký không chống replay nếu thiếu timestamp và nonce.
- OWASP Top 10 bản 2025 để nâng nhận thức, **ASVS** để kiểm; đừng tắt mặc định của Spring Security 7.

**Đọc tiếp nếu:** bạn sắp duyệt endpoint nhận input hoặc cấu hình Spring Security do AI sinh.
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

## 1. Vấn đề

Form đăng nhập ghép chuỗi SQL: username `' OR 1=1 --` khớp **4 trên 4** user, vào không cần mật khẩu. Cùng app, một bình luận chứa `<script>` chạy trên máy mọi người xem, kể cả admin. Test chức năng vẫn xanh.

## 2. Ý chính

Mỗi kiểu tấn công là một chỗ code tin nhầm. Nguy hiểm nhất là khi **dữ liệu bị hiểu thành lệnh**.

| Kiểu tấn công | Code tin nhầm điều gì | Phòng thủ chính |
| --- | --- | --- |
| **SQL injection** | input chỉ là dữ liệu | bind `?`; whitelist tên cột, `ORDER BY` |
| **XSS** | dữ liệu in ra trang chỉ là chữ | encode lúc xuất; strict CSP nonce là lớp hai |
| **CSRF** | cookie đi kèm nghĩa là người dùng chủ động gửi | CSRF token + SameSite |
| **MITM, replay** | không ai đứng giữa, request chỉ đến một lần | kiểm chứng chỉ; mTLS hoặc ký + timestamp + nonce |
| **DDoS** | traffic luôn bình thường | L3/L4 giao nhà cung cấp; L7 rate limit |
| **Prompt injection** | nội dung đưa vào LLM chỉ là dữ liệu | coi là không tin cậy, tool quyền tối thiểu |

### 2.1 Phòng thủ nào, ở đâu?

| Phòng thủ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| CSRF token | đăng nhập bằng cookie, Basic auth | API thuần bearer token |
| Rate limit trước khi hash mật khẩu | đăng nhập, tìm kiếm, export | flood L3/L4 |
| Ký request + timestamp + nonce | API giữa hai backend | |

### 2.2 Bẫy hay gặp

- `HttpOnly` chỉ chặn **đọc** cookie. Script XSS vẫn `fetch` với `credentials: 'include'`.
- Gặp 403 CSRF, lỗi PKIX, preflight CORS thì sửa phía gọi, **không tắt** cơ chế.
- `requestMatchers` khớp theo thứ tự: `/api/**` permitAll đặt trước `/api/admin/**` thì luật admin không bao giờ được xét.
- Endpoint đăng nhập là mục tiêu DoS rẻ nhất: mỗi lần hash mật khẩu tốn ~100 ms CPU.

## 3. Trong Java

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

Template: Thymeleaf `th:text` encode sẵn; `th:utext` thì không. Ngôn ngữ khác: Go `html/template` encode theo ngữ cảnh; Node.js `pg` bind bằng `$1`.

::::deep[Chống replay giữa hai backend]
TLS chống người đứng giữa nếu client **kiểm chứng chỉ**. Rủi ro thật: code tắt kiểm chứng chỉ, TLS kết thúc ở load balancer, TLS không biết client là ai. Giữa hai backend dùng **mTLS** hoặc ký request bằng HMAC trên method, path, timestamp, nonce, body.

Chữ ký không chặn request hợp lệ bị gửi lại. Ký thêm **timestamp** (từ chối lệch quá 5 phút) và **nonce** (chỉ nhớ trong cửa sổ đó). Thứ tự kiểm: timestamp (rẻ) → chữ ký (`MessageDigest.isEqual`, thời gian hằng) → ghi nonce nguyên tử (`SET nonce 1 NX EX 600`). Ghi nonce trước khi kiểm chữ ký cho phép kẻ tấn công đốt nonce của client thật.
::::

## 4. Làm việc với AI

**Giao cho AI:** test tấn công (`' OR 1=1 --`, `<script>`, POST cross-site không token, request gửi lại), quét dependency, nháp header CSP.

**Tự kiểm trong code AI viết:**

- [ ] Không SQL/JPQL nào ghép giá trị bằng `+`; `ORDER BY` và tên cột qua whitelist.
- [ ] Không `th:utext`, `innerHTML`, `dangerouslySetInnerHTML` với dữ liệu người dùng.
- [ ] Không `csrf.disable()` khi còn đăng nhập bằng cookie.
- [ ] Không tắt kiểm chứng chỉ, không CORS `*` kèm credentials.
- [ ] Luật cuối là `anyRequest().denyAll()` hoặc `.authenticated()`.

## 5. Bài tập

### Bài 1: Controller bình luận AI viết

App `formLogin`, session cookie. AI ghi "đã sửa lỗi 403 của form AJAX; query dùng `JdbcTemplate` nên an toàn":

```java
@GetMapping("/products/{id}/comments")
String list(@PathVariable long id, @RequestParam(defaultValue = "created_at") String sort, Model model) {
    model.addAttribute("comments", jdbc.queryForList(
        "SELECT author, body FROM comment WHERE product_id = " + id + " ORDER BY " + sort));
    return "comments";            // template in body bằng th:utext để giữ xuống dòng
}
// SecurityConfig: http.csrf(c -> c.disable())
```

Tìm lỗ hổng và sửa.

::::deep[Lời giải Bài 1]
| Lỗ hổng | Vì sao | Sửa |
| --- | --- | --- |
| SQL injection qua `sort` | ghép vào `ORDER BY`, dò được `password_hash` từng ký tự | whitelist, giá trị lạ trả 400; `id` bind `?` |
| Stored XSS | `th:utext` chạy `<script>` trên máy admin | `th:text` + CSS `white-space: pre-line` |
| CSRF | cookie mà tắt CSRF: trang ngoài đăng bình luận dưới tên nạn nhân | bật lại, gửi token trong header `X-CSRF-TOKEN` |

Ghép lại thành sâu XSS tự lan. 403 lúc đầu nghĩa là CSRF **đang hoạt động đúng**.
::::

### Bài 2: Hai thiết kế chống replay

Đối tác gọi `POST /partner/orders` có chữ ký HMAC. AI đưa: (A) mỗi request một "request id", server ghi id ngay khi tới rồi mới kiểm chữ ký; (B) ký cả timestamp và nonce, kiểm timestamp, rồi chữ ký, rồi mới ghi nonce. Chọn và nói điều gì đổi khi chạy ba instance.

::::deep[Lời giải Bài 2]
Chọn **B**. A phải nhớ mọi id mãi mãi (không có cửa sổ thời gian), và ghi id trước khi kiểm chữ ký cho phép kẻ tấn công đốt id của client thật. Ba instance: kho nonce chuyển sang Redis `SET NX EX`. Thêm `key_id` trong header để xoay khoá không gián đoạn.
::::

## Tóm tắt

- Bind mọi giá trị; whitelist tên cột và `ORDER BY`.
- Encode lúc xuất theo ngữ cảnh; `HttpOnly` không chặn XSS.
- Chỉ tắt CSRF khi thuần bearer token.
- Chống replay: timestamp → chữ ký → nonce.
- OWASP Top 10 để biết ưu tiên, ASVS để kiểm.

Đọc thêm: [Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm).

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
